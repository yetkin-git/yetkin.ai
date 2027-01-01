import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * B1 / H1 — gelir sızıntısı kapısı.
 *
 * Kilitlenen davranış:
 * 1. Yeni mağaza **STARTER** doğar (`createCommerceStore`).
 * 2. Aktif lisansı/denemesi olmayan mağaza ücretli özelliği çağıramaz → 403.
 * 3. Lisans açık olsa bile `planCode` düşükse ücretli özellik 403 (plan kademesi).
 * 4. Plan yalnız `stampStorePlan` (CLEARED köprüsü) ile yükselir — `plan-gates`
 *    bilinmeyen kodu STARTER sayar (fail-closed).
 * 5. İkinci mağaza: hiç açık lisans yoksa 403.
 */

const mocks = vi.hoisted(() => ({
  storeFindFirst: vi.fn(),
  storeFindMany: vi.fn(),
  subscriptionFindUnique: vi.fn(),
  storeCreate: vi.fn(),
  slugTaken: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  markPrismaBoundStore: <T extends object>(store: T) => store,
  prismaBoundStoreDatabase: () => null,
  getPrisma: () => ({
    commerceStore: {
      findFirst: mocks.storeFindFirst,
      findMany: mocks.storeFindMany,
      create: mocks.storeCreate,
      findUnique: mocks.slugTaken,
    },
    commerceSubscription: { findUnique: mocks.subscriptionFindUnique },
  }),
}));

const OWNER = "11111111-1111-4111-8111-111111111111";
const STORE = "22222222-2222-4222-8222-222222222222";

const FUTURE = new Date("2099-01-01T00:00:00.000Z");
const PAST = new Date("2020-01-01T00:00:00.000Z");

function subscriptionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub-1",
    storeId: STORE,
    ownerUserId: OWNER,
    status: "ACTIVE",
    listPriceMinor: 349_000,
    appliedMerchantOids: [],
    expiresAt: FUTURE,
    trialEndsAt: null,
    currentPeriodEnd: FUTURE,
    cancelAtPeriodEnd: false,
    paytrUtoken: "",
    paytrCtoken: "",
    dunningAttempts: 0,
    lastDunningAt: null,
    trialPending: false,
    trialQuestionsUsed: 0,
    trialOptimizationsUsed: 0,
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    updatedAt: new Date("2026-11-01T00:00:00.000Z"),
    ...overrides,
  };
}

describe("B1 — lisanssız mağaza ücretli özellik alamaz", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.storeFindFirst.mockResolvedValue({ id: STORE, planCode: "GROWTH" });
  });

  it("lisans yoksa GROWTH planında bile 403 + yükseltme mesajı", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(null);
    const { enforcePlanFeature, COMMERCE_LICENSE_REQUIRED_MESSAGE } = await import(
      "@/lib/commerce/plan-guard"
    );
    const denied = await enforcePlanFeature(OWNER, STORE, "repricer");
    expect(denied).toMatchObject({ ok: false, status: 403 });
    expect(denied?.error).toBe(COMMERCE_LICENSE_REQUIRED_MESSAGE);
  });

  it("süresi geçmiş lisans ücretli özellik açmaz", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(
      subscriptionRow({ status: "ACTIVE", expiresAt: PAST, currentPeriodEnd: PAST }),
    );
    const { enforcePlanFeature } = await import("@/lib/commerce/plan-guard");
    expect(await enforcePlanFeature(OWNER, STORE, "campaign")).toMatchObject({
      ok: false,
      status: 403,
    });
  });

  it("geçerli deneme (TRIALING) ücretli özelliği açar", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(
      subscriptionRow({ status: "TRIALING", trialEndsAt: FUTURE, currentPeriodEnd: FUTURE }),
    );
    const { enforcePlanFeature } = await import("@/lib/commerce/plan-guard");
    expect(await enforcePlanFeature(OWNER, STORE, "radar")).toBeNull();
  });

  it("lisans açık olsa da STARTER kademesi ücretli özelliği keser", async () => {
    mocks.storeFindFirst.mockResolvedValue({ id: STORE, planCode: "STARTER" });
    mocks.subscriptionFindUnique.mockResolvedValue(subscriptionRow());
    const { enforcePlanFeature } = await import("@/lib/commerce/plan-guard");
    expect(await enforcePlanFeature(OWNER, STORE, "repricer")).toMatchObject({
      ok: false,
      status: 403,
    });
  });

  it("lisans okunamazsa kapı kapanır (fail-closed)", async () => {
    mocks.subscriptionFindUnique.mockRejectedValue(new Error("db down"));
    const { enforcePlanFeature } = await import("@/lib/commerce/plan-guard");
    expect(await enforcePlanFeature(OWNER, STORE, "bundle")).toMatchObject({
      ok: false,
      status: 403,
    });
  });

  it("hiç mağazası yoksa ilk mağaza lisans şartına takılmaz", async () => {
    mocks.storeFindMany.mockResolvedValue([]);
    const { guardAdditionalStore } = await import("@/lib/commerce/plan-guard");
    expect(await guardAdditionalStore(OWNER)).toEqual({ ok: true });
    expect(mocks.subscriptionFindUnique).not.toHaveBeenCalled();
  });

  it("sahibin hiç açık lisansı yoksa ikinci mağaza açılmaz", async () => {
    mocks.storeFindMany.mockResolvedValue([{ id: STORE, planCode: "STARTER" }]);
    mocks.subscriptionFindUnique.mockResolvedValue(null);
    const { guardAdditionalStore } = await import("@/lib/commerce/plan-guard");
    expect(await guardAdditionalStore(OWNER)).toMatchObject({ ok: false, status: 403 });
  });

  it("açık GROWTH lisansıyla ikinci mağaza açılabilir, dördüncü reddedilir", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(subscriptionRow());
    const { guardAdditionalStore } = await import("@/lib/commerce/plan-guard");

    mocks.storeFindMany.mockResolvedValue([{ id: STORE, planCode: "GROWTH" }]);
    expect(await guardAdditionalStore(OWNER)).toEqual({ ok: true });

    mocks.storeFindMany.mockResolvedValue([
      { id: STORE, planCode: "GROWTH" },
      { id: "store-2", planCode: "STARTER" },
      { id: "store-3", planCode: "STARTER" },
    ]);
    expect(await guardAdditionalStore(OWNER)).toMatchObject({ ok: false, status: 403 });
  });
});

describe("B1 — STARTER varsayılanı ve fail-closed kod çözümü", () => {
  it("yeni mağaza STARTER doğar", async () => {
    const { createCommerceStore } = await import("@/lib/commerce/service");
    const { createMemoryCommerceRepository } = await import("@/lib/commerce/memory-repository");
    const repo = createMemoryCommerceRepository();
    const created = await createCommerceStore(repo, OWNER, { name: "Tezgâh" });
    expect(created.ok).toBe(true);
    const store = await repo.findStoreForOwner(OWNER, (created.ok ? created.data.store.id : "") as string);
    expect(store?.planCode).toBe("STARTER");
    expect(store?.status).toBe("DRAFT");
  });

  it("normalizeCommercePlan bilinmeyen kodu STARTER sayar", async () => {
    const { normalizeCommercePlan, highestCommercePlan, commercePlanSpec } = await import(
      "@/lib/commerce/plan-gates"
    );
    expect(normalizeCommercePlan(null)).toBe("STARTER");
    expect(normalizeCommercePlan("")).toBe("STARTER");
    expect(normalizeCommercePlan(undefined)).toBe("STARTER");
    // Geçerli kodlar korunur; **küçük harf** tanınmaz (kolon enum'dur).
    expect(normalizeCommercePlan("GROWTH")).toBe("GROWTH");
    expect(normalizeCommercePlan("growth")).toBe("STARTER");
    expect(highestCommercePlan([])).toBe("STARTER");
    expect(commercePlanSpec("STARTER").features).toEqual(["storePixels", "storeCoupons"]);
  });

  it("DB şeması ve göç varsayılanı STARTER yazar", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const schema = readFileSync(join(process.cwd(), "prisma/schema/commerce.prisma"), "utf8");
    expect(schema).toContain("planCode     CommercePlanCode    @default(STARTER)");
    expect(schema).not.toContain("@default(GROWTH) @map(\"plan_code\")");
    const sql = readFileSync(
      join(
        process.cwd(),
        "prisma/migrations/20261130120000_commerce_store_plan_starter_default/migration.sql",
      ),
      "utf8",
    );
    expect(sql).toContain("\"plan_code\" SET DEFAULT 'STARTER'");
    // Mevcut satırların verisi değiştirilmez: yalnız DEFAULT döner.
    expect(sql).not.toMatch(/UPDATE\s+"commerce_stores"/i);
  });
});

describe("H1 — lisans ekranı sessizce Büyüme'ye kilitlemez", () => {
  it("plansız açılışta `planCode` null kalır ve üç paket listelenir", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const page = readFileSync(
      join(process.cwd(), "app/(kernel)/magazam/[storeId]/lisans/page.tsx"),
      "utf8",
    );
    // Eski hata: `planCode ?? "growth"`.
    expect(page).not.toContain('planCode ?? "growth"');
    expect(page).toContain("planCode={planUnit}");
    // H1: üç kademe ticari katmanda çözülür (page sunucu-only Prisma store import etmez).
    expect(page).toContain("loadLicensePlanOptions");
    expect(readFileSync(join(process.cwd(), "lib/commerce/cockpit-load.ts"), "utf8")).toContain(
      "COMMERCE_PLANS.map",
    );

    const ui = readFileSync(
      join(process.cwd(), "components/commerce/license-checkout.tsx"),
      "utf8",
    );
    expect(ui).toContain("data-license-plan-picker");
    expect(ui).toContain("data-license-plan-option");
    expect(ui).toContain("planCode ?? null");
    expect(ui).toContain("licenseChoosePlanCta");
    // Paket seçilmeden ödeme başlamaz.
    expect(ui).toMatch(/catalogOpen &&\s+planChosen/u);

    const copy = readFileSync(join(process.cwd(), "lib/copy/sen-voice/magazam.ts"), "utf8");
    expect(copy).toContain("licensePlanPickerTitle");
    expect(copy).toContain("licensePlanRequired");
  });

  it("sunucu gövdesinde plan yoksa en ucuz kademeye düşer", async () => {
    const { parseCommerceSubscriptionPlan } = await import("@/lib/commerce/subscription-checkout");
    expect(parseCommerceSubscriptionPlan({})).toBe("starter");
    expect(parseCommerceSubscriptionPlan({ planCode: "uydurma" })).toBe("starter");
    expect(parseCommerceSubscriptionPlan({ planCode: "growth" })).toBe("growth");
  });
});
