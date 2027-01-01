import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryCommerceRepository } from "@/lib/commerce/memory-repository";
import { connectChannel } from "@/lib/commerce/os-service";
import { createCommerceProduct, createCommerceStore, createCommerceVariant } from "@/lib/commerce/service";
import type { ProductRow, VariantRow } from "@/lib/commerce/types";

const mocks = vi.hoisted(() => ({
  subscriptionFindUnique: vi.fn(),
  salesChannelUpsert: vi.fn(),
  salesChannelFindMany: vi.fn(),
  credentialUpsert: vi.fn(),
  credentialDeleteMany: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  markPrismaBoundStore: <T extends object>(store: T) => store,
  prismaBoundStoreDatabase: () => null,
  getPrisma: () => ({
    commerceSubscription: { findUnique: mocks.subscriptionFindUnique },
    salesChannel: { upsert: mocks.salesChannelUpsert, findMany: mocks.salesChannelFindMany },
    commerceMarketplaceCredential: {
      upsert: mocks.credentialUpsert,
      deleteMany: mocks.credentialDeleteMany,
    },
  }),
}));

const OWNER = "44444444-4444-4444-8444-444444444444";
const FUTURE = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);

function subscriptionRow(storeId: string) {
  return {
    id: `sub-${storeId}`,
    storeId,
    ownerUserId: OWNER,
    status: "ACTIVE",
    listPriceMinor: 149_000,
    appliedMerchantOids: [],
    expiresAt: FUTURE,
    trialEndsAt: null,
    currentPeriodEnd: FUTURE,
    cancelAtPeriodEnd: false,
    autoRenewalAccepted: true,
    autoRenewalConsentAt: new Date(),
    paytrUtoken: "",
    paytrCtoken: "",
    dunningAttempts: 0,
    lastDunningAt: null,
    trialPending: false,
    trialQuestionsUsed: 0,
    trialOptimizationsUsed: 0,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
  };
}

async function newStore(planCode: "STARTER" | "GROWTH" | "SCALE" = "STARTER") {
  const repo = createMemoryCommerceRepository();
  const created = await createCommerceStore(repo, OWNER, { name: "Kapasite Mağazası" });
  if (!created.ok) {
    throw new Error(created.error);
  }
  const storeId = created.data.store.id;
  if (typeof storeId !== "string") {
    throw new Error("Mağaza kimliği yok.");
  }
  const store = await repo.findStoreForOwner(OWNER, storeId);
  if (!store) {
    throw new Error("Mağaza yok.");
  }
  await repo.updateStore({ ...store, planCode, updatedAt: new Date() });
  return { repo, storeId };
}

function seedProduct(storeId: string): ProductRow {
  const now = new Date();
  return {
    id: "product-seed",
    storeId,
    title: "Katalog kartı",
    description: "Kapasite testi",
    category: "Genel",
    attributes: [],
    otherNote: "",
    listingMarket: null,
    source: "MANUAL",
    status: "DRAFT",
    approvedStockQty: 0,
    createdAt: now,
    updatedAt: now,
  };
}

function seedVariant(storeId: string, index: number): VariantRow {
  const now = new Date();
  return {
    id: `variant-${index}`,
    storeId,
    productId: "product-seed",
    sku: `SKU-${String(index).padStart(5, "0")}`,
    barcode: null,
    amountMinor: 10_000,
    onHandQty: 0,
    safetyBuffer: 0,
    status: "DRAFT",
    createdAt: now,
    updatedAt: now,
  };
}

async function seedVariants(repo: ReturnType<typeof createMemoryCommerceRepository>, storeId: string, count: number) {
  await repo.insertProduct(seedProduct(storeId));
  for (let index = 0; index < count; index += 1) {
    await repo.insertVariant(seedVariant(storeId, index));
  }
}

function draftCard(sku: string) {
  return {
    mode: "draft",
    title: "Yeni kart",
    description: "Plan kapasitesi testi",
    category: "Genel",
    sku,
    amountMinor: 10_000,
    onHandQty: 0,
    safetyBuffer: 0,
  };
}

beforeEach(() => {
  vi.stubEnv("COMMERCE_CREDENTIAL_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  mocks.subscriptionFindUnique.mockReset().mockImplementation(async ({ where }: { where: { storeId: string } }) =>
    subscriptionRow(where.storeId),
  );
  mocks.salesChannelUpsert.mockReset().mockResolvedValue({});
  mocks.salesChannelFindMany.mockReset().mockResolvedValue([]);
  mocks.credentialUpsert.mockReset().mockResolvedValue({});
  mocks.credentialDeleteMany.mockReset().mockResolvedValue({ count: 0 });
});

describe("COMM-02 — pazaryeri kanal kapasitesi", () => {
  it("STARTER ikinci farklı pazaryerini sunucuda 403 ile keser", async () => {
    const { repo, storeId } = await newStore("STARTER");
    mocks.salesChannelFindMany.mockResolvedValue([{ kind: "TRENDYOL" }]);

    const result = await connectChannel(
      repo,
      OWNER,
      "HEPSIBURADA",
      true,
      "hepsi-api-key-1",
      "HB00001234",
      "secret-value-1",
      { storeId },
    );

    expect(result).toEqual({
      ok: false,
      status: 403,
      error: "Başlangıç planında 1 pazaryeri var. İkinci kanal için Büyüme planına geç.",
    });
    expect(mocks.salesChannelUpsert).not.toHaveBeenCalled();
    expect(mocks.credentialUpsert).not.toHaveBeenCalled();
  });

  it("STARTER aynı kanalı yeniden bağlayabilir; GROWTH ikinci kanalı açabilir", async () => {
    const starter = await newStore("STARTER");
    mocks.salesChannelFindMany.mockResolvedValue([{ kind: "TRENDYOL" }]);
    const reconnect = await connectChannel(
      starter.repo,
      OWNER,
      "TRENDYOL",
      true,
      "trendyol-api-key-1",
      "27380001",
      "secret-value-1",
      { storeId: starter.storeId },
    );
    expect(reconnect.ok).toBe(true);

    const growth = await newStore("GROWTH");
    mocks.salesChannelFindMany.mockResolvedValue([{ kind: "TRENDYOL" }]);
    const connected = await connectChannel(
      growth.repo,
      OWNER,
      "HEPSIBURADA",
      true,
      "hepsi-api-key-1",
      "HB00001234",
      "secret-value-1",
      { storeId: growth.storeId },
    );
    expect(connected.ok).toBe(true);
  });
});

describe("COMM-02 — SKU yazma kapasitesi", () => {
  it("STARTER 250 SKU sınırında manuel ürün ve varyant yazımını 403 ile keser", async () => {
    const { repo, storeId } = await newStore("STARTER");
    await seedVariants(repo, storeId, 250);

    const product = await createCommerceProduct(repo, OWNER, storeId, draftCard("SKU-NEW-1"), "cap-product-1");
    expect(product).toEqual({
      ok: false,
      status: 403,
      error: "Bu planda SKU sınırı doldu. Büyüme planına geç, yeni kart ekle.",
    });

    const variant = await createCommerceVariant(repo, OWNER, storeId, "product-seed", draftCard("SKU-NEW-2"), "cap-variant-1");
    expect(variant).toEqual({
      ok: false,
      status: 403,
      error: "Bu planda SKU sınırı doldu. Büyüme planına geç, yeni kart ekle.",
    });
    expect(await repo.countVariants(storeId)).toBe(250);
  });

  it("GROWTH 2500. SKU'yu yazar; 2501. SKU'da Kurumsal yükseltmesi döner", async () => {
    const { repo, storeId } = await newStore("GROWTH");
    await seedVariants(repo, storeId, 2_499);

    const product = await createCommerceProduct(repo, OWNER, storeId, draftCard("SKU-GROWTH-2500"), "cap-product-growth");
    expect(product.ok).toBe(true);
    expect(await repo.countVariants(storeId)).toBe(2_500);

    const denied = await createCommerceProduct(repo, OWNER, storeId, draftCard("SKU-GROWTH-2501"), "cap-product-growth-2");
    expect(denied).toEqual({
      ok: false,
      status: 403,
      error: "Bu planda SKU sınırı doldu. Kurumsal planına geç, yeni kart ekle.",
    });
    expect(await repo.countVariants(storeId)).toBe(2_500);
  });
});
