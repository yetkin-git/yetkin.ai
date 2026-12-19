import { describe, expect, it } from "vitest";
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
    license: { allowsOutgoing: async () => true },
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
      license: { allowsOutgoing: async () => true },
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
      license: { allowsOutgoing: async () => true },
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
      license: { allowsOutgoing: async () => true },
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
