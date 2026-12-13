/**
 * BYO-POS kimlik mühürü. AAD `alan:storeId:PAYTR|IYZICO`.
 * Düz anahtar loglanmaz; GET yalnız merchantIdHint döner.
 */

import {
  CommerceCredentialSealError,
  openCommerceCredential,
  sealCommerceCredential,
  supplierHint,
  type CommerceSealChannel,
} from "@/lib/commerce/credential-seal";

export const STORE_POS_PROVIDERS = ["PAYTR", "IYZICO"] as const;
export type StorePosProvider = (typeof STORE_POS_PROVIDERS)[number];

export function isStorePosProvider(value: unknown): value is StorePosProvider {
  return typeof value === "string" && (STORE_POS_PROVIDERS as readonly string[]).includes(value);
}

export function posSealChannel(provider: StorePosProvider): CommerceSealChannel {
  return provider;
}

export type SealedPosCredential = {
  merchantIdHint: string;
  merchantIdSeal: string;
  apiKeySeal: string;
  apiSecretSeal: string;
  saltSeal: string;
};

export type OpenedPosCredential = {
  provider: StorePosProvider;
  merchantId: string;
  apiKey: string;
  apiSecret: string;
  salt: string;
};

function readSecret(value: unknown, min = 1, max = 256): string | null {
  if (typeof value !== "string" || value.length < min || value.length > max || value.trim() !== value) {
    return null;
  }
  if (/[\u0000-\u001f\u007f]/.test(value)) {
    return null;
  }
  return value;
}

/**
 * PUT gövdesinden mühürlü satır üretir. Düz değerler dönmez.
 */
export function sealStorePosCredential(
  storeId: string,
  provider: StorePosProvider,
  raw: unknown,
  env: NodeJS.ProcessEnv = process.env,
): { ok: true; value: SealedPosCredential } | { ok: false; error: string } {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "POS gövdesi geçersiz." };
  }
  const body = raw as Record<string, unknown>;
  const merchantId = readSecret(body.merchantId, 2, 64);
  const apiKey = readSecret(body.apiKey, 8, 256);
  /** PayTR'de merchant_key = apiKey; apiSecret yoksa aynı değer mühürlenir. iyzico secretKey zorunlu. */
  const apiSecretRaw =
    body.apiSecret == null || body.apiSecret === ""
      ? provider === "PAYTR"
        ? apiKey
        : null
      : readSecret(body.apiSecret, 8, 256);
  const apiSecret = apiSecretRaw;
  const saltRaw = body.salt;
  const salt =
    saltRaw == null || saltRaw === ""
      ? ""
      : readSecret(saltRaw, 4, 256);
  if (!merchantId || !apiKey || !apiSecret) {
    return { ok: false, error: "POS alanları geçersiz." };
  }
  if (provider === "PAYTR" && !salt) {
    return { ok: false, error: "PayTR için merchant salt zorunlu." };
  }
  if (salt === null) {
    return { ok: false, error: "POS salt alanı geçersiz." };
  }
  const channel = posSealChannel(provider);
  try {
    return {
      ok: true,
      value: {
        merchantIdHint: supplierHint(merchantId),
        merchantIdSeal: sealCommerceCredential(merchantId, "merchantId", storeId, env, channel),
        apiKeySeal: sealCommerceCredential(apiKey, "apiKey", storeId, env, channel),
        apiSecretSeal: sealCommerceCredential(apiSecret, "apiSecret", storeId, env, channel),
        saltSeal: salt
          ? sealCommerceCredential(salt, "salt", storeId, env, channel)
          : "",
      },
    };
  } catch (error) {
    if (error instanceof CommerceCredentialSealError) {
      return { ok: false, error: "Kimlik kasası kapalı." };
    }
    throw error;
  }
}

export function openStorePosCredential(
  storeId: string,
  provider: StorePosProvider,
  row: {
    merchantIdSeal: string;
    apiKeySeal: string;
    apiSecretSeal: string;
    saltSeal: string;
  },
  env: NodeJS.ProcessEnv = process.env,
): OpenedPosCredential {
  const channel = posSealChannel(provider);
  const merchantId = openCommerceCredential(row.merchantIdSeal, "merchantId", storeId, env, channel);
  const apiKey = openCommerceCredential(row.apiKeySeal, "apiKey", storeId, env, channel);
  const apiSecret = openCommerceCredential(row.apiSecretSeal, "apiSecret", storeId, env, channel);
  const salt = row.saltSeal
    ? openCommerceCredential(row.saltSeal, "salt", storeId, env, channel)
    : "";
  return { provider, merchantId, apiKey, apiSecret, salt };
}

/** Maskeli görünüm — düz anahtar yok. */
export function maskedPosCredential(row: {
  provider: StorePosProvider;
  merchantIdHint: string;
  status: string;
  lastError: string;
  updatedAt: Date;
}) {
  return {
    provider: row.provider,
    merchantIdHint: row.merchantIdHint,
    status: row.status,
    lastError: row.lastError,
    updatedAt: row.updatedAt.toISOString(),
  };
}
