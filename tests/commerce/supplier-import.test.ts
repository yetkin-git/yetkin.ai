import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  assertSalePriceAboveFloor,
  suggestedSaleFromWholesale,
} from "@/lib/commerce/supplier/floor-lock";
import { parseImportBody, stubRewriteCatalogCopy } from "@/lib/commerce/supplier/validate";
import { assertCommerceFeature } from "@/lib/commerce/plan-gates";

const ROOT = process.cwd();

const mocks = vi.hoisted(() => ({
  storeFindFirst: vi.fn(),
  subscriptionFindUnique: vi.fn(),
  linkFindFirst: vi.fn(),
  catalogFindFirst: vi.fn(),
  productCount: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    commerceStore: { findFirst: mocks.storeFindFirst },
    commerceSubscription: { findUnique: mocks.subscriptionFindUnique },
    storeSupplierLink: { findFirst: mocks.linkFindFirst },
    supplierCatalogItem: { findFirst: mocks.catalogFindFirst },
    commerceProduct: { count: mocks.productCount },
    $transaction: mocks.transaction,
  }),
}));

vi.mock("@/lib/commerce/subscription-prisma", () => ({
  createPrismaCommerceSubscriptionStore: () => ({
    findByStoreId: mocks.subscriptionFindUnique,
  }),
}));

vi.mock("@/lib/commerce/subscription", () => ({
  commerceLicenseActive: (row: { status?: string } | null) =>
    row != null && (row.status === "ACTIVE" || row.status === "TRIALING"),
}));

const OWNER = "11111111-1111-4111-8111-111111111111";
const STORE = "22222222-2222-4222-8222-222222222222";
const SUPPLIER = "33333333-3333-4333-8333-333333333333";
const ITEM = "44444444-4444-4444-8444-444444444444";

describe("tedarik aktarım iskeleti", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.subscriptionFindUnique.mockResolvedValue({
      status: "ACTIVE",
      expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      trialEndsAt: null,
      currentPeriodEnd: new Date("2099-01-01T00:00:00.000Z"),
    });
    mocks.productCount.mockResolvedValue(0);
  });

  it("import gövdesi katalog + marj doğrular", () => {
    const ok = parseImportBody({
      catalogItemId: ITEM,
      targetMarginBps: 2000,
      salePriceMinor: 12_000,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value).toMatchObject({
        catalogItemId: ITEM,
        targetMarginBps: 2_000,
        salePriceMinor: 12_000,
        floorLocked: true,
      });
    }
    expect(parseImportBody({ catalogItemId: "" }).ok).toBe(false);
  });

  it("stub rewrite başlık/açıklama üretir ve hash yazar", () => {
    const out = stubRewriteCatalogCopy({
      title: "Üretici kalemi",
      description: "Orijinal metin",
      category: "Kırtasiye",
    });
    expect(out.title.length).toBeGreaterThan(0);
    expect(out.description).toContain("Orijinal");
    expect(out.rewrittenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("aktarımda sale < wholesale → 4xx", () => {
    const wholesale = 5_000;
    const sale = suggestedSaleFromWholesale(wholesale, 0) - 1;
    const gate = assertSalePriceAboveFloor({
      salePriceMinor: sale,
      floorMinor: wholesale,
      floorLocked: true,
    });
    expect(gate.ok).toBe(false);
    if (!gate.ok) {
      expect(gate.status).toBe(422);
    }
  });

  it("STARTER mağazada supplierBridge 403", async () => {
    mocks.storeFindFirst.mockResolvedValue({ id: STORE, planCode: "STARTER" });
    const { enforcePlanFeature } = await import("@/lib/commerce/plan-guard");
    const denied = await enforcePlanFeature(OWNER, STORE, "supplierBridge");
    expect(denied).toMatchObject({ ok: false, status: 403 });
    expect(assertCommerceFeature("STARTER", "supplierBridge").ok).toBe(false);
  });

  it("GROWTH + lisans ile import wholesale=cost=floor yazar", async () => {
    mocks.storeFindFirst.mockResolvedValue({ id: STORE, planCode: "GROWTH", status: "ACTIVE" });
    mocks.catalogFindFirst.mockResolvedValue({
      id: ITEM,
      supplierId: SUPPLIER,
      externalSku: "SKU-1",
      barcode: null,
      title: "Kalem",
      description: "Mavi kalem",
      category: "Kırtasiye",
      attributesJson: [],
      wholesaleMinor: 1_000,
      msrpMinor: null,
      availableQty: 20,
      desiGrams: 100,
      vatBps: 2_000,
      status: "ACTIVE",
    });
    mocks.linkFindFirst
      .mockResolvedValueOnce({ id: "access-1" }) // access link
      .mockResolvedValueOnce(null); // already imported?

    const created: Record<string, unknown>[] = [];
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        storeSupplierLink: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            created.push({ type: "link", data });
            return { ...data, createdAt: new Date(), lastStockSyncAt: null };
          }),
          update: vi.fn(),
        },
        commerceProduct: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            created.push({ type: "product", data });
            return data;
          }),
        },
        commerceVariant: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            created.push({ type: "variant", data });
            return data;
          }),
        },
        commerceUnitEconomics: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            created.push({ type: "economics", data });
            return data;
          }),
        },
        commerceChannelPriceRule: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            created.push({ type: "rule", data });
            return data;
          }),
        },
      };
      return fn(tx);
    });

    const { importSupplierCatalogItem } = await import("@/lib/commerce/supplier/service");
    const result = await importSupplierCatalogItem(OWNER, STORE, {
      catalogItemId: ITEM,
      targetMarginBps: 1_500,
      salePriceMinor: 1_500,
      floorLocked: true,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.product.source).toBe("SUPPLIER_FEED");
    const economics = created.find((row) => row.type === "economics")?.data as {
      costMinor: number;
    };
    const rule = created.find((row) => row.type === "rule")?.data as {
      manualFloorMinor: number;
    };
    expect(economics.costMinor).toBe(1_000);
    expect(rule.manualFloorMinor).toBe(1_000);
  });

  it("platform kasa dosyalarına tedarik yazma importu eklenmez", () => {
    const service = readFileSync(join(ROOT, "lib/commerce/supplier/service.ts"), "utf8");
    const handlers = readFileSync(join(ROOT, "lib/commerce/supplier/handlers.ts"), "utf8");
    expect(service).not.toContain("paytr-license-bridge");
    expect(service).not.toContain("@/lib/kernel/money");
    expect(service).not.toContain("createPaymentOrder");
    expect(handlers).not.toContain("paytr-license-bridge");
    expect(handlers).not.toContain("@/lib/kernel/money");
  });
});
