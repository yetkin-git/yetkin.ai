import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCategorySummary, parseCity, parseIsPublicDirectory } from "@/lib/commerce/supplier/validate";

const ROOT = process.cwd();

const mocks = vi.hoisted(() => ({
  supplierFindMany: vi.fn(),
  supplierCreate: vi.fn(),
  supplierFindFirst: vi.fn(),
  supplierUpdate: vi.fn(),
  catalogGroupBy: vi.fn(),
  forwardFindMany: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    supplierProfile: {
      findMany: mocks.supplierFindMany,
      create: mocks.supplierCreate,
      findFirst: mocks.supplierFindFirst,
      update: mocks.supplierUpdate,
    },
    supplierCatalogItem: {
      groupBy: mocks.catalogGroupBy,
    },
    supplierOrderForward: {
      findMany: mocks.forwardFindMany,
    },
  }),
}));

const OWNER = "11111111-1111-4111-8111-111111111111";
const SUPPLIER = "33333333-3333-4333-8333-333333333333";
const SUSPENDED = "44444444-4444-4444-8444-444444444444";

function baseProfile(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-12-13T00:00:00.000Z");
  return {
    id: SUPPLIER,
    ownerUserId: OWNER,
    displayName: "Atlas Tedarik",
    contactEmail: "atlas@example.com",
    contactPhone: null,
    feedUrl: "https://secret.example/feed.csv",
    feedFormat: "CSV" as const,
    feedAuthSeal: "sealed-secret-value",
    feedAuthHint: "ab12",
    orderNotifyEmail: null,
    orderWebhookUrl: "https://secret.example/hook",
    orderWebhookSeal: "webhook-seal",
    isPublicDirectory: true,
    categorySummary: "Kırtasiye",
    city: "İstanbul",
    taxIdHash: "",
    taxIdHint: "",
    taxVerified: false,
    lastSyncedAt: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("açık tedarikçi dizini", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.catalogGroupBy.mockResolvedValue([]);
    mocks.forwardFindMany.mockResolvedValue([]);
  });

  it("kategori / şehir / dizin bayrağı doğrular", () => {
    expect(parseCategorySummary("Kırtasiye")).toBe("Kırtasiye");
    expect(parseCategorySummary("x".repeat(200))?.length).toBe(120);
    expect(parseCategorySummary(12)).toBeNull();
    expect(parseCity("İstanbul")).toBe("İstanbul");
    expect(parseCity("x".repeat(100))?.length).toBe(60);
    expect(parseIsPublicDirectory(true)).toBe(true);
    expect(parseIsPublicDirectory(false)).toBe(false);
    expect(parseIsPublicDirectory("yes")).toBeUndefined();
  });

  it("yalnız isPublicDirectory=true kayıtları güvenli özet + trustScore ile döner", async () => {
    mocks.supplierFindMany.mockResolvedValue([
      {
        id: SUPPLIER,
        displayName: "Atlas Tedarik",
        categorySummary: "Kırtasiye",
        city: "İstanbul",
        feedFormat: "CSV",
        lastSyncedAt: new Date("2026-12-13T00:00:00.000Z"),
        taxVerified: true,
      },
    ]);
    mocks.catalogGroupBy.mockResolvedValue([
      { supplierId: SUPPLIER, status: "ACTIVE", _count: { _all: 7 } },
    ]);

    const { listPublicSupplierDirectory } = await import("@/lib/commerce/supplier/service");
    const result = await listPublicSupplierDirectory();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(mocks.supplierFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isPublicDirectory: true },
        select: expect.objectContaining({
          id: true,
          displayName: true,
          categorySummary: true,
          city: true,
          feedFormat: true,
          lastSyncedAt: true,
          taxVerified: true,
        }),
      }),
    );
    expect(result.data.suppliers).toHaveLength(1);
    expect(result.data.suppliers[0]).toMatchObject({
      id: SUPPLIER,
      displayName: "Atlas Tedarik",
      categorySummary: "Kırtasiye",
      city: "İstanbul",
      feedFormat: "CSV",
      activeItemCount: 7,
      lastSyncedAt: "2026-12-13T00:00:00.000Z",
      trustScore: expect.objectContaining({
        taxVerified: true,
        score: expect.any(Number),
        tier: expect.any(String),
        freshnessLabel: expect.any(String),
        hasEnoughOrderHistory: false,
      }),
    });
    const payload = JSON.stringify(result.data);
    expect(payload).not.toContain("feedUrl");
    expect(payload).not.toContain("feedAuthSeal");
    expect(payload).not.toContain("orderWebhookUrl");
    expect(payload).not.toContain("orderWebhookSeal");
    expect(payload).not.toContain("taxIdHash");
    expect(payload).not.toContain("taxIdHint");
    expect(payload).not.toContain("secret.example");
    expect(payload).not.toContain("sealed-secret");
  });

  it("yüksek FAILED oranında autoSuspended tedarikçiyi dizinden gizler", async () => {
    mocks.supplierFindMany.mockResolvedValue([
      {
        id: SUPPLIER,
        displayName: "Atlas Tedarik",
        categorySummary: "Kırtasiye",
        city: "İstanbul",
        feedFormat: "CSV",
        lastSyncedAt: new Date("2026-12-13T00:00:00.000Z"),
        taxVerified: true,
      },
      {
        id: SUSPENDED,
        displayName: "Hatalı Depo",
        categorySummary: "Gıda",
        city: "Ankara",
        feedFormat: "CSV",
        lastSyncedAt: new Date("2026-12-13T00:00:00.000Z"),
        taxVerified: false,
      },
    ]);
    mocks.catalogGroupBy.mockResolvedValue([
      { supplierId: SUPPLIER, status: "ACTIVE", _count: { _all: 3 } },
      { supplierId: SUSPENDED, status: "ACTIVE", _count: { _all: 2 } },
    ]);
    mocks.forwardFindMany.mockResolvedValue([
      { supplierId: SUSPENDED, status: "FAILED", cargoTrackingCode: "", sentAt: null, ackedAt: null },
      { supplierId: SUSPENDED, status: "FAILED", cargoTrackingCode: "", sentAt: null, ackedAt: null },
      { supplierId: SUSPENDED, status: "ACKED", cargoTrackingCode: "A", sentAt: null, ackedAt: null },
      { supplierId: SUSPENDED, status: "ACKED", cargoTrackingCode: "B", sentAt: null, ackedAt: null },
    ]);

    const { listPublicSupplierDirectory } = await import("@/lib/commerce/supplier/service");
    const result = await listPublicSupplierDirectory();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.suppliers.map((row) => row.id)).toEqual([SUPPLIER]);
    expect(result.data.suppliers.some((row) => row.id === SUSPENDED)).toBe(false);
  });

  it("create ve patch dizin alanlarını ve taxId mühürünü kaydeder", async () => {
    const created = baseProfile({
      isPublicDirectory: true,
      categorySummary: "Hırdavat",
      city: "Ankara",
      taxVerified: true,
      taxIdHint: "7808",
      taxIdHash: "hashed",
    });
    mocks.supplierCreate.mockResolvedValue(created);
    mocks.supplierFindFirst.mockResolvedValue(baseProfile({ isPublicDirectory: false }));
    mocks.supplierUpdate.mockResolvedValue(
      baseProfile({
        isPublicDirectory: true,
        categorySummary: "Hırdavat",
        city: "Ankara",
        taxVerified: true,
        taxIdHint: "7808",
        taxIdHash: "hashed",
      }),
    );

    const { createSupplierProfile, patchSupplierProfile } = await import(
      "@/lib/commerce/supplier/service"
    );
    const createdResult = await createSupplierProfile(OWNER, {
      displayName: "Atlas Tedarik",
      contactEmail: "atlas@example.com",
      feedFormat: "CSV",
      isPublicDirectory: true,
      categorySummary: "Hırdavat",
      city: "Ankara",
      taxId: "1234567808",
    });
    expect(createdResult.ok).toBe(true);
    if (createdResult.ok) {
      expect(createdResult.data.supplier).toMatchObject({
        isPublicDirectory: true,
        categorySummary: "Hırdavat",
        city: "Ankara",
        taxVerified: true,
        trustScore: expect.objectContaining({ taxVerified: true }),
      });
      expect(JSON.stringify(createdResult.data)).not.toContain("1234567808");
    }
    expect(mocks.supplierCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isPublicDirectory: true,
          categorySummary: "Hırdavat",
          city: "Ankara",
          taxVerified: true,
          taxIdHint: "7808",
          taxIdHash: expect.any(String),
        }),
      }),
    );
    const createData = mocks.supplierCreate.mock.calls[0]?.[0]?.data as {
      taxIdHash: string;
    };
    expect(createData.taxIdHash).not.toBe("1234567808");
    expect(createData.taxIdHash.length).toBe(64);

    const patched = await patchSupplierProfile(OWNER, SUPPLIER, {
      isPublicDirectory: true,
      categorySummary: "Hırdavat",
      city: "Ankara",
      taxId: "1234567808",
    });
    expect(patched.ok).toBe(true);
    if (patched.ok) {
      expect(patched.data.supplier.isPublicDirectory).toBe(true);
      expect(patched.data.supplier.categorySummary).toBe("Hırdavat");
      expect(patched.data.supplier.city).toBe("Ankara");
      expect(patched.data.supplier.taxVerified).toBe(true);
      expect(patched.data.supplier.trustScore.taxVerified).toBe(true);
    }
  });

  it("şema mühürü: SupplierProfile camelCase alanları canlı snake_case kolonlara maplenir", () => {
    const schema = readFileSync(join(ROOT, "prisma/schema/commerce.prisma"), "utf8");
    for (const [field, column] of [
      ["displayName", "display_name"],
      ["contactEmail", "contact_email"],
      ["contactPhone", "contact_phone"],
      ["feedFormat", "feed_format"],
      ["feedAuthSeal", "feed_auth_seal"],
      ["feedAuthHint", "feed_auth_hint"],
      ["orderNotifyEmail", "order_notify_email"],
      ["orderWebhookUrl", "order_webhook_url"],
      ["orderWebhookSeal", "order_webhook_seal"],
    ] as const) {
      expect(schema).toMatch(new RegExp(`${field}\\s+[^\\n]*@map\\("${column}"\\)`));
    }
  });

  it("yüzey mühürü: dizin rotası session + gizli alan sızdırmaz", () => {
    const route = readFileSync(join(ROOT, "app/api/commerce/suppliers/directory/route.ts"), "utf8");
    expect(route).toContain('export const auth = "session"');
    expect(route).toContain("getSupplierDirectory");

    const map = readFileSync(join(ROOT, "lib/kernel/security/route-auth-map.ts"), "utf8");
    expect(map).toContain('"/api/commerce/suppliers/directory": "session"');

    const service = readFileSync(join(ROOT, "lib/commerce/supplier/service.ts"), "utf8");
    expect(service).toContain("listPublicSupplierDirectory");
    expect(service).toContain("isPublicDirectory: true");
    expect(service).toContain("activeItemCount");
    expect(service).toContain("autoSuspendedFromDirectory");
    expect(service).toContain("computeSupplierTrustScore");
    expect(service).not.toMatch(/listPublicSupplierDirectory[\s\S]{0,1200}feedUrl/);
    expect(service).not.toMatch(/directoryEntryView[\s\S]{0,400}feedAuthSeal/);
    expect(service).not.toMatch(/directoryEntryView[\s\S]{0,400}taxIdHash/);
  });
});
