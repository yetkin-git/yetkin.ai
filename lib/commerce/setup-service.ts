import "server-only";

import {
  readAmazonCredentialFields,
  readChannelCredentialFields,
  readN11CredentialFields,
} from "@/lib/commerce/channel-credentials";
import type { MarketplaceRepository } from "@/lib/commerce/marketplace-repository";
import { connectChannel, type ChannelConnectExtras } from "@/lib/commerce/os-service";
import type { CommerceRepository } from "@/lib/commerce/repository";
import { commerceFail, type CommerceResult } from "@/lib/commerce/types";
import { verifyAmazonConnection } from "@/lib/commerce/amazon-client";
import { verifyHepsiburadaConnection } from "@/lib/commerce/hepsiburada-client";
import { verifyN11Connection } from "@/lib/commerce/n11-client";
import { verifyTrendyolConnection } from "@/lib/commerce/trendyol-client";
import type { CommerceChannelName, ConnectionVerifyResult } from "@/lib/commerce/marketplace-types";
import { COMMERCE_CHANNELS } from "@/lib/commerce/marketplace-types";
import type { CommerceOutgoingLicense } from "@/lib/commerce/sync-license";

const MISSING = "Kayıt bulunamadı.";

export const SETUP_CHANNELS = COMMERCE_CHANNELS;

export type SetupChannelStatus = "DISCONNECTED" | "CONNECTED" | "PAUSED" | "ERROR";

/** Kurulum servisinin dışarıya açtığı tüm yan etkiler. Testler belleği taklit eder. */
export type SetupServiceDeps = {
  commerce: CommerceRepository;
  marketplace: MarketplaceRepository;
  env: NodeJS.ProcessEnv;
  license?: CommerceOutgoingLicense;
  /** `sales_channels.status` okuması. Yoksa kanal durumu bildirilmez. */
  channelStatus?: (storeId: string, channel: CommerceChannelName) => Promise<SetupChannelStatus | null>;
  /** Yalnız PAUSED ⇄ CONNECTED yazar. Kimlik mührüne dokunmaz. */
  setChannelStatus?: (
    storeId: string,
    channel: CommerceChannelName,
    status: "PAUSED" | "CONNECTED",
  ) => Promise<boolean>;
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  now?: () => Date;
  /** Testler bağlama yolunu taklit eder; üretimde `connectChannel` çalışır. */
  connect?: typeof connectChannel;
};

export type SetupCredentials = {
  /** Üçlü kanalların anahtarı; N11 appKey; Amazon clientId. */
  apiKey: string;
  supplierId: string | null;
  apiSecret: string | null;
  refreshToken: string | null;
  marketplaceId: string | null;
  /** N11 mağaza kimliği (opsiyonel). connectChannel'a supplierId olarak gider. */
  n11StoreId: string | null;
};

function recordOf(raw: unknown): Record<string, unknown> | null {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  return raw as Record<string, unknown>;
}

/**
 * Kanalın tek kabul kuralı `channel-credentials.ts`'te yaşar. Burada yalnız
 * normalize edilmiş düz metin üretilir; hiçbir şey mühürlenmez ya da yazılmaz.
 */
export function readSetupCredentials(
  channel: CommerceChannelName,
  raw: unknown,
): { ok: true; credentials: SetupCredentials } | { ok: false; error: string } {
  const body = recordOf(raw) ?? {};
  if (channel === "N11") {
    const read = readN11CredentialFields({
      storeId: body.storeId,
      appKey: body.appKey,
      appSecret: body.appSecret,
    });
    if (!read.ok) {
      return read;
    }
    return {
      ok: true,
      credentials: {
        apiKey: read.fields.appKey,
        supplierId: read.fields.storeId,
        apiSecret: read.fields.appSecret,
        refreshToken: null,
        marketplaceId: null,
        n11StoreId: read.fields.storeId,
      },
    };
  }
  if (channel === "AMAZON") {
    const read = readAmazonCredentialFields({
      sellerId: body.sellerId,
      clientId: body.clientId,
      clientSecret: body.clientSecret,
      refreshToken: body.refreshToken,
      marketplaceId: body.marketplaceId,
    });
    if (!read.ok) {
      return read;
    }
    return {
      ok: true,
      credentials: {
        apiKey: read.fields.clientId,
        supplierId: read.fields.sellerId,
        apiSecret: read.fields.clientSecret,
        refreshToken: read.fields.refreshToken,
        marketplaceId: read.fields.marketplaceId,
        n11StoreId: null,
      },
    };
  }
  const read = readChannelCredentialFields(channel, {
    supplierId: body.supplierId,
    apiKey: body.apiKey,
    apiSecret: body.apiSecret,
  });
  if (!read.ok) {
    return read;
  }
  return {
    ok: true,
    credentials: {
      apiKey: read.fields.apiKey,
      supplierId: read.fields.supplierId,
      apiSecret: read.fields.apiSecret,
      refreshToken: null,
      marketplaceId: null,
      n11StoreId: null,
    },
  };
}

/**
 * Uzak doğrulama. Yalnız GET; hiçbir pazaryeri yazması yapılmaz.
 * `preview` açıkken doğrulama yanıtı allowlist örnek veri de taşıyabilir;
 * bu alanlar hiçbir zaman sır/token içermez.
 */
export async function verifySetupCredentials(
  channel: CommerceChannelName,
  credentials: SetupCredentials,
  deps: Pick<SetupServiceDeps, "fetchImpl" | "now">,
  options?: { preview?: boolean },
): Promise<ConnectionVerifyResult> {
  const fetchImpl = deps.fetchImpl;
  const preview = options?.preview === true;
  if (channel === "N11") {
    if (!credentials.apiSecret) {
      return { ok: false, error: "N11 kimliği eksik." };
    }
    return verifyN11Connection({ appKey: credentials.apiKey, appSecret: credentials.apiSecret, fetchImpl, preview });
  }
  if (channel === "AMAZON") {
    if (!credentials.supplierId || !credentials.apiSecret || !credentials.refreshToken) {
      return { ok: false, error: "Amazon kimliği eksik." };
    }
    return verifyAmazonConnection({
      sellerId: credentials.supplierId,
      clientId: credentials.apiKey,
      clientSecret: credentials.apiSecret,
      refreshToken: credentials.refreshToken,
      marketplaceId: credentials.marketplaceId ?? undefined,
      fetchImpl,
      preview,
    });
  }
  if (!credentials.supplierId || !credentials.apiSecret) {
    return { ok: false, error: "Kimlik alanları eksik." };
  }
  if (channel === "HEPSIBURADA") {
    return verifyHepsiburadaConnection({
      merchantId: credentials.supplierId,
      apiKey: credentials.apiKey,
      apiSecret: credentials.apiSecret,
      fetchImpl,
      now: deps.now?.(),
      preview,
    });
  }
  return verifyTrendyolConnection({
    supplierId: credentials.supplierId,
    apiKey: credentials.apiKey,
    apiSecret: credentials.apiSecret,
    fetchImpl,
    now: deps.now?.(),
    preview,
  });
}

function catalogSummary(products: Awaited<ReturnType<CommerceRepository["listProducts"]>>) {
  let productsTotal = 0;
  let variantsTotal = 0;
  // Kritik stok: aktif varyantta güvenlik payı düşüldükten sonra satılabilir adet kalmıyor.
  let criticalStock = 0;
  let missingBarcode = 0;
  let missingPrice = 0;
  for (const row of products) {
    if (row.product.status !== "ACTIVE") {
      continue;
    }
    productsTotal += 1;
    for (const variant of row.variants) {
      if (variant.status !== "ACTIVE") {
        continue;
      }
      variantsTotal += 1;
      if (variant.onHandQty - variant.safetyBuffer <= 0) {
        criticalStock += 1;
      }
      if (!variant.barcode || variant.barcode.trim() === "") {
        missingBarcode += 1;
      }
      if (variant.amountMinor == null || variant.amountMinor <= 0) {
        missingPrice += 1;
      }
    }
  }
  return { productsTotal, variantsTotal, criticalStock, missingBarcode, missingPrice };
}

async function ownedStore(deps: SetupServiceDeps, userId: string, storeId: string) {
  return deps.commerce.findStoreForOwner(userId, storeId);
}

/** GET — sihirbazın mevcut durumu okuması. Hiçbir sır çözülmez, yazma yok. */
export async function getSetupStatus(
  deps: SetupServiceDeps,
  userId: string,
  storeId: string,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await ownedStore(deps, userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const channels: Record<string, unknown>[] = [];
  for (const channel of SETUP_CHANNELS) {
    const [credential, listings, status] = await Promise.all([
      deps.marketplace.findCredential(storeId, channel),
      deps.marketplace.listListings(storeId, channel),
      deps.channelStatus ? deps.channelStatus(storeId, channel) : Promise.resolve(null),
    ]);
    channels.push({
      channel,
      credentialConnected: credential != null,
      credentialHint: credential?.supplierHint ?? "",
      channelStatus: status ?? "DISCONNECTED",
      listings: {
        total: listings.length,
        pending: listings.filter((row) => row.syncStatus === "PENDING").length,
        synced: listings.filter((row) => row.syncStatus === "SYNCED").length,
        failed: listings.filter((row) => row.syncStatus === "FAILED").length,
      },
    });
  }
  return { ok: true, data: { storeId, channels } };
}

/**
 * POST action=scan — kuru çalışma. Kimlik doğrulanır ve uzak uç nokta tek
 * salt-okunur GET ile yoklanır. Pazaryerine hiçbir yazma yapılmaz; veritabanına
 * da hiçbir şey yazılmaz.
 */
export async function scanChannelSetup(
  deps: SetupServiceDeps,
  userId: string,
  storeId: string,
  channelRaw: unknown,
  credentialsRaw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  if (typeof channelRaw !== "string" || !(SETUP_CHANNELS as readonly string[]).includes(channelRaw)) {
    return commerceFail(422, "Pazaryeri geçersiz.");
  }
  const channel = channelRaw as CommerceChannelName;
  const store = await ownedStore(deps, userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const read = readSetupCredentials(channel, credentialsRaw);
  if (!read.ok) {
    return commerceFail(422, read.error);
  }
  const remote = await verifySetupCredentials(channel, read.credentials, deps, { preview: true });
  const products = await deps.commerce.listProducts(storeId);
  const listings = await deps.marketplace.listListings(storeId, channel);
  const credential = await deps.marketplace.findCredential(storeId, channel);
  const channelStatus = deps.channelStatus ? await deps.channelStatus(storeId, channel) : null;
  const licensed = deps.license ? await deps.license.allowsOutgoing(storeId, deps.now?.() ?? new Date()) : null;
  return {
    ok: true,
    data: {
      channel,
      dryRun: true,
      remote: remote.ok
        ? { verified: true, ...(remote.samples ? { samples: remote.samples } : {}) }
        : { verified: false, error: remote.error },
      catalog: catalogSummary(products),
      listings: {
        mapped: listings.length,
        pending: listings.filter((row) => row.syncStatus === "PENDING").length,
        synced: listings.filter((row) => row.syncStatus === "SYNCED").length,
        failed: listings.filter((row) => row.syncStatus === "FAILED").length,
      },
      existing: {
        credentialConnected: credential != null,
        channelStatus: channelStatus ?? "DISCONNECTED",
      },
      licensed,
    },
  };
}

/**
 * POST action=activate — kullanıcının açık onayıyla (`confirm: true`) kanal
 * bağlantısını kurar. `connectChannel` lisans kapısını, mühürlemeyi ve kasa
 * yazımını tek yerde yapar; sihirbaz ayrı bir yazma yolu açmaz.
 */
export async function activateChannelSetup(
  deps: SetupServiceDeps,
  userId: string,
  storeId: string,
  channelRaw: unknown,
  credentialsRaw: unknown,
  confirmRaw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  if (confirmRaw !== true) {
    return commerceFail(422, "Senkronizasyonu başlatmak için açık onay gerekli.");
  }
  if (typeof channelRaw !== "string" || !(SETUP_CHANNELS as readonly string[]).includes(channelRaw)) {
    return commerceFail(422, "Pazaryeri geçersiz.");
  }
  const channel = channelRaw as CommerceChannelName;
  const store = await ownedStore(deps, userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const read = readSetupCredentials(channel, credentialsRaw);
  if (!read.ok) {
    return commerceFail(422, read.error);
  }
  const remote = await verifySetupCredentials(channel, read.credentials, deps);
  if (!remote.ok) {
    return commerceFail(422, remote.error);
  }
  const credentials = read.credentials;
  const connect = deps.connect ?? connectChannel;
  const extras: ChannelConnectExtras = {
    storeId,
    fetchImpl: deps.fetchImpl,
    refreshToken: credentials.refreshToken,
    marketplaceId: credentials.marketplaceId,
  };
  // connectChannel sözleşmesi: apiKey + supplierId + apiSecret ayrı alanlar;
  // N11'de supplierId mağaza kimliği (boşsa "-" yerine null gider, servis "-" yazar).
  const supplierId =
    channel === "N11" ? credentials.n11StoreId : credentials.supplierId;
  const result = await connect(
    deps.commerce,
    userId,
    channel,
    true,
    credentials.apiKey,
    supplierId ?? undefined,
    credentials.apiSecret ?? undefined,
    extras,
  );
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    data: {
      channel,
      status: "CONNECTED",
      message: "Kanal bağlandı. Eşleşen ilanlar stok ve fiyat itmesini bekler; itme yalnız PENDING ilanlarda çalışır.",
    },
  };
}

async function setPauseState(
  deps: SetupServiceDeps,
  userId: string,
  storeId: string,
  channelRaw: unknown,
  target: "PAUSED" | "CONNECTED",
): Promise<CommerceResult<Record<string, unknown>>> {
  if (typeof channelRaw !== "string" || !(SETUP_CHANNELS as readonly string[]).includes(channelRaw)) {
    return commerceFail(422, "Pazaryeri geçersiz.");
  }
  const channel = channelRaw as CommerceChannelName;
  const store = await ownedStore(deps, userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  if (!deps.setChannelStatus) {
    return commerceFail(422, "Kanal durumu kasası kapalı.");
  }
  const current = deps.channelStatus ? await deps.channelStatus(storeId, channel) : null;
  const expected = target === "PAUSED" ? "CONNECTED" : "PAUSED";
  if (current !== expected) {
    return commerceFail(409, target === "PAUSED" ? "Kanal duraklatılmış ya da henüz bağlanmamış." : "Kanal duraklatılmış durumda olmalı.");
  }
  if (target === "CONNECTED" && !(await deps.marketplace.findCredential(storeId, channel))) {
    return commerceFail(422, "Kasa kimliği yok; kurulumu yeniden tamamlayın.");
  }
  const updated = await deps.setChannelStatus(storeId, channel, target);
  if (!updated) {
    return commerceFail(404, MISSING);
  }
  return {
    ok: true,
    data: {
      channel,
      status: target,
      message:
        target === "PAUSED"
          ? "Senkronizasyon duraklatıldı. Kimlikler saklı; hiçbir stok/fiyat itmesi yapılmaz."
          : "Senkronizasyon yeniden başlatıldı.",
    },
  };
}

export function pauseChannelSetup(
  deps: SetupServiceDeps,
  userId: string,
  storeId: string,
  channelRaw: unknown,
) {
  return setPauseState(deps, userId, storeId, channelRaw, "PAUSED");
}

export function resumeChannelSetup(
  deps: SetupServiceDeps,
  userId: string,
  storeId: string,
  channelRaw: unknown,
) {
  return setPauseState(deps, userId, storeId, channelRaw, "CONNECTED");
}
