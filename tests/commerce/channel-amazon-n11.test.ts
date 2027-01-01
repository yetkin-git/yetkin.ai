import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AMAZON_TR_MARKETPLACE_ID } from "@/lib/commerce/channel-credentials";
import { openCommerceCredential, sealCommerceCredential } from "@/lib/commerce/credential-seal";
import { createMemoryCommerceRepository } from "@/lib/commerce/memory-repository";
import {
  amazonListingsFeedDocument,
  patchAmazonListingItem,
  readAmazonOrderItems,
  submitAmazonListingsFeed,
} from "@/lib/commerce/amazon-client";
import { pushN11PriceAndStock, readN11OrderPackages } from "@/lib/commerce/n11-client";
import { connectChannel } from "@/lib/commerce/os-service";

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

const ROOT = process.cwd();
const OWNER = "44444444-4444-4444-8444-444444444444";
const FUTURE = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
const APP_KEY = "n11-app-key-aaaa";
const APP_SECRET = "n11-app-secret-zzzz";
const SELLER = "A1B2C3D4E5F6G";
const CLIENT_ID = "amzn1.application-oa2-client.clientid99";
const CLIENT_SECRET = "client-secret-value-zz";
const REFRESH = "Atzr|refresh-token-value-qq";

function subscriptionRow() {
  return {
    id: "sub-1",
    storeId: "store-pool",
    ownerUserId: OWNER,
    status: "ACTIVE",
    listPriceMinor: 9900,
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
    createdAt: new Date("2026-11-01T00:00:00Z"),
    updatedAt: new Date("2026-11-01T00:00:00Z"),
  };
}

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

beforeEach(() => {
  vi.stubEnv("COMMERCE_CREDENTIAL_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  mocks.subscriptionFindUnique.mockReset().mockResolvedValue(subscriptionRow());
  mocks.salesChannelUpsert.mockReset().mockResolvedValue({});
  mocks.salesChannelFindMany.mockReset().mockResolvedValue([]);
  mocks.credentialUpsert.mockReset().mockResolvedValue({});
  mocks.credentialDeleteMany.mockReset().mockResolvedValue({ count: 0 });
});

describe("N11 bağlantı doğrulaması", () => {
  it("geçersiz anahtar 422 döner ve kasaya yazılmaz", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 401 }));
    const repo = createMemoryCommerceRepository();
    const result = await connectChannel(repo, OWNER, "N11", true, APP_KEY, undefined, APP_SECRET, { fetchImpl });
    expect(result).toEqual({ ok: false, status: 422, error: "N11 API anahtarı veya sırrı geçersiz." });
    expect(mocks.credentialUpsert).not.toHaveBeenCalled();
    expect(mocks.salesChannelUpsert).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("kısa anahtar ağa çıkmadan reddedilir", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const repo = createMemoryCommerceRepository();
    const result = await connectChannel(repo, OWNER, "N11", true, "ab", undefined, APP_SECRET, { fetchImpl });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("N11 API Key 4–256 karakter olmalıdır.");
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("geçerli anahtar mühürlenir ve sır yanıtta düz metin değildir", async () => {
    const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
      expect(String(url)).toContain("/ms/product-query");
      expect(new Headers(init.headers).get("appkey")).toBe(APP_KEY);
      expect(new Headers(init.headers).get("appsecret")).toBe(APP_SECRET);
      return new Response("{}", { status: 200 });
    });
    const repo = createMemoryCommerceRepository();
    const result = await connectChannel(repo, OWNER, "N11", true, APP_KEY, undefined, APP_SECRET, { fetchImpl });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("CONNECTED");
      expect(result.data.hint).toBe("aaaa");
      expect(JSON.stringify(result)).not.toContain(APP_SECRET);
    }
    const vault = mocks.credentialUpsert.mock.calls[0]?.[0] as {
      where: { storeId_channel: { storeId: string; channel: string } };
      create: { apiSecretSeal: string; supplierSeal: string };
    };
    expect(vault.where.storeId_channel.channel).toBe("N11");
    expect(vault.create.apiSecretSeal.startsWith("ccred1:")).toBe(true);
    expect(vault.create.apiSecretSeal).not.toContain(APP_SECRET);
    expect(
      openCommerceCredential(vault.create.apiSecretSeal, "apiSecret", vault.where.storeId_channel.storeId, process.env, "N11"),
    ).toBe(APP_SECRET);
    expect(() =>
      openCommerceCredential(vault.create.apiSecretSeal, "apiSecret", vault.where.storeId_channel.storeId, process.env, "TRENDYOL"),
    ).toThrow();
  });
});

describe("Amazon bağlantı doğrulaması", () => {
  it("geçersiz yenileme jetonu 422 döner ve kasaya yazılmaz", async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
    const repo = createMemoryCommerceRepository();
    const result = await connectChannel(repo, OWNER, "AMAZON", true, CLIENT_ID, SELLER, CLIENT_SECRET, {
      refreshToken: REFRESH,
      fetchImpl,
    });
    expect(result).toEqual({ ok: false, status: 422, error: "Amazon Refresh Token geçersiz." });
    expect(mocks.credentialUpsert).not.toHaveBeenCalled();
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("/auth/o2/token");
  });

  it("Türkiye pazarı yoksa bağlanmaz", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes("/auth/o2/token")) {
        return new Response(JSON.stringify({ access_token: "atoken-test" }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          payload: [{ marketplace: { id: "ATVPDKIKX0DER" }, participation: { isParticipating: true } }],
        }),
        { status: 200 },
      );
    });
    const repo = createMemoryCommerceRepository();
    const result = await connectChannel(repo, OWNER, "AMAZON", true, CLIENT_ID, SELLER, CLIENT_SECRET, {
      refreshToken: REFRESH,
      fetchImpl,
    });
    expect(result).toEqual({ ok: false, status: 422, error: "Bu satıcı Türkiye pazarında yetkili görünmüyor." });
    expect(mocks.credentialUpsert).not.toHaveBeenCalled();
  });

  it("geçerli kimlik mühürlenir; secret ve refresh token düz metin dönmez", async () => {
    const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).includes("/auth/o2/token")) {
        const body = String(init.body);
        expect(body).toContain("grant_type=refresh_token");
        expect(body).toContain(encodeURIComponent(REFRESH));
        return new Response(JSON.stringify({ access_token: "atoken-test" }), { status: 200 });
      }
      expect(new Headers(init.headers).get("x-amz-access-token")).toBe("atoken-test");
      expect(new Headers(init.headers).get("x-amz-access-token")).not.toBe(REFRESH);
      return new Response(
        JSON.stringify({
          payload: [{ marketplace: { id: AMAZON_TR_MARKETPLACE_ID }, participation: { isParticipating: true } }],
        }),
        { status: 200 },
      );
    });
    const repo = createMemoryCommerceRepository();
    const result = await connectChannel(repo, OWNER, "AMAZON", true, CLIENT_ID, SELLER, CLIENT_SECRET, {
      refreshToken: REFRESH,
      fetchImpl,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.hint).toBe("id99");
      expect(JSON.stringify(result)).not.toContain(CLIENT_SECRET);
      expect(JSON.stringify(result)).not.toContain(REFRESH);
    }
    const vault = mocks.credentialUpsert.mock.calls[0]?.[0] as {
      where: { storeId_channel: { storeId: string; channel: string } };
      create: { refreshTokenSeal: string; marketplaceId: string; apiSecretSeal: string };
    };
    expect(vault.where.storeId_channel.channel).toBe("AMAZON");
    expect(vault.create.marketplaceId).toBe(AMAZON_TR_MARKETPLACE_ID);
    expect(vault.create.refreshTokenSeal.startsWith("ccred1:")).toBe(true);
    expect(vault.create.refreshTokenSeal).not.toContain(REFRESH);
    expect(vault.create.apiSecretSeal).not.toContain(CLIENT_SECRET);
    const storeId = vault.where.storeId_channel.storeId;
    expect(openCommerceCredential(vault.create.refreshTokenSeal, "refreshToken", storeId, process.env, "AMAZON")).toBe(REFRESH);
    expect(() => openCommerceCredential(vault.create.refreshTokenSeal, "apiSecret", storeId, process.env, "AMAZON")).toThrow();
  });

  it("lisanssız bağlama Amazon'a istek atmaz", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(null);
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const repo = createMemoryCommerceRepository();
    const result = await connectChannel(repo, OWNER, "AMAZON", true, CLIENT_ID, SELLER, CLIENT_SECRET, {
      refreshToken: REFRESH,
      fetchImpl,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("Trendyol bağlama yeni kanalların el sıkışmasını çağırmaz", () => {
  it("geçerli Trendyol kimliği fetchImpl olsa da ağa çıkmaz", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("trendyol el sıkışması yok");
    });
    const repo = createMemoryCommerceRepository();
    const result = await connectChannel(repo, OWNER, "TRENDYOL", true, "trendyol-api-key-1", "27380001", "secret-value-1", {
      fetchImpl,
    });
    expect(result.ok).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("N11 ve Amazon istemcisi fiyat uydurmaz", () => {
  it("fiyatsız N11 gövdesinde salePrice yoktur", async () => {
    let body = "";
    await pushN11PriceAndStock({
      appKey: APP_KEY,
      appSecret: APP_SECRET,
      stockCode: "KALEM",
      quantity: 3,
      fetchImpl: async (_url, init) => {
        body = String(init.body);
        return new Response("{}", { status: 200 });
      },
    });
    expect(body).toContain('"quantity":3');
    expect(body).not.toContain("salePrice");
  });

  it("bozuk N11 satırı siparişe yazılmaz", () => {
    const packages = readN11OrderPackages({
      content: [
        {
          id: 11,
          orderNumber: "N-1",
          shipmentPackageStatus: "Created",
          lines: [
            { orderLineId: 9, stockCode: "KALEM", quantity: 2 },
            { orderLineId: 10, stockCode: "KALEM", quantity: "2" },
          ],
        },
      ],
    });
    expect(packages).toHaveLength(1);
    expect(packages[0]?.lines).toEqual([
      { lineId: "9", stockCode: "KALEM", quantity: 2, status: null },
    ]);
  });

  it("Amazon yaması satıcı ve Türkiye pazarını taşır, fiyatsızda teklif yazmaz", async () => {
    let url = "";
    let method = "";
    let body = "";
    await patchAmazonListingItem({
      accessToken: "atoken-test",
      sellerId: SELLER,
      marketplaceId: AMAZON_TR_MARKETPLACE_ID,
      sku: "KALEM",
      quantity: 4,
      fetchImpl: async (target, init) => {
        url = target;
        method = init.method ?? "";
        body = String(init.body);
        return new Response("{}", { status: 200 });
      },
    });
    expect(method).toBe("PATCH");
    expect(url).toContain(`/listings/2021-08-01/items/${SELLER}/KALEM`);
    expect(url).toContain(`marketplaceIds=${AMAZON_TR_MARKETPLACE_ID}`);
    expect(body).toContain('"quantity":4');
    expect(body).not.toContain("purchasable_offer");
  });

  it("SKU’su olmayan Amazon kalemi düşer", () => {
    const page = readAmazonOrderItems({
      payload: {
        OrderItems: [
          { OrderItemId: "1", SellerSKU: "SKU-1", QuantityOrdered: 2 },
          { OrderItemId: "2", QuantityOrdered: 1 },
        ],
      },
    });
    expect(page.items).toEqual([{ orderItemId: "1", sellerSku: "SKU-1", quantity: 2 }]);
  });

  it("feed belgesi fiyat yokken fiyat alanı taşımaz ve dönen adrese yüklenir", async () => {
    const document = amazonListingsFeedDocument({
      sellerId: SELLER,
      marketplaceId: AMAZON_TR_MARKETPLACE_ID,
      sku: "KALEM",
      quantity: 4,
    });
    expect(JSON.stringify(document)).not.toContain("purchasable_offer");
    const calls: Array<{ url: string; method: string; body: string }> = [];
    await submitAmazonListingsFeed({
      accessToken: "atoken-test",
      sellerId: SELLER,
      marketplaceId: AMAZON_TR_MARKETPLACE_ID,
      sku: "KALEM",
      quantity: 4,
      fetchImpl: async (url, init) => {
        calls.push({ url, method: init.method ?? "", body: typeof init.body === "string" ? init.body : "" });
        if (url.endsWith("/documents")) {
          return new Response(JSON.stringify({ feedDocumentId: "doc-1", url: "https://upload.example/doc" }), { status: 200 });
        }
        return new Response("{}", { status: 200 });
      },
    });
    expect(calls.map((call) => call.method)).toEqual(["POST", "PUT", "POST"]);
    expect(calls[1]?.url).toBe("https://upload.example/doc");
    expect(calls[1]?.body).not.toContain("purchasable_offer");
    expect(calls[2]?.body).toContain("JSON_LISTINGS_FEED");
    expect(calls[2]?.body).toContain(AMAZON_TR_MARKETPLACE_ID);
  });
});

describe("sırrın ekrana çıkmaması ve kuyruk", () => {
  it("kokpit kanal sorgusu mührü seçmez; arayüz sırrı maskeler", () => {
    const load = read("lib/commerce/os-load.ts");
    expect(load).not.toContain("apiKeySeal");
    expect(load).not.toContain("refreshTokenSeal");
    const ui = read("components/commerce/os-cockpit.tsx");
    expect(ui).toContain("Amazon ve N11 kimlikleri yalnız bu OS yüzeyinden");
    expect(ui).toContain("Kanalları şimdi güncelle");
    expect(ui).not.toContain("tek kuyruktan");
    expect(ui).toContain("••••••••");
    expect(ui).toContain('aria-label="N11 API Key"');
    expect(ui).toContain('aria-label="Amazon Refresh Token"');
    expect(ui).toContain("data-channel-os-only");
    expect(ui).not.toContain("apiKeySeal");
    expect(ui).not.toContain("refreshTokenSeal");
    const jobs = read("lib/kernel/jobs/inngest.ts");
    expect(jobs).toContain('id: "n11-stock-push"');
    expect(jobs).toContain('id: "n11-order-pull"');
    expect(jobs).toContain('id: "amazon-stock-push"');
    expect(jobs).toContain('id: "amazon-order-pull"');
    const pending = read("lib/commerce/pending-listing-sync.ts");
    expect(pending).toContain("pushN11ListingStock");
    expect(pending).toContain("pushAmazonListingStock");
  });

  it("Amazon yenileme mührü API sırrı alanıyla açılmaz", () => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      COMMERCE_CREDENTIAL_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
    };
    const storeId = "store-seal";
    const sealed = sealCommerceCredential(REFRESH, "refreshToken", storeId, env, "AMAZON");
    expect(sealed).not.toContain(REFRESH);
    expect(openCommerceCredential(sealed, "refreshToken", storeId, env, "AMAZON")).toBe(REFRESH);
    expect(() => openCommerceCredential(sealed, "apiSecret", storeId, env, "AMAZON")).toThrow();
  });
});
