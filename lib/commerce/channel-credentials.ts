/**
 * Pazaryeri kimliğinin **tek** kabul kuralı.
 *
 * Aynı anahtar iki farklı yerde, iki farklı formatta istenirse satıcı yanlış
 * davranış görür (kokpit `Bearer <uzun-metin>`, klasik masa `satıcı:anahtar:sır`).
 * Trendyol ve Hepsiburada üç parçadır: `supplierId`, `apiKey`, `apiSecret`.
 * N11 `appKey` + `appSecret`, Amazon satıcı + LWA çifti + yenileme jetonudur.
 * Saf; DB ve `server-only` yok.
 */

import { COMMERCE_CHANNELS, type CommerceChannelName } from "@/lib/commerce/marketplace-types";
import type { OsChannelKind } from "@/lib/commerce/os-rules";

/** Amazon Türkiye pazaryeri. SP-API EU satıcı yüzeyi bu kimliği kullanır. */
export const AMAZON_TR_MARKETPLACE_ID = "A33AVAJ2PDY3EV";

/** Kimliği pazaryeri kasasına yazılan kanallar. Vitrin girmez. */
export const MARKETPLACE_VAULT_CHANNELS = COMMERCE_CHANNELS;

export function isMarketplaceChannel(kind: OsChannelKind): kind is CommerceChannelName {
  return (MARKETPLACE_VAULT_CHANNELS as readonly string[]).includes(kind);
}

/** Kokpit ve klasik masanın paylaştığı kimlik alanları. */
export type ChannelCredentialFields = {
  supplierId: string;
  apiKey: string;
  apiSecret: string;
};

function readText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Tedarikçi numarası biçimi. Kanal kendi kuralını söyler. */
export function supplierIdShape(channel: CommerceChannelName, supplierId: string): boolean {
  if (channel === "HEPSIBURADA") {
    return /^[A-Za-z0-9]{4,40}$/.test(supplierId) && /\d{4}$/.test(supplierId);
  }
  if (channel === "AMAZON") {
    return /^[A-Z0-9]{10,16}$/.test(supplierId);
  }
  if (channel === "N11") {
    return /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/.test(supplierId);
  }
  return /^\d{4,20}$/.test(supplierId);
}

function tokenShape(value: string, min: number, max: number): boolean {
  if (value.length < min || value.length > max) {
    return false;
  }
  return !/[\u0000-\u001f\u007f]/.test(value);
}

function secretShape(value: string): boolean {
  return tokenShape(value, 4, 256);
}

function amazonClientIdShape(value: string): boolean {
  return /^amzn1\.application-oa2-client\.[A-Za-z0-9._-]{8,120}$/.test(value);
}

export type CredentialFieldName =
  | "supplierId"
  | "apiKey"
  | "apiSecret"
  | "appKey"
  | "appSecret"
  | "storeId"
  | "sellerId"
  | "clientId"
  | "clientSecret"
  | "refreshToken"
  | "marketplaceId";

export type CredentialFieldError = { field: CredentialFieldName; error: string };

type CredentialFieldRaw = {
  supplierId?: unknown;
  apiKey?: unknown;
  apiSecret?: unknown;
  storeId?: unknown;
  appKey?: unknown;
  appSecret?: unknown;
  sellerId?: unknown;
  clientId?: unknown;
  clientSecret?: unknown;
  refreshToken?: unknown;
  marketplaceId?: unknown;
};

/**
 * Üç okuyucunun kabul kuralının alan bazlı karşılığı. Sihirbaz her hatayı
 * ilgili input'un altına basar; okuyucular ilk hatayı olduğu gibi döndürür.
 */
export function credentialFieldErrors(
  channel: CommerceChannelName,
  raw: CredentialFieldRaw,
): CredentialFieldError[] {
  const errors: CredentialFieldError[] = [];
  const fail = (field: CredentialFieldName, error: string) => errors.push({ field, error });

  if (channel === "N11") {
    const appKey = readText(raw.appKey);
    const appSecret = readText(raw.appSecret);
    const storeText = readText(raw.storeId);
    if (!appKey || !secretShape(appKey)) {
      fail("appKey", "N11 API Key 4–256 karakter olmalıdır.");
    }
    if (!appSecret || !secretShape(appSecret)) {
      fail("appSecret", "N11 API Secret 4–256 karakter olmalıdır.");
    }
    if (storeText && !supplierIdShape("N11", storeText)) {
      fail("storeId", "N11 mağaza kimliği 1–40 karakter olmalıdır.");
    }
    return errors;
  }
  if (channel === "AMAZON") {
    const sellerId = readText(raw.sellerId);
    const clientId = readText(raw.clientId);
    const clientSecret = readText(raw.clientSecret);
    const refreshToken = readText(raw.refreshToken);
    const marketplaceText = readText(raw.marketplaceId);
    if (!sellerId || !supplierIdShape("AMAZON", sellerId)) {
      fail("sellerId", "Amazon satıcı ID'si 10–16 haneli büyük harf ve rakam olmalıdır.");
    }
    if (!clientId || !amazonClientIdShape(clientId)) {
      fail("clientId", "Amazon Client ID geçersiz.");
    }
    if (!clientSecret || !tokenShape(clientSecret, 8, 512)) {
      fail("clientSecret", "Amazon Client Secret 8–512 karakter olmalıdır.");
    }
    if (!refreshToken || !tokenShape(refreshToken, 20, 2048)) {
      fail("refreshToken", "Amazon Refresh Token 20–2048 karakter olmalıdır.");
    }
    if (marketplaceText && marketplaceText !== AMAZON_TR_MARKETPLACE_ID) {
      fail("marketplaceId", "Amazon pazaryeri Türkiye olmalıdır.");
    }
    return errors;
  }
  const supplierId = readText(raw.supplierId);
  const apiKey = readText(raw.apiKey);
  const apiSecret = readText(raw.apiSecret);
  if (!supplierId) {
    fail("supplierId", "Satıcı ID gerekli.");
  } else if (!supplierIdShape(channel, supplierId)) {
    fail(
      "supplierId",
      channel === "HEPSIBURADA"
        ? "Hepsiburada satıcı ID'si harf/rakam ve 4 hane ile bitmelidir."
        : "Trendyol satıcı ID'si 4–20 haneli sayı olmalıdır.",
    );
  }
  if (!apiKey || !secretShape(apiKey)) {
    fail("apiKey", "API Key 4–256 karakter olmalıdır.");
  }
  if (!apiSecret || !secretShape(apiSecret)) {
    fail("apiSecret", "API Secret 4–256 karakter olmalıdır.");
  }
  return errors;
}

export type N11CredentialFields = {
  storeId: string | null;
  appKey: string;
  appSecret: string;
};

export type AmazonCredentialFields = {
  sellerId: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  marketplaceId: string;
};

/** N11: API Key ve API Secret zorunlu. Mağaza kimliği boş kalabilir. */
export function readN11CredentialFields(raw: {
  storeId?: unknown;
  appKey?: unknown;
  appSecret?: unknown;
}): { ok: true; fields: N11CredentialFields } | { ok: false; error: string } {
  const errors = credentialFieldErrors("N11", raw);
  if (errors.length > 0) {
    return { ok: false, error: errors[0]!.error };
  }
  return {
    ok: true,
    fields: {
      storeId: readText(raw.storeId),
      appKey: readText(raw.appKey) ?? "",
      appSecret: readText(raw.appSecret) ?? "",
    },
  };
}

/** Amazon TR: satıcı, LWA çifti ve yenileme jetonu. Pazar yeri Türkiye dışında kabul edilmez. */
export function readAmazonCredentialFields(raw: {
  sellerId?: unknown;
  clientId?: unknown;
  clientSecret?: unknown;
  refreshToken?: unknown;
  marketplaceId?: unknown;
}): { ok: true; fields: AmazonCredentialFields } | { ok: false; error: string } {
  const errors = credentialFieldErrors("AMAZON", raw);
  if (errors.length > 0) {
    return { ok: false, error: errors[0]!.error };
  }
  return {
    ok: true,
    fields: {
      sellerId: readText(raw.sellerId) ?? "",
      clientId: readText(raw.clientId) ?? "",
      clientSecret: readText(raw.clientSecret) ?? "",
      refreshToken: readText(raw.refreshToken) ?? "",
      marketplaceId: AMAZON_TR_MARKETPLACE_ID,
    },
  };
}

/**
 * Üç parçalı kimliği okur. Tek bir alan eksik/bozuksa **hiçbiri** yazılmaz.
 * Hata metni alan adını söyler. N11 ve Amazon kendi okuyucularına gider.
 */
export function readChannelCredentialFields(
  channel: CommerceChannelName,
  raw: { supplierId?: unknown; apiKey?: unknown; apiSecret?: unknown },
): { ok: true; fields: ChannelCredentialFields } | { ok: false; error: string } {
  if (channel === "N11") {
    return { ok: false, error: "N11 kimliği API Key ve API Secret ister." };
  }
  if (channel === "AMAZON") {
    return { ok: false, error: "Amazon kimliği Satıcı ID, Client ID, Client Secret ve Refresh Token ister." };
  }
  const errors = credentialFieldErrors(channel, raw);
  if (errors.length > 0) {
    return { ok: false, error: errors[0]!.error };
  }
  return {
    ok: true,
    fields: {
      supplierId: readText(raw.supplierId) ?? "",
      apiKey: readText(raw.apiKey) ?? "",
      apiSecret: readText(raw.apiSecret) ?? "",
    },
  };
}

/**
 * Eski tek alan (`satıcı:anahtar:sır`) kabulü.
 * Ayrıştırma başarısız olursa **null** döner: düz `Bearer <uzun-metin>` ile
 * kanala gitmek 401 üretir, o yüzden tek parça anahtar hiç kabul edilmez.
 */
export function parseTripleCredential(raw: string): ChannelCredentialFields | null {
  const parts = raw.split(":");
  if (parts.length !== 3) {
    return null;
  }
  const [supplierId, apiKey, apiSecret] = parts.map((part) => part.trim());
  if (!supplierId || !apiKey || !apiSecret) {
    return null;
  }
  return { supplierId, apiKey, apiSecret };
}

/** Yayın adaptörünün beklediği `satıcı:anahtar:sır` düz metni. */
export function formatTripleCredential(fields: ChannelCredentialFields): string {
  return `${fields.supplierId}:${fields.apiKey}:${fields.apiSecret}`;
}

/**
 * Webhook imzasının sırrı API anahtarıdır.
 * Yayın mührü üçlü açılırsa orta parça alınır; tek parça anahtar olduğu gibi kalır.
 */
function broadcastApiKey(opened: string): string | null {
  if (!opened.startsWith("{")) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(opened);
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const row = value as Record<string, unknown>;
    if (row.channel === "N11" && typeof row.appKey === "string" && row.appKey.length > 0) {
      return row.appKey;
    }
    if (row.channel === "AMAZON" && typeof row.clientId === "string" && row.clientId.length > 0) {
      return row.clientId;
    }
  } catch {
    return null;
  }
  return null;
}

export function webhookSecretFromBroadcastKey(opened: string): string {
  return parseTripleCredential(opened)?.apiKey ?? broadcastApiKey(opened) ?? opened;
}
