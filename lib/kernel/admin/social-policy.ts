/**
 * Sosyal otonom şalter ve tavanlar.
 * Kaynak env'dir; panel yalnız okur. Kapalıyken ağa çıkılmaz.
 */

export const SOCIAL_DAILY_LIMIT_DEFAULT = 4;
export const SOCIAL_PLATFORM_HOURLY_LIMIT_DEFAULT = 1;
export const SOCIAL_TRT_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * Günlük tavan sayacı: kuyruktan **bağımsız** rezervasyon anahtarı.
 * Kuyruk satırı arşivlenir/silinirse PUBLISHED sayımı düşerdi; bu anahtar düşmez.
 * Kuyruk tavanı, kullanıcı denetimi dışında kalan bir yoldan geri açılamaz.
 */
export const SOCIAL_PUBLISH_REQUESTED_COUNT_KEY = "social.publish.requested";

/** Rezervasyon satırları bu öneki taşır; sayaç bunları sayar. */
export const SOCIAL_RESERVATION_MERCHANT_PREFIX = "social-reserve:";

export type SocialAutopublishGate =
  | { skip: true; reason: "engine_disabled" | "daily_limit_reached" | "database_unconfigured" }
  | { skip: false; dailyLimit: number; remaining: number; platformHourlyLimit: number };

export function isSocialAutopublishEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = unwrap(env.SOCIAL_AUTOPUBLISH_ENABLED);
  if (!raw) {
    return false;
  }
  return raw === "1" || raw.toLowerCase() === "true";
}

export function socialDailyLimit(env: Record<string, string | undefined> = process.env): number {
  return readPositiveInt(env.SOCIAL_DAILY_LIMIT, SOCIAL_DAILY_LIMIT_DEFAULT, 1, 40);
}

export function socialPlatformHourlyLimit(
  env: Record<string, string | undefined> = process.env,
): number {
  return readPositiveInt(
    env.SOCIAL_PLATFORM_HOURLY_LIMIT,
    SOCIAL_PLATFORM_HOURLY_LIMIT_DEFAULT,
    1,
    10,
  );
}

/** Türkiye günü başlangıcı (UTC+3 sabit). */
export function socialDayStartUtc(now: Date = new Date()): Date {
  const shifted = new Date(now.getTime() + SOCIAL_TRT_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - SOCIAL_TRT_OFFSET_MS);
}

export function socialHourStartUtc(now: Date = new Date()): Date {
  const truncated = new Date(now);
  truncated.setUTCMinutes(0, 0, 0);
  return truncated;
}

export type SocialAutonomyView = {
  enabled: boolean;
  dailyLimit: number;
  publishedToday: number;
  remaining: number;
  platformHourlyLimit: number;
};

export function buildSocialAutonomyView(input: {
  enabled: boolean;
  dailyLimit: number;
  publishedToday: number;
  platformHourlyLimit: number;
}): SocialAutonomyView {
  const remaining = Math.max(0, input.dailyLimit - input.publishedToday);
  return {
    enabled: input.enabled,
    dailyLimit: input.dailyLimit,
    publishedToday: input.publishedToday,
    remaining,
    platformHourlyLimit: input.platformHourlyLimit,
  };
}

function readPositiveInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = unwrap(raw);
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function unwrap(raw: string | undefined): string | null {
  if (raw == null) {
    return null;
  }
  const value = raw.trim();
  return value.length > 0 ? value : null;
}
