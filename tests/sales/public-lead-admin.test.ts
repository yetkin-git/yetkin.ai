import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSuperAdmin: vi.fn(),
  patchPublicLeadStatus: vi.fn(),
  leadCount: vi.fn(),
  leadFindMany: vi.fn(),
}));

vi.mock("@/lib/kernel/auth/session", () => ({
  requireSuperAdmin: mocks.requireSuperAdmin,
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    publicLead: {
      count: mocks.leadCount,
      findMany: mocks.leadFindMany,
    },
  }),
}));

vi.mock("@/lib/kernel/admin/public-lead-write", async () => {
  const actual = await vi.importActual<typeof import("@/lib/kernel/admin/public-lead-parse")>(
    "@/lib/kernel/admin/public-lead-parse",
  );
  return {
    parsePublicLeadPatchBody: actual.parsePublicLeadPatchBody,
    patchPublicLeadStatus: mocks.patchPublicLeadStatus,
  };
});

import { PATCH } from "@/app/api/(kernel)/admin/leads/[id]/route";
import { loadPublicLeadBoard } from "@/lib/kernel/admin/public-lead-load";
import {
  parsePublicLeadPatchBody,
  parsePublicLeadSourceFilter,
  parsePublicLeadStatusFilter,
  summarizePublicLeadContext,
} from "@/lib/kernel/admin/public-lead-parse";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";

const ROOT = process.cwd();
const PATH = "/api/admin/leads/[id]";

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function patchRequest(body: unknown): Request {
  return new Request("http://localhost/api/admin/leads/cleadtest12345678901234", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Faz 4 public lead admin parse", () => {
  it("status ve source filtrelerini whitelist'e indirir", () => {
    expect(parsePublicLeadStatusFilter("contacted")).toBe("CONTACTED");
    expect(parsePublicLeadStatusFilter("bogus")).toBe("ALL");
    expect(parsePublicLeadSourceFilter("hibe-scan")).toBe("hibe-scan");
    expect(parsePublicLeadSourceFilter("HIBE-SCAN")).toBe("ALL");
  });

  it("PATCH gövdesinde altı durumu kabul eder, bilinmeyeni reddeder", () => {
    for (const status of ["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST", "UNSUBSCRIBED"]) {
      expect(parsePublicLeadPatchBody({ status })).toEqual({ status });
    }
    expect(parsePublicLeadPatchBody({ status: "ARCHIVED" })).toEqual({
      error: "Lead durumu geçersiz.",
    });
    expect(parsePublicLeadPatchBody(null)).toEqual({ error: "Güncelleme gövdesi geçersiz." });
  });

  it("context özetinde yalnız skalar satırlar ve en fazla sekiz anahtar kalır", () => {
    const summary = summarizePublicLeadContext({
      provider: "paytr",
      grossMinor: 10_000,
      nested: { secret: "yazilmaz" },
      list: [1],
      empty: "",
      a1: 1,
      a2: 2,
      a3: 3,
      a4: 4,
      a5: 5,
      a6: 6,
      a7: 7,
    });
    expect(summary).toContainEqual({ key: "provider", value: "paytr" });
    expect(summary).toContainEqual({ key: "grossMinor", value: "10000" });
    expect(summary.some((row) => row.key === "nested" || row.key === "list")).toBe(false);
    expect(summary).toHaveLength(8);
  });
});

describe("Faz 4 public lead admin e-posta araması", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.leadCount.mockResolvedValue(1);
    mocks.leadFindMany.mockResolvedValue([
      {
        id: "cleadtest12345678901234",
        email: "owner@example.com",
        source: "pos-audit",
        status: "NEW",
        marketingConsent: true,
        contextJson: { provider: "paytr" },
        createdAt: new Date("2026-12-25T10:00:00.000Z"),
      },
    ]);
  });

  it("admin sorgusunu trimleyip insensitive contains where filtresine ve sayfalamaya bağlar", async () => {
    const result = await loadPublicLeadBoard(
      {
        id: "11111111-1111-4111-8111-111111111111",
        email: "yapinet360@gmail.com",
        emailConfirmedAt: "2026-01-01T00:00:00.000Z",
      },
      { page: 2, query: "  Owner@Example.COM  " },
    );

    const where = { email: { contains: "Owner@Example.COM", mode: "insensitive" } };
    expect(mocks.leadCount).toHaveBeenCalledWith({ where });
    expect(mocks.leadFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where,
      skip: 50,
      take: 50,
    }));
    expect(result).toMatchObject({
      access: "ok",
      page: 2,
      total: 1,
      query: "Owner@Example.COM",
      rows: [{ email: "owner@example.com", source: "pos-audit" }],
    });
  });
});

describe("Faz 4 public lead admin PATCH", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireSuperAdmin.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      email: "admin@example.com",
    });
    mocks.patchPublicLeadStatus.mockResolvedValue({
      id: "cleadtest12345678901234",
      email: "owner@example.com",
      source: "pos-audit",
      status: "CONTACTED",
      marketingConsent: true,
      contextSummary: [{ key: "provider", value: "paytr" }],
      createdAt: "2026-12-25T10:00:00.000Z",
    });
  });

  it("geçerli durum güncellemesini super admin aktörüyle yazar", async () => {
    const response = await PATCH(patchRequest({ status: "contacted" }), {
      params: Promise.resolve({ id: "cleadtest12345678901234" }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.data.lead.status).toBe("CONTACTED");
    expect(mocks.patchPublicLeadStatus).toHaveBeenCalledWith({
      actor: expect.objectContaining({ id: "11111111-1111-4111-8111-111111111111" }),
      id: "cleadtest12345678901234",
      status: "CONTACTED",
    });
  });

  it("whitelist dışı durumda yazma çağrısı yapmadan 400 döner", async () => {
    const response = await PATCH(patchRequest({ status: "ARCHIVED" }), {
      params: Promise.resolve({ id: "cleadtest12345678901234" }),
    });

    expect(response.status).toBe(400);
    expect(mocks.patchPublicLeadStatus).not.toHaveBeenCalled();
  });
});

describe("Faz 4 public lead admin yüzey mühürleri", () => {
  it("rota auth/web-only sicilindedir ve handler super admin kapısını kullanır", () => {
    expect(ROUTE_AUTH_MAP[PATH]).toBe("admin");
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.method === "PATCH" && row.path === PATH && row.status === "admin",
      ),
    ).toBe(true);
    const route = readSrc("app/api/(kernel)/admin/leads/[id]/route.ts");
    expect(route).toContain('export const auth = "admin" as const');
    expect(route).toContain("requireSuperAdmin");
    expect(route).toContain("patchPublicLeadStatus");
  });

  it("yazma yardımcısı audit mühürsüz transaction'ı kapatır ve e-postayı detail'e yazmaz", () => {
    const write = readSrc("lib/kernel/admin/public-lead-write.ts");
    expect(write).toContain("writeSuperAdminAudit");
    expect(write).toContain("SUPER_ADMIN_AUDIT_SEAL_MISSED");
    expect(write).toContain("public-lead:");
    expect(write).not.toContain("detail: `public_lead · ${row.email}");
  });

  it("admin sayfası filtreli listeyi ve admin ana navigasyonundaki Leadler bağlantısını taşır", () => {
    const page = readSrc("app/(kernel)/admin/leads/page.tsx");
    expect(page).toContain("loadPublicLeadBoard");
    expect(page).toContain("parsePublicLeadStatusFilter");
    expect(page).toContain("parsePublicLeadSourceFilter");
    expect(page).toContain("resolveSuperAdminAccess");

    const desk = readSrc("components/kernel/admin-public-leads.tsx");
    expect(desk).toContain("PUBLIC_LEAD_STATUSES");
    expect(desk).toContain("PUBLIC_LEAD_SOURCES");
    expect(desk).toContain("ADMIN_LEADS_PATH}/${row.id}");
    expect(desk).toContain("contextSummary");
    expect(desk).toContain("marketingConsent");

    const admin = readSrc("app/(kernel)/admin/page.tsx");
    expect(admin).toContain("ADMIN_LEADS_SURFACE_PATH");
    expect(admin).toContain("copy.leads.link");
  });
});
