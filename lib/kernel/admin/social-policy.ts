/**
 * Sosyal otonom şalter ve tavanlar.
 *
 * **İki kaynak:** panelden yazılan `social_settings` satırı ve `.env` yedeği.
 * DB satırı varsa o kazanır; yoksa (veya okunamazsa) env okunur. Kapalıyken ağa çıkılmaz.
 * Karar tablosu saftır — DB okuması `social-settings.ts` içindedir.
 */

export const SOCIAL_DAILY_LIMIT_DEFAULT = 4;
export const SOCIAL_PLATFORM_HOURLY_LIMIT_DEFAULT = 1;
export const SOCIAL_DAILY_PRODUCTION_LIMIT_DEFAULT = 2;
export const SOCIAL_TRT_OFFSET_MS = 3 * 60 * 60 * 1000;

/** L1 otomatik yanıt güven eşiği (0–100). Destek masası varsayılanıyla aynı. */
export const SOCIAL_AUTO_REPLY_CONFIDENCE_DEFAULT = 80;

/**
 * Şalter kanalları. `GEMINI` bir yayın kanalı değildir: içerik üretimi ve
 * L1 otomatik yanıtın tek kapısıdır.
 */
export const SOCIAL_SWITCH_CHANNELS = ["LINKEDIN", "META", "X", "GEMINI"] as const;

export type SocialSwitchChannel = (typeof SOCIAL_SWITCH_CHANNELS)[number];

export const SOCIAL_SWITCH_LABELS: Record<SocialSwitchChannel, string> = {
  LINKEDIN: "LinkedIn",
  META: "Meta",
  X: "X",
  GEMINI: "Gemini (üretim + L1)",
};

export type SocialSwitches = {
  /** Zamanlı otonom yayın ana şalteri. Kapalıyken cron tek platform çağrısı yapmaz. */
  autopublishEnabled: boolean;
  channels: Record<SocialSwitchChannel, boolean>;
  /** 0–100. Altında kalan L1 yanıtı admin onayına (L2) düşer. */
  autoReplyConfidenceFloor: number;
  /** Türkiye özel gün/hafta üretimi. Varsayılan açık. */
  specialDaysEnabled: boolean;
  /** `database` = panel satırı okundu; `env` = env yedeği (veya okuma düştü). */
  source: "database" | "env";
};

/** DB satırının saf görünümü — `social-settings.ts` Prisma'dan bunu üretir. */
export type SocialSettingsRow = {
  autopublishEnabled: boolean;
  metaEnabled: boolean;
  linkedinEnabled: boolean;
  xEnabled: boolean;
  geminiAutoReplyEnabled: boolean;
  autoReplyConfidenceFloor: number;
  specialDaysEnabled: boolean;
};

/** Panelden gelen yama. `undefined` = dokunma. */
export type SocialSettingsPatch = {
  autopublishEnabled?: boolean;
  metaEnabled?: boolean;
  linkedinEnabled?: boolean;
  xEnabled?: boolean;
  geminiAutoReplyEnabled?: boolean;
  autoReplyConfidenceFloor?: number;
  specialDaysEnabled?: boolean;
};

/** Env yedeği: `/admin/social` paneli kapalıyken sistem yine de çalışsın. */
export function readSocialEnvSwitches(
  env: Record<string, string | undefined> = process.env,
): SocialSwitches {
  return {
    autopublishEnabled: isSocialAutopublishEnabled(env),
    channels: {
      LINKEDIN: readBooleanFlag(env.SOCIAL_LINKEDIN_ENABLED, true),
      META: readBooleanFlag(env.SOCIAL_META_ENABLED, true),
      X: readBooleanFlag(env.SOCIAL_X_ENABLED, true),
      GEMINI: readBooleanFlag(env.SOCIAL_GEMINI_AUTO_REPLY_ENABLED, false),
    },
    autoReplyConfidenceFloor: readPositiveInt(
      env.SOCIAL_AUTO_REPLY_CONFIDENCE,
      SOCIAL_AUTO_REPLY_CONFIDENCE_DEFAULT,
      0,
      100,
    ),
    // Varsayılan açık: özel gün üretimi fail-open (panelden kapatılabilir).
    specialDaysEnabled: readBooleanFlag(env.SOCIAL_SPECIAL_DAYS_ENABLED, true),
    source: "env",
  };
}

/**
 * DB satırı varsa env'in **önüne** geçer. Satır yoksa env yedeği döner.
 * Bu fonksiyon saftır: aynı girdi aynı çıktı (test kapısı).
 */
export function resolveSocialSwitches(
  row: SocialSettingsRow | null | undefined,
  env: Record<string, string | undefined> = process.env,
): SocialSwitches {
  const fallback = readSocialEnvSwitches(env);
  if (!row) {
    return fallback;
  }
  return {
    autopublishEnabled: row.autopublishEnabled,
    channels: {
      LINKEDIN: row.linkedinEnabled,
      META: row.metaEnabled,
      X: row.xEnabled,
      GEMINI: row.geminiAutoReplyEnabled,
    },
    autoReplyConfidenceFloor: clampInt(row.autoReplyConfidenceFloor, 0, 100, fallback.autoReplyConfidenceFloor),
    specialDaysEnabled: row.specialDaysEnabled,
    source: "database",
  };
}

/** Prisma `SocialPlatform` → şalter kanalı. */
export function socialSwitchChannelOf(platform: string): SocialSwitchChannel | null {
  if (platform === "LINKEDIN") {
    return "LINKEDIN";
  }
  if (platform === "FACEBOOK" || platform === "INSTAGRAM") {
    return "META";
  }
  if (platform === "X") {
    return "X";
  }
  return null;
}

/** Kanal şalteri kapalıysa yayın/üretim yapılmaz. Bilinmeyen platform fail-closed. */
export function isSocialPlatformEnabled(
  platform: string,
  switches: SocialSwitches,
): boolean {
  const channel = socialSwitchChannelOf(platform);
  if (!channel) {
    return false;
  }
  return switches.channels[channel];
}

/** Gemini kapısı: içerik üretimi ve L1 otomatik yanıt aynı şaltere bakar. */
export function isSocialGeminiEnabled(switches: SocialSwitches): boolean {
  return switches.channels.GEMINI;
}

/**
 * Kanal şalterinin kapsadığı yayın platformları (META → INSTAGRAM + FACEBOOK).
 * Üretim yalnız bu listeye göre daraltılır: kapalı kanal için metin istenmez
 * ve kapalı platformun validasyon hatası açık platformları düşürmez (SM-10).
 * Dönüş tipi `social-desk.ts` `SocialPlatform` birleşimiyle birebir aynıdır;
 * çevrimsel import olmaması için tip burada literal yazılır.
 */
export type SocialPublishPlatformName = "LINKEDIN" | "INSTAGRAM" | "FACEBOOK" | "X";

export function enabledSocialPublishPlatforms(
  switches: SocialSwitches,
): SocialPublishPlatformName[] {
  const platforms = new Set<SocialPublishPlatformName>();
  if (switches.channels.LINKEDIN) {
    platforms.add("LINKEDIN");
  }
  if (switches.channels.META) {
    platforms.add("INSTAGRAM");
    platforms.add("FACEBOOK");
  }
  if (switches.channels.X) {
    platforms.add("X");
  }
  return [...platforms];
}

/**
 * Panel yaması. Boş nesne ve bilinmeyen alan reddedilir; boolean olmayan şalter yazılmaz
 * (istemci tahmini DB'ye sızmaz).
 */
export function parseSocialSettingsPatch(
  input: unknown,
): { ok: true; value: SocialSettingsPatch } | { ok: false; reason: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, reason: "Ayar gövdesi yok." };
  }
  const row = input as Record<string, unknown>;
  const value: SocialSettingsPatch = {};
  const flags = [
    "autopublishEnabled",
    "metaEnabled",
    "linkedinEnabled",
    "xEnabled",
    "geminiAutoReplyEnabled",
    "specialDaysEnabled",
  ] as const;
  for (const key of flags) {
    if (row[key] === undefined) {
      continue;
    }
    if (typeof row[key] !== "boolean") {
      return { ok: false, reason: "Şalter açık veya kapalı olmalı." };
    }
    value[key] = row[key];
  }
  if (row.autoReplyConfidenceFloor !== undefined) {
    const floor = Number(row.autoReplyConfidenceFloor);
    if (!Number.isInteger(floor) || floor < 0 || floor > 100) {
      return { ok: false, reason: "Güven eşiği 0–100 tam sayı olmalı." };
    }
    value.autoReplyConfidenceFloor = floor;
  }
  if (Object.keys(value).length === 0) {
    return { ok: false, reason: "Değişen ayar yok." };
  }
  return { ok: true, value };
}

/** Yazma sonrası istemciye dönen kalıcı hâl. Bozuksa istemci tahmin uygulamaz. */
export function readSocialSwitchesFromBoard(data: unknown): boolean | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }
  const settings = (data as { settings?: unknown }).settings;
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    return null;
  }
  const autopublish = (settings as { autopublishEnabled?: unknown }).autopublishEnabled;
  return typeof autopublish === "boolean" ? autopublish : null;
}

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
  | {
      skip: false;
      dailyLimit: number;
      remaining: number;
      platformHourlyLimit: number;
      /** Kanal şalterleri — kanca yalnız açık kanalları tura alır. */
      enabledChannels?: Record<string, boolean>;
      /** Açık turun tek şalter anlık görüntüsü — adımlar DB'yi yeniden okumaz. */
      switches: SocialSwitches;
    };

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

export function socialDailyProductionLimit(
  env: Record<string, string | undefined> = process.env,
): number {
  return readPositiveInt(
    env.SOCIAL_DAILY_PRODUCTION_LIMIT,
    SOCIAL_DAILY_PRODUCTION_LIMIT_DEFAULT,
    1,
    10,
  );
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

/**
 * Boolean env bayrağı. Boş değer `fallback` döner (varsayılan açık kanallar).
 * Açık: `1` / `true` / `on` / `yes`. Kapalı: `0` / `false` / `off` / `no`.
 * Tanınmayan değer `fallback` sayılır — yazım hatası sessizce kanal açmaz.
 */
function readBooleanFlag(raw: string | undefined, fallback: boolean): boolean {
  const value = unwrap(raw)?.toLowerCase() ?? "";
  if (!value) {
    return fallback;
  }
  if (["1", "true", "on", "yes", "evet", "açık", "acik"].includes(value)) {
    return true;
  }
  if (["0", "false", "off", "no", "hayır", "hayir", "kapalı", "kapali"].includes(value)) {
    return false;
  }
  return fallback;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isInteger(value)) {
    return fallback;
  }
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

function unwrap(raw: string | undefined): string | null {
  if (raw == null) {
    return null;
  }
  const value = raw.trim();
  return value.length > 0 ? value : null;
}
