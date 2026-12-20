import "server-only";

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sanitizeGeminiApiKey } from "@/lib/kernel/ai/providers/gemini";
import type { SocialKeyReport } from "@/lib/kernel/admin/social-desk";

/**
 * Sosyal anahtar adları. Kök `.env.local` ve `yetkin_muze/.env.local`.
 * Değer istemciye ve günlüğe yazılmaz. Müze dosyası yalnız boş process.env boşluğunu doldurur.
 * `.env.example` sosyal bloğu ile birebir tutulur (ölü anahtar yok).
 */
export const SOCIAL_ENV_KEYS = [
  "LINKEDIN_CLIENT_ID",
  "LINKEDIN_ORGANIZATION_ID",
  "LINKEDIN_ACCESS_TOKEN",
  "LINKEDIN_API_VERSION",
  "LINKEDIN_TOKEN_EXPIRES_AT",
  "X_API_KEY",
  "X_API_SECRET",
  "X_ACCESS_TOKEN",
  "X_ACCESS_TOKEN_SECRET",
  "X_ACCESS_TOKEN_LAST_ROTATED_AT",
  "X_BEARER_TOKEN",
  "META_ADS_ACCESS_TOKEN",
  "META_APP_SECRET",
  "META_WEBHOOK_VERIFY_TOKEN",
  "META_PAGE_ID",
  "META_PAGE_ACCESS_TOKEN",
  "META_PAGE_ACCESS_TOKEN_EXPIRES_AT",
  "META_INSTAGRAM_USER_ID",
  "SOCIAL_ORIGIN",
] as const;

export type SocialEnvKey = (typeof SOCIAL_ENV_KEYS)[number];

/**
 * LinkedIn REST sürüm başlığı (YYYYMM) tavanı. Env boşsa bu değer kullanılır.
 * Yalnız LinkedIn'in **yayımladığı** ay yazılır. 2026-11-29 canlı ölçümü
 * (`GET /rest/organizationAcls?q=roleAssignee`): yayımlanmış en yeni ay `202611`;
 * `202612` henüz yayımlanmadı ve `426 NONEXISTENT_VERSION` döndürür.
 * LinkedIn yeni ay yayımlayınca bu sabit güncellenir; env daha yenisini istese bile
 * başlık bu tavana iner.
 */
export const DEFAULT_LINKEDIN_API_VERSION = "202611";

/**
 * Destek penceresinin alt ucu (YYYYMM). Aynı canlı ölçümde `202512` ve öncesi
 * `426 NONEXISTENT_VERSION` döndürdü. Env eski bir aya sabitlenmişse başlık bu
 * tabana **yukarı** çekilir: süresi dolmuş ay zaten her denemede 426 üretir,
 * dolayısıyla yükseltmek kayıp değil kazançtır.
 */
export const MIN_LINKEDIN_API_VERSION = "202601";

export type SocialCredentials = {
  linkedinAccessToken: string | null;
  linkedinOrganizationId: string | null;
  linkedinApiVersion: string;
  xApiKey: string | null;
  xApiSecret: string | null;
  xAccessToken: string | null;
  xAccessTokenSecret: string | null;
  metaAdsAccessToken: string | null;
  metaAppSecret: string | null;
  metaPageId: string | null;
  metaPageAccessToken: string | null;
  metaInstagramUserId: string | null;
  /** ISO 8601. Geçersiz/eksikse null. */
  linkedinTokenExpiresAt?: string | null;
  metaPageAccessTokenExpiresAt?: string | null;
  xAccessTokenLastRotatedAt?: string | null;
};

const TOKEN_MIN = 8;
const ID_MIN = 4;

let cachedFile: Record<string, string> | null = null;

export function parseSocialEnvText(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const eq = line.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = line.slice(0, eq).trim();
    if (!(SOCIAL_ENV_KEYS as readonly string[]).includes(key)) {
      continue;
    }
    const value = unwrapEnvValue(line.slice(eq + 1).trim());
    if (value) {
      out[key] = value;
    }
  }
  return out;
}

export function mergeSocialEnv(
  processEnv: Record<string, string | undefined>,
  fileEnv: Record<string, string | undefined>,
): Record<SocialEnvKey, string | undefined> {
  const out = {} as Record<SocialEnvKey, string | undefined>;
  for (const key of SOCIAL_ENV_KEYS) {
    out[key] = unwrapEnvValue(processEnv[key]) ?? unwrapEnvValue(fileEnv[key]) ?? undefined;
  }
  return out;
}

export function loadMergedSocialEnv(): Record<SocialEnvKey, string | undefined> {
  return mergeSocialEnv(process.env, readMuzeSocialFile());
}

/**
 * Anahtar varlığı raporu. `env` birleşik torba olmalı (GEMINI_API_KEY dahil edilebilir).
 * Değer istemciye yazılmaz — yalnız eksik adlar.
 */
export function socialKeyReport(env: Record<string, string | undefined>): SocialKeyReport {
  return {
    linkedinMissing: missing(env, [
      ["LINKEDIN_ACCESS_TOKEN", TOKEN_MIN],
      ["LINKEDIN_ORGANIZATION_ID", ID_MIN],
    ]),
    xMissing: missing(env, [
      ["X_API_KEY", TOKEN_MIN],
      ["X_API_SECRET", TOKEN_MIN],
      ["X_ACCESS_TOKEN", TOKEN_MIN],
      ["X_ACCESS_TOKEN_SECRET", TOKEN_MIN],
    ]),
    facebookMissing: missing(env, [
      ["META_PAGE_ID", ID_MIN],
      ["META_PAGE_ACCESS_TOKEN", TOKEN_MIN],
    ]),
    instagramMissing: missing(env, [
      ["META_INSTAGRAM_USER_ID", ID_MIN],
      ["META_PAGE_ACCESS_TOKEN", TOKEN_MIN],
    ]),
    linkedinClientPresent: secretOf(env.LINKEDIN_CLIENT_ID, TOKEN_MIN) != null,
    xBearerPresent: secretOf(env.X_BEARER_TOKEN, TOKEN_MIN) != null,
    metaAdsPresent: secretOf(env.META_ADS_ACCESS_TOKEN, TOKEN_MIN) != null,
    metaAppSecretPresent: secretOf(env.META_APP_SECRET, TOKEN_MIN) != null,
    geminiPresent: sanitizeGeminiApiKey(env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY) != null,
  };
}

export function readSocialCredentials(env: Record<string, string | undefined>): SocialCredentials {
  return {
    linkedinAccessToken: secretOf(env.LINKEDIN_ACCESS_TOKEN, TOKEN_MIN),
    linkedinOrganizationId: secretOf(env.LINKEDIN_ORGANIZATION_ID, ID_MIN),
    linkedinApiVersion: readLinkedInApiVersion(env.LINKEDIN_API_VERSION),
    xApiKey: secretOf(env.X_API_KEY, TOKEN_MIN),
    xApiSecret: secretOf(env.X_API_SECRET, TOKEN_MIN),
    xAccessToken: secretOf(env.X_ACCESS_TOKEN, TOKEN_MIN),
    xAccessTokenSecret: secretOf(env.X_ACCESS_TOKEN_SECRET, TOKEN_MIN),
    metaAdsAccessToken: secretOf(env.META_ADS_ACCESS_TOKEN, TOKEN_MIN),
    metaAppSecret: secretOf(env.META_APP_SECRET, TOKEN_MIN),
    metaPageId: secretOf(env.META_PAGE_ID, ID_MIN),
    metaPageAccessToken: secretOf(env.META_PAGE_ACCESS_TOKEN, TOKEN_MIN),
    metaInstagramUserId: secretOf(env.META_INSTAGRAM_USER_ID, ID_MIN),
    linkedinTokenExpiresAt: isoOrNull(env.LINKEDIN_TOKEN_EXPIRES_AT),
    metaPageAccessTokenExpiresAt: isoOrNull(env.META_PAGE_ACCESS_TOKEN_EXPIRES_AT),
    xAccessTokenLastRotatedAt: isoOrNull(env.X_ACCESS_TOKEN_LAST_ROTATED_AT),
  };
}

export function readLinkedInApiVersion(raw: string | undefined): string {
  const value = unwrapEnvValue(raw);
  if (value) {
    const normalized = normalizeLinkedInApiVersion(value);
    if (normalized) {
      return clampLinkedInApiVersion(normalized);
    }
  }
  return DEFAULT_LINKEDIN_API_VERSION;
}

/**
 * Yayımlanmamış gelecek ay 426 `NONEXISTENT_VERSION` üretir (LinkedIn "latest"
 * diye bir takma ad tanımaz, ileri tarihi de reddeder). Aynı şekilde destek
 * penceresinden düşmüş eski ay da 426 üretir. Bu yüzden env'deki sürüm iki uçtan
 * birden kırpılır: `[MIN_LINKEDIN_API_VERSION, DEFAULT_LINKEDIN_API_VERSION]`.
 */
function clampLinkedInApiVersion(version: string): string {
  if (version > DEFAULT_LINKEDIN_API_VERSION) {
    return DEFAULT_LINKEDIN_API_VERSION;
  }
  if (version < MIN_LINKEDIN_API_VERSION) {
    return MIN_LINKEDIN_API_VERSION;
  }
  return version;
}

/** Her kaynak için LinkedIn sürümünü güvenli YYYYMM formatına indirger. */
export function sanitizeLinkedInApiVersion(raw: string | undefined): string {
  return readLinkedInApiVersion(raw);
}

/**
 * `426 NONEXISTENT_VERSION` yanıtının Türkçe karşılığı.
 * LinkedIn'in gövdesi (`{"status":426,"code":"NONEXISTENT_VERSION",...}`) kartta
 * çevrilmeden görünüyordu; oysa sorun jeton değil **başlıktaki ay**. Yayımlanmamış
 * veya destekten düşmüş ay 426 döndürür ve aynı başlıkla her deneme de düşer.
 * Aynı kod emekli kaynak yolunda da döner (`organizationalEntityAcls`); bu yüzden
 * mesaj başlığı suçlamadan önce yolun doğru olduğunu da hatırlatır.
 */
export function linkedInVersionRejectedReason(version: string): string {
  return `LinkedIn sürüm başlığı reddedildi (426 NONEXISTENT_VERSION): ${version} yayımlanmış/desteklenen bir ay değil. Jeton değil sürüm sorunu: LINKEDIN_API_VERSION değerini ${MIN_LINKEDIN_API_VERSION}–${DEFAULT_LINKEDIN_API_VERSION} aralığına getirin (kod varsayılanı ${DEFAULT_LINKEDIN_API_VERSION}). Desteklenen bir ayla da 426 sürüyorsa kaynak yolu emekli olmuştur: /rest/organizationAcls kullanılmalı.`;
}

function normalizeLinkedInApiVersion(raw: string): string | null {
  const candidate = /^\d{8}$/u.test(raw) ? raw.slice(0, 6) : raw;
  if (!/^\d{6}$/u.test(candidate)) {
    return null;
  }
  const month = Number(candidate.slice(4, 6));
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  return candidate;
}

function readMuzeSocialFile(): Record<string, string> {
  if (cachedFile) {
    return cachedFile;
  }
  const path = join(process.cwd(), "yetkin_muze", ".env.local");
  if (!existsSync(path)) {
    cachedFile = {};
    return cachedFile;
  }
  try {
    cachedFile = parseSocialEnvText(readFileSync(path, "utf8"));
  } catch {
    cachedFile = {};
  }
  return cachedFile;
}

function missing(env: Record<string, string | undefined>, keys: Array<[string, number]>): string[] {
  return keys.filter(([key, min]) => secretOf(env[key], min) == null).map(([key]) => key);
}

/** ISO 8601 tarih damgası; biçim veya takvim geçersizse null (fail-safe). */
function isoOrNull(raw: string | undefined): string | null {
  const value = unwrapEnvValue(raw);
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/u.test(value)) {
    return null;
  }
  return Number.isFinite(Date.parse(value)) ? value : null;
}

function secretOf(raw: string | undefined, min: number): string | null {
  const value = unwrapEnvValue(raw);
  if (!value || value.length < min) {
    return null;
  }
  return value;
}

function unwrapEnvValue(raw: string | undefined): string | null {
  if (raw == null) {
    return null;
  }
  let value = raw.replace(/^\uFEFF/u, "").replace(/\r/gu, "").trim();
  const quote = value[0];
  if ((quote === '"' || quote === "'") && value.length >= 2 && value.endsWith(quote)) {
    value = value.slice(1, -1).trim();
  }
  return value.length > 0 ? value : null;
}
