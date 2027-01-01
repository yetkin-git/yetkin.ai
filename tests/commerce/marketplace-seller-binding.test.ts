import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sha256Hex } from "@/lib/kernel/crypto/sha256";
import { createMemoryCommerceRepository } from "@/lib/commerce/memory-repository";
import { createMemoryMarketplaceRepository } from "@/lib/commerce/marketplace-memory";
import { deleteTrendyolCredential, putTrendyolCredential } from "@/lib/commerce/marketplace-service";
import { connectChannel } from "@/lib/commerce/os-service";
import { createCommerceStore } from "@/lib/commerce/service";
import {
  COMMERCE_TRIAL_SELLER_BOUND_MESSAGE,
  marketplaceSellerBindingHash,
  normalizeMarketplaceSellerId,
} from "@/lib/commerce/seller-binding";
import type { CommerceSubscriptionStatusName } from "@/lib/commerce/subscription";

const prismaMocks = vi.hoisted(() => ({
  subscriptionFindUnique: vi.fn(),
  salesChannelUpsert: vi.fn(),
  salesChannelFindMany: vi.fn(),
  credentialUpsert: vi.fn(),
  credentialDeleteMany: vi.fn(),
  sellerBindingFindUnique: vi.fn(),
  sellerBindingCreate: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  markPrismaBoundStore: <T extends object>(store: T) => store,
  prismaBoundStoreDatabase: () => null,
  getPrisma: () => ({
    commerceSubscription: { findUnique: prismaMocks.subscriptionFindUnique },
    salesChannel: { upsert: prismaMocks.salesChannelUpsert, findMany: prismaMocks.salesChannelFindMany },
    commerceMarketplaceCredential: {
      upsert: prismaMocks.credentialUpsert,
      deleteMany: prismaMocks.credentialDeleteMany,
    },
    commerceMarketplaceSellerBinding: {
      findUnique: prismaMocks.sellerBindingFindUnique,
      create: prismaMocks.sellerBindingCreate,
    },
  }),
}));

const OWNER = "44444444-4444-4444-8444-444444444444";
const ENV = {
  ...process.env,
  NODE_ENV: "test",
  COMMERCE_CREDENTIAL_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  COMMERCE_SELLER_BINDING_HMAC_SECRET: "seller-binding-test-secret-with-32-plus-chars",
} as NodeJS.ProcessEnv;
const SUPPLIER = "27380001";
const API_KEY = "trendyol-api-key-1";
const API_SECRET = "trendyol-secret-value";
const FUTURE = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);

function license(status: CommerceSubscriptionStatusName) {
  return {
    allowsOutgoing: async () => true,
    subscriptionStatus: async () => status,
  };
}

async function newStore(repo: ReturnType<typeof createMemoryCommerceRepository>, name: string): Promise<string> {
  const created = await createCommerceStore(repo, OWNER, { name });
  if (!created.ok) {
    throw new Error(created.error);
  }
  const id = created.data.store.id;
  if (typeof id !== "string") {
    throw new Error("Mağaza kimliği yok.");
  }
  return id;
}

function credentialBody() {
  return { supplierId: SUPPLIER, apiKey: API_KEY, apiSecret: API_SECRET };
}

function subscriptionRow(storeId: string, status: CommerceSubscriptionStatusName) {
  return {
    id: `sub-${storeId}`,
    storeId,
    ownerUserId: OWNER,
    status,
    listPriceMinor: 149_000,
    appliedMerchantOids: [],
    expiresAt: status === "ACTIVE" ? FUTURE : null,
    trialEndsAt: status === "TRIALING" ? FUTURE : null,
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

beforeEach(() => {
  vi.stubEnv("COMMERCE_CREDENTIAL_ENCRYPTION_KEY", ENV.COMMERCE_CREDENTIAL_ENCRYPTION_KEY ?? "");
  vi.stubEnv("COMMERCE_SELLER_BINDING_HMAC_SECRET", ENV.COMMERCE_SELLER_BINDING_HMAC_SECRET ?? "");
  prismaMocks.subscriptionFindUnique.mockReset();
  prismaMocks.salesChannelUpsert.mockReset().mockResolvedValue({});
  prismaMocks.salesChannelFindMany.mockReset().mockResolvedValue([]);
  prismaMocks.credentialUpsert.mockReset().mockResolvedValue({});
  prismaMocks.credentialDeleteMany.mockReset().mockResolvedValue({ count: 0 });
  prismaMocks.sellerBindingFindUnique.mockReset().mockResolvedValue(null);
  prismaMocks.sellerBindingCreate.mockReset().mockImplementation(async ({ data }) => data);
});

describe("CommerceMarketplaceSellerBinding — klasik kimlik masası", () => {
  it("aynı satıcı ikinci TRIALING mağazada reddedilir; ACTIVE ücretli mağazada izin verilir", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const trialA = await newStore(repo, "Deneme A");
    const trialB = await newStore(repo, "Deneme B");
    const paid = await newStore(repo, "Ücretli C");

    const first = await putTrendyolCredential(repo, market, ENV, OWNER, trialA, credentialBody(), "TRENDYOL", license("TRIALING"));
    expect(first.ok).toBe(true);

    const secondTrial = await putTrendyolCredential(repo, market, ENV, OWNER, trialB, credentialBody(), "TRENDYOL", license("TRIALING"));
    expect(secondTrial).toEqual({ ok: false, status: 409, error: COMMERCE_TRIAL_SELLER_BOUND_MESSAGE });

    const paidResult = await putTrendyolCredential(repo, market, ENV, OWNER, paid, credentialBody(), "TRENDYOL", license("ACTIVE"));
    expect(paidResult.ok).toBe(true);
  });

  it("kimlik silinse bile binding kalır; hash düz kimlik veya saltsız SHA-256 değildir", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const trialA = await newStore(repo, "Deneme silme A");
    const trialB = await newStore(repo, "Deneme silme B");

    expect((await putTrendyolCredential(repo, market, ENV, OWNER, trialA, credentialBody(), "TRENDYOL", license("TRIALING"))).ok).toBe(true);
    expect((await deleteTrendyolCredential(repo, market, OWNER, trialA, "TRENDYOL")).ok).toBe(true);

    const hash = marketplaceSellerBindingHash("TRENDYOL", SUPPLIER, ENV);
    const binding = await market.findSellerBinding("TRENDYOL", hash);
    expect(binding).not.toBeNull();
    expect(binding?.firstTrialStoreId).toBe(trialA);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(sha256Hex(`TRENDYOL:${normalizeMarketplaceSellerId(SUPPLIER)}`));
    expect(JSON.stringify(binding)).not.toContain(SUPPLIER);
    expect(hash).toBe(
      createHmac("sha256", ENV.COMMERCE_SELLER_BINDING_HMAC_SECRET ?? "")
        .update(`TRENDYOL:${normalizeMarketplaceSellerId(SUPPLIER)}`, "utf8")
        .digest("hex"),
    );

    const retry = await putTrendyolCredential(repo, market, ENV, OWNER, trialB, credentialBody(), "TRENDYOL", license("TRIALING"));
    expect(retry).toEqual({ ok: false, status: 409, error: COMMERCE_TRIAL_SELLER_BOUND_MESSAGE });
  });
});

describe("CommerceMarketplaceSellerBinding — kokpit connectChannel", () => {
  it("bağlantı kesildikten sonra bile ikinci TRIALING mağaza reddedilir; ACTIVE bağlanabilir", async () => {
    const repo = createMemoryCommerceRepository();
    const trialA = await newStore(repo, "Kokpit deneme A");
    const trialB = await newStore(repo, "Kokpit deneme B");
    const paid = await newStore(repo, "Kokpit ücretli C");
    const statuses = new Map([
      [trialA, "TRIALING" as const],
      [trialB, "TRIALING" as const],
      [paid, "ACTIVE" as const],
    ]);
    prismaMocks.subscriptionFindUnique.mockImplementation(async ({ where }: { where: { storeId: string } }) =>
      subscriptionRow(where.storeId, statuses.get(where.storeId) ?? "ACTIVE"),
    );

    const bindings = new Map<string, { id: string; channel: string; sellerHash: string; firstTrialStoreId: string; firstBoundAt: Date }>();
    prismaMocks.sellerBindingFindUnique.mockImplementation(async ({ where }: { where: { channel_sellerHash: { channel: string; sellerHash: string } } }) =>
      bindings.get(`${where.channel_sellerHash.channel}:${where.channel_sellerHash.sellerHash}`) ?? null,
    );
    prismaMocks.sellerBindingCreate.mockImplementation(async ({ data }: { data: { id: string; channel: string; sellerHash: string; firstTrialStoreId: string; firstBoundAt: Date } }) => {
      const key = `${data.channel}:${data.sellerHash}`;
      if (bindings.has(key)) {
        const error = new Error("unique") as Error & { code: string; meta: { target: string[] } };
        error.code = "P2002";
        error.meta = { 
target: ["channel", "seller_hash"] };
        throw error;
      }
      bindings.set(key, data);
      return data;
    });

    const first = await connectChannel(repo, OWNER, "TRENDYOL", true, API_KEY, SUPPLIER, API_SECRET, { storeId: trialA });
    expect(first.ok).toBe(true);
    expect(bindings.size).toBe(1);

    const disconnected = await connectChannel(repo, OWNER, "TRENDYOL", false, "", undefined, undefined, { storeId: trialA });
    expect(disconnected.ok).toBe(true);
    expect(bindings.size).toBe(1);

    prismaMocks.salesChannelUpsert.mockClear();
    prismaMocks.credentialUpsert.mockClear();
    const second = await connectChannel(repo, OWNER, "TRENDYOL", true, API_KEY, SUPPLIER, API_SECRET, { storeId: trialB });
    expect(second).toEqual({ ok: false, status: 409, error: COMMERCE_TRIAL_SELLER_BOUND_MESSAGE });
    expect(prismaMocks.salesChannelUpsert).not.toHaveBeenCalled();
    expect(prismaMocks.credentialUpsert).not.toHaveBeenCalled();

    const paidResult = await connectChannel(repo, OWNER, "TRENDYOL", true, API_KEY, SUPPLIER, API_SECRET, { storeId: paid });
    expect(paidResult.ok).toBe(true);
    expect(bindings.size).toBe(1);
  });
});
