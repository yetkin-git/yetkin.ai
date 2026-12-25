import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadHostedOwnerBoard } from "@/lib/tezgah/hosting/owner-board";

const mocks = vi.hoisted(() => ({
  hostedFindMany: vi.fn(),
  outputFindMany: vi.fn(),
  catalogAmount: vi.fn(),
  billingInfo: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    hostedSite: { findMany: mocks.hostedFindMany },
    tezgahOutput: { findMany: mocks.outputFindMany },
  }),
}));

vi.mock("@/lib/tezgah/paid-lane", async () => {
  const actual = await vi.importActual<typeof import("@/lib/tezgah/paid-lane")>("@/lib/tezgah/paid-lane");
  return {
    ...actual,
    readTezgahCatalogAmount: (...args: unknown[]) => mocks.catalogAmount(...args),
  };
});

vi.mock("@/lib/kernel/identity/billing-info-write", () => ({
  readBillingInfo: (...args: unknown[]) => mocks.billingInfo(...args),
}));

const NOW = new Date("2026-12-25T10:00:00.000Z");

function boardRow() {
  return {
    id: "site-1",
    slug: "ornek-isletme",
    toolKey: "dukkan",
    tier: "basit",
    status: "active",
    draftHtml: null,
    siteMeta: null,
    subscriptionEndsAt: new Date("2026-12-30T10:00:00.000Z"),
    revisionQuotaRemaining: 0,
    customDomain: null,
    domainVerified: false,
  };
}

describe("hosted owner board yükü", () => {
  beforeEach(() => {
    mocks.hostedFindMany.mockReset();
    mocks.outputFindMany.mockReset();
    mocks.catalogAmount.mockReset();
    mocks.billingInfo.mockReset();
    mocks.outputFindMany.mockResolvedValue([]);
    mocks.catalogAmount.mockResolvedValue(100);
    mocks.billingInfo.mockResolvedValue(null);
  });

  it("publishedHtml select listesinde yoktur; canlılık yalnız kimlik sorgusuyla korunur", async () => {
    mocks.hostedFindMany.mockImplementation(async (args: { select?: Record<string, boolean> }) => {
      if (args.select?.slug) {
        return [boardRow()];
      }
      return [{ id: "site-1" }];
    });

    const board = await loadHostedOwnerBoard("user-1", NOW);

    const listQuery = mocks.hostedFindMany.mock.calls[0]?.[0] as {
      select: Record<string, boolean>;
    };
    expect(listQuery.select).not.toHaveProperty("publishedHtml");
    expect(listQuery.select).toHaveProperty("draftHtml", true);

    const liveQuery = mocks.hostedFindMany.mock.calls[1]?.[0] as {
      select: Record<string, boolean>;
      where: {
        id: { in: string[] };
        status: string;
        subscriptionEndsAt: { gt: Date };
        AND: unknown[];
      };
    };
    expect(liveQuery.select).toEqual({ id: true });
    expect(liveQuery.where.id.in).toEqual(["site-1"]);
    expect(liveQuery.where.status).toBe("active");
    expect(liveQuery.where.subscriptionEndsAt.gt).toBe(NOW);
    expect(liveQuery.where.AND).toEqual([
      { publishedHtml: { not: null } },
      { publishedHtml: { not: "" } },
    ]);
    expect(board.sites[0]).toMatchObject({ id: "site-1", live: true });
    expect(board.sites[0]).not.toHaveProperty("publishedHtml");
  });

  it("canlı aday sorgusu boşsa site yayında görünmez", async () => {
    mocks.hostedFindMany.mockImplementation(async (args: { select?: Record<string, boolean> }) => {
      if (args.select?.slug) {
        return [boardRow()];
      }
      return [];
    });

    const board = await loadHostedOwnerBoard("user-1", NOW);
    expect(board.sites[0]?.live).toBe(false);
  });
});
