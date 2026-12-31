import { describe, expect, it } from "vitest";
import {
  HTTP_RATE_LIMITS,
  matchEdgeRateLimit,
  resetHttpRateLimitBucketsForTests,
} from "@/lib/kernel/security/http-rate-limit";
import { postSetupRoute, type SetupHandlerDeps } from "@/lib/commerce/setup-handlers";
import { createMemoryCommerceRepository } from "@/lib/commerce/memory-repository";
import { createMemoryMarketplaceRepository } from "@/lib/commerce/marketplace-memory";
import { createCommerceProduct, createCommerceStore, patchCommerceStore } from "@/lib/commerce/service";
import {
  activateChannelSetup,
  pauseChannelSetup,
  readSetupCredentials,
  resumeChannelSetup,
  scanChannelSetup,
  type SetupServiceDeps,
} from "@/lib/commerce/setup-service";
import { putTrendyolCredentialRoute, putTrendyolListingRoute } from "@/lib/commerce/marketplace-handlers";
import { pushTrendyolListingStock, type TrendyolPorts } from "@/lib/commerce/trendyol-sync";
import type { CommerceRepository } from "@/lib/commerce/repository";

const OWNER = "11111111-1111-4111-8111-111111111111";
const SUPPLIER = "27380001";
const API_KEY = "api-key-value-1";
const API_SECRET = "super-secret-value";
const KEY = Buffer.from(new Uint8Array(32).map((_, index) => index + 1)).toString("base64");
const ENV = { COMMERCE_CREDENTIAL_ENCRYPTION_KEY: KEY, NODE_ENV: "test" } as NodeJS.ProcessEnv;

const TRENDYOL_CREDS = { supplierId: SUPPLIER, apiKey: API_KEY, apiSecret: API_SECRET };

function okFetch(): (url: string, init: RequestInit) => Promise<Response> {
  return async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
}

function failFetch(): (url: string, init: RequestInit) => Promise<Response> {
  return async () => new Response("unauthorized", { status: 401 });
}

async function stockedStore(repo: CommerceRepository) {
  const created = await createCommerceStore(repo, OWNER, { name: "Tezgâh" });
  if (!created.ok) {
    throw new Error(created.error);
  }
  const storeId = created.data.store.id as string;
  const opened = await patchCommerceStore(repo, OWNER, storeId, { status: "ACTIVE" });
  if (!opened.ok) {
    throw new Error(opened.error);
  }
  const product = await createCommerceProduct(
    repo,
    OWNER,
    storeId,
    {
      mode: "active",
      title: "Kupa",
      description: "Seramik kupa",
      category: "Mutfak",
      attributes: [],
      other: "",
      sku: "KUPA1",
      barcode: "8680000000001",
      amountMinor: 2500,
      onHandQty: 5,
      safetyBuffer: 0,
    },
    "550e8400-e29b-41d4-a716-446655440010",
  );
  if (!product.ok) {
    throw new Error(product.error);
  }
  return { storeId, variantId: (product.data.product.variants as Array<{ id: string }>)[0]!.id };
}

function deps(
  repo: CommerceRepository,
  market: ReturnType<typeof createMemoryMarketplaceRepository>,
  extra: Partial<SetupServiceDeps> = {},
): SetupServiceDeps {
  return {
    commerce: repo,
    marketplace: market,
    env: ENV,
    fetchImpl: okFetch(),
    license: { allowsOutgoing: async () => true, subscriptionStatus: async () => "ACTIVE" as const },
    ...extra,
  };
}

describe("kurulum sihirbazı servisi", () => {
  it("kimlik alanları kanalın tek kabul kuralından geçer; bozuksa hata döner", () => {
    expect(readSetupCredentials("TRENDYOL", TRENDYOL_CREDS).ok).toBe(true);
    expect(readSetupCredentials("TRENDYOL", { supplierId: "abc", apiKey: "k", apiSecret: "s" }).ok).toBe(false);
    expect(readSetupCredentials("N11", { appKey: "app-key-1", appSecret: "app-secret-1" }).ok).toBe(true);
    expect(readSetupCredentials("N11", { appKey: "k" }).ok).toBe(false);
    expect(readSetupCredentials("AMAZON", { sellerId: "A1B2C3D4E5", clientId: "amzn1.application-oa2-client.xxxxxxxx", clientSecret: "secret123", refreshToken: "token-xxxxxxxxxxxxxxxxxxxx" }).ok).toBe(true);
  });

  it("scan salt-okunurdur: uzak doğrular, yerel özeti basar, hiçbir şey yazmaz", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId } = await stockedStore(repo);
    const result = await scanChannelSetup(deps(repo, market), OWNER, storeId, "TRENDYOL", TRENDYOL_CREDS);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.dryRun).toBe(true);
    expect((result.data.remote as { verified: boolean }).verified).toBe(true);
    expect((result.data.catalog as { productsTotal: number }).productsTotal).toBe(1);
    expect(await market.findCredential(storeId, "TRENDYOL")).toBeNull();
  });

  it("scan uzak 401'de verified=false döner; aktivasyon bu kimlikle bağlanmaz", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId } = await stockedStore(repo);
    const svc = deps(repo, market, { fetchImpl: failFetch() });
    const scan = await scanChannelSetup(svc, OWNER, storeId, "TRENDYOL", TRENDYOL_CREDS);
    expect(scan.ok).toBe(true);
    if (scan.ok) {
      expect((scan.data.remote as { verified: boolean }).verified).toBe(false);
    }
    const connect = async () => ({ ok: true as const, data: { status: "CONNECTED" } });
    const denied = await activateChannelSetup(
      deps(repo, market, { fetchImpl: failFetch(), connect }),
      OWNER,
      storeId,
      "TRENDYOL",
      TRENDYOL_CREDS,
      true,
    );
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.status).toBe(422);
    }
    expect(await market.findCredential(storeId, "TRENDYOL")).toBeNull();
  });

  it("activate confirm:true olmadan 422; onayla connectChannel'a devreder", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId } = await stockedStore(repo);
    const calls: unknown[][] = [];
    const connect = (async (...args: unknown[]) => {
      calls.push(args);
      return { ok: true as const, data: { status: "CONNECTED" } };
    }) as SetupServiceDeps["connect"];
    const svc = deps(repo, market, { connect });
    const noConfirm = await activateChannelSetup(svc, OWNER, storeId, "TRENDYOL", TRENDYOL_CREDS, undefined);
    expect(noConfirm.ok).toBe(false);
    const ok = await activateChannelSetup(svc, OWNER, storeId, "TRENDYOL", TRENDYOL_CREDS, true);
    expect(ok.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[2]).toBe("TRENDYOL");
    expect(calls[0]?.[4]).toBe(API_KEY);
    expect(calls[0]?.[5]).toBe(SUPPLIER);
    expect(calls[0]?.[6]).toBe(API_SECRET);
  });

  it("pause yalnız CONNECTED'dan PAUSED'a, resume PAUSED'dan CONNECTED'a geçer", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId } = await stockedStore(repo);
    const depsHttp = {
      requireSession: async () => ({ id: OWNER, email: "owner@yetkin.ai" }),
      commerce: () => repo,
      marketplace: () => market,
      env: ENV,
      license: { allowsOutgoing: async () => true, subscriptionStatus: async () => "ACTIVE" as const },
    };
    await putTrendyolCredentialRoute(
      depsHttp,
      new Request(`https://yetkin.ai/api/commerce/stores/${storeId}/credentials/trendyol`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(TRENDYOL_CREDS),
      }),
      storeId,
    );
    let status: "CONNECTED" | "PAUSED" | "DISCONNECTED" | "ERROR" | null = "CONNECTED";
    const svc = deps(repo, market, {
      channelStatus: async () => status,
      setChannelStatus: async (_storeId, _channel, next) => {
        status = next;
        return true;
      },
    });
    const early = await pauseChannelSetup(svc, OWNER, storeId, "TRENDYOL");
    expect(early.ok).toBe(true);
    expect(status).toBe("PAUSED");
    const again = await pauseChannelSetup(svc, OWNER, storeId, "TRENDYOL");
    expect(again.ok).toBe(false);
    if (!again.ok) {
      expect(again.status).toBe(409);
    }
    const resumed = await resumeChannelSetup(svc, OWNER, storeId, "TRENDYOL");
    expect(resumed.ok).toBe(true);
    expect(status).toBe("CONNECTED");
    status = "DISCONNECTED";
    const disconnected = await pauseChannelSetup(svc, OWNER, storeId, "TRENDYOL");
    expect(disconnected.ok).toBe(false);
  });

  it("PAUSED kanal itmesi PENDING bırakır; uzak çağrı yapılmaz", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId, variantId } = await stockedStore(repo);
    const depsHttp = {
      requireSession: async () => ({ id: OWNER, email: "owner@yetkin.ai" }),
      commerce: () => repo,
      marketplace: () => market,
      env: ENV,
      license: { allowsOutgoing: async () => true, subscriptionStatus: async () => "ACTIVE" as const },
    };
    const putCred = await putTrendyolCredentialRoute(
      depsHttp,
      new Request(`https://yetkin.ai/api/commerce/stores/${storeId}/credentials/trendyol`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(TRENDYOL_CREDS),
      }),
      storeId,
    );
    expect(putCred.status).toBe(200);
    const putListing = await putTrendyolListingRoute(
      depsHttp,
      new Request(`https://yetkin.ai/api/commerce/stores/${storeId}/listings/trendyol`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ variantId, remoteBarcode: "8680000000001" }),
      }),
      storeId,
    );
    expect(putListing.status).toBe(200);
    const listing = (await market.listListings(storeId, "TRENDYOL"))[0]!;
    let fetchCalled = false;
    const ports: TrendyolPorts = {
      commerce: repo,
      marketplace: market,
      env: ENV,
      fetchImpl: async () => {
        fetchCalled = true;
        return new Response("{}", { status: 200 });
      },
      license: { allowsOutgoing: async () => true, subscriptionStatus: async () => "ACTIVE" as const },
      channelPaused: async () => true,
    };
    const result = await pushTrendyolListingStock(ports, {
      listingId: listing.id,
      storeId,
      onHandAfter: 5,
      amountMinor: 2500,
    });
    expect(result.syncStatus).toBe("PENDING");
    expect(fetchCalled).toBe(false);
    const after = await market.findListingById(listing.id);
    expect(after?.lastError).toBe("Kanal duraklatıldı.");
  });
});

describe("scan sonucu gör — allowlist örnek veri", () => {
  it("Trendyol scan'i verified=true + allowlist sipariş özeti döner; sır DB'ye ve yanıta girmez", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId } = await stockedStore(repo);
    const fetchImpl = async () =>
      new Response(
        JSON.stringify({
          totalElements: 2,
          content: [
            {
              shipmentPackageId: 9001,
              supplierId: Number(SUPPLIER),
              orderNumber: 77001,
              status: "Created",
              shipmentPackageStatus: "Created",
              currencyCode: "TRY",
              apiSecret: API_SECRET,
              lines: [{ lineId: 1, barcode: "8680000000001", quantity: 1 }],
            },
            {
              shipmentPackageId: 9002,
              supplierId: Number(SUPPLIER),
              orderNumber: 77002,
              status: "Shipped",
              shipmentPackageStatus: "Shipped",
              currencyCode: "TRY",
              lines: [],
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    const result = await scanChannelSetup(
      deps(repo, market, { fetchImpl }),
      OWNER,
      storeId,
      "TRENDYOL",
      TRENDYOL_CREDS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const remote = result.data.remote as {
      verified: boolean;
      samples?: { sampleOrders?: Array<Record<string, unknown>> };
    };
    expect(remote.verified).toBe(true);
    const orders = remote.samples?.sampleOrders ?? [];
    expect(orders).toHaveLength(2);
    expect(orders[0]).toEqual({ orderNumber: "77001", status: "Created", placedAt: null });
    expect(Object.keys(orders[0]!).sort()).toEqual(["orderNumber", "placedAt", "status"]);
    expect(JSON.stringify(result.data)).not.toContain(API_SECRET);
    expect(await market.findCredential(storeId, "TRENDYOL")).toBeNull();
  });

  it("N11 scan'i allowlist ürün özeti döner; appSecret yanıta ve kasaya girmez", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId } = await stockedStore(repo);
    const fetchImpl = async () =>
      new Response(
        JSON.stringify({
          result: {
            products: [
              {
                title: "Seramik Kupa",
                stockCode: "KUPA1",
                salePrice: 25.5,
                quantity: 4,
                appSecret: "sızan-değer",
              },
              { title: "Fincan", barcode: "8680000000002", price: 10, stock: 2 },
            ],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    const result = await scanChannelSetup(
      deps(repo, market, { fetchImpl }),
      OWNER,
      storeId,
      "N11",
      { appKey: "app-key-1", appSecret: "app-secret-1" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const remote = result.data.remote as {
      verified: boolean;
      samples?: { sampleListings?: Array<Record<string, unknown>> };
    };
    expect(remote.verified).toBe(true);
    const listings = remote.samples?.sampleListings ?? [];
    expect(listings[0]).toEqual({ name: "Seramik Kupa", barcode: "KUPA1", priceMinor: 2550, stock: 4 });
    expect(JSON.stringify(result.data)).not.toContain("app-secret-1");
    expect(JSON.stringify(result.data)).not.toContain("sızan-değer");
    expect(await market.findCredential(storeId, "N11")).toBeNull();
  });

  it("scan hiçbir zaman mühür yazmaz: activate olmadan credential satırı oluşmaz", async () => {
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId } = await stockedStore(repo);
    const svc = deps(repo, market);
    await scanChannelSetup(svc, OWNER, storeId, "TRENDYOL", TRENDYOL_CREDS);
    await scanChannelSetup(svc, OWNER, storeId, "TRENDYOL", TRENDYOL_CREDS);
    expect(await market.findCredential(storeId, "TRENDYOL")).toBeNull();
  });
});

describe("kurulum endpoint hız tavanı", () => {
  it("kenar eşlemesi POST /setup'u commerceSetupScanUser kovasına bağlar", () => {
    expect(matchEdgeRateLimit("/api/commerce/stores/store-1/setup", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.commerceSetupScanUser.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/v1/commerce/stores/store-1/setup", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.commerceSetupScanUser.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/commerce/stores/store-1/setup", "GET")).toBeNull();
    expect(HTTP_RATE_LIMITS.commerceSetupScanUser.limit).toBe(10);
  });

  it("scan action'ı kullanıcı başına tavana ulaşınca 429 döner", async () => {
    resetHttpRateLimitBucketsForTests();
    const repo = createMemoryCommerceRepository();
    const market = createMemoryMarketplaceRepository();
    const { storeId } = await stockedStore(repo);
    const handlerDeps: SetupHandlerDeps = {
      requireSession: async () => ({ id: OWNER, email: "owner@yetkin.ai" }),
      commerce: () => repo,
      marketplace: () => market,
      env: ENV,
      service: { fetchImpl: okFetch(), license: { allowsOutgoing: async () => true, subscriptionStatus: async () => "ACTIVE" as const } },
    };
    const post = () =>
      postSetupRoute(
        handlerDeps,
        new Request(`https://yetkin.ai/api/commerce/stores/${storeId}/setup`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "scan", channel: "TRENDYOL", credentials: TRENDYOL_CREDS }),
        }),
        storeId,
      );
    for (let i = 0; i < HTTP_RATE_LIMITS.commerceSetupScanUser.limit; i += 1) {
      const res = await post();
      expect(res.status).toBe(200);
    }
    const denied = await post();
    expect(denied.status).toBe(429);
    resetHttpRateLimitBucketsForTests();
  });
});
