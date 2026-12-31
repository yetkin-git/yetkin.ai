/**
 * Sosyal yayın masası — saf kurallar.
 * Anahtar değeri burada okunmaz ve dönmez. Şablon, ölçülmemiş sonucu yazmaz.
 */

import type { SocialInboundView } from "@/lib/kernel/admin/social-inbound";
import {
  SOCIAL_SWITCH_LABELS,
  type SocialSwitchChannel,
  type SocialSwitches,
} from "@/lib/kernel/admin/social-policy";
import type { SocialSpecialDayOccurrence } from "@/lib/kernel/admin/social-special-days";

export const DEFAULT_SOCIAL_ORIGIN = "https://yetkin.ai";

/** Staging/canlı köken. `SOCIAL_ORIGIN` veya `NEXT_PUBLIC_APP_URL`; yoksa canlı. */
export function resolveSocialOrigin(
  env: Record<string, string | undefined> = process.env,
): string {
  for (const raw of [env.SOCIAL_ORIGIN, env.NEXT_PUBLIC_APP_URL]) {
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) {
      continue;
    }
    try {
      const url = new URL(value);
      if (url.protocol === "https:") {
        return url.origin;
      }
      if (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) {
        return url.origin;
      }
    } catch {
      // geçersiz — sonraki adaya
    }
  }
  return DEFAULT_SOCIAL_ORIGIN;
}

export const SOCIAL_ORIGIN = resolveSocialOrigin();

export const SOCIAL_MODULES = [
  "AI_TEZGAH",
  "COMMERCE",
  "TUBITAK_1507",
  "WEB_TETKIK",
  "CAREER_COACH",
] as const;

export type SocialModule = (typeof SOCIAL_MODULES)[number];

/**
 * Tam Otonom rotasyonu — **yalnız** bu beş modül arasında döner.
 * Junior bu listeye hiç girmez (enum'da da yok; burada da yazılmaz).
 * Özel gün taslakları `özel-gün:{id}` mührü taşır; üretim tarafı onları
 * rotasyon imleci sayımının dışında tutar.
 */
export const SOCIAL_AUTOPUBLISH_MODULES = [
  "COMMERCE",
  "TUBITAK_1507",
  "AI_TEZGAH",
  "CAREER_COACH",
  "WEB_TETKIK",
] as const satisfies readonly SocialModule[];

/** Son üretilen modülden sonraki rotasyon adımı. Liste dışı/`null` → ilk modül. */
export function nextSocialAutopublishModule(last: SocialModule | null): SocialModule {
  const index = last
    ? SOCIAL_AUTOPUBLISH_MODULES.indexOf(last as (typeof SOCIAL_AUTOPUBLISH_MODULES)[number])
    : -1;
  const next = SOCIAL_AUTOPUBLISH_MODULES[(index + 1) % SOCIAL_AUTOPUBLISH_MODULES.length];
  return next ?? SOCIAL_AUTOPUBLISH_MODULES[0];
}

export const SOCIAL_PLATFORMS = ["LINKEDIN", "INSTAGRAM", "FACEBOOK", "X"] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const SOCIAL_POST_STATUSES = [
  "DRAFT",
  "PUBLISHING",
  "PUBLISHED",
  "PARTIAL",
  "FAILED",
  "BLOCKED",
  "RETRY",
  "ARCHIVED",
] as const;

export type SocialPostStatus = (typeof SOCIAL_POST_STATUSES)[number];

/** Yayın claim'ine açık durumlar (PUBLISHING/PUBLISHED/ARCHIVED hariç). */
export const SOCIAL_PUBLISHABLE_STATUSES = ["DRAFT", "FAILED", "PARTIAL", "BLOCKED", "RETRY"] as const;

/** Platform 429 sonrası en fazla deneme (claim sayacı). */
export const SOCIAL_MAX_PUBLISH_ATTEMPTS = 3;

export const SOCIAL_QUEUE_PAGE_SIZE_DEFAULT = 20;
export const SOCIAL_QUEUE_PAGE_SIZE_MAX = 50;

export type SocialPublishableStatus = (typeof SOCIAL_PUBLISHABLE_STATUSES)[number];

export function buildSocialModuleLinks(origin: string = SOCIAL_ORIGIN): Record<SocialModule, string> {
  return {
    AI_TEZGAH: `${origin}/tezgah`,
    COMMERCE: `${origin}/e-ticaret`,
    /** Kamuya açık hibe vitrini — `/tezgah?tool=grant` `/panel/hibe`'ye düşer. */
    TUBITAK_1507: `${origin}/hibe`,
    WEB_TETKIK: `${origin}/tezgah?tool=tetkik`,
    CAREER_COACH: `${origin}/career`,
  };
}

export const SOCIAL_MODULE_LINKS: Record<SocialModule, string> = buildSocialModuleLinks();

export const SOCIAL_MODULE_LABELS: Record<SocialModule, string> = {
  AI_TEZGAH: "Tezgâh",
  COMMERCE: "Yetkin Commerce",
  TUBITAK_1507: "TÜBİTAK 1507 Hibe",
  WEB_TETKIK: "Web Tetkik",
  CAREER_COACH: "AI Kariyer Koçu",
};

export const SOCIAL_PLATFORM_LABELS: Record<SocialPlatform, string> = {
  LINKEDIN: "LinkedIn",
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  X: "X",
};

export const SOCIAL_BODY_LIMIT: Record<SocialPlatform, number> = {
  LINKEDIN: 3000,
  INSTAGRAM: 2200,
  FACEBOOK: 5000,
  X: 280,
};

/** X tek tweet ağırlıklı sınır; her URL 23 sayılır. */
export const SOCIAL_X_TWEET_LIMIT = 280;
/** X flood üst sınırı. */
export const SOCIAL_X_MAX_PARTS = 6;
/** X t.co sarmalı: uzunluk ne olursa olsun her bağlantı 23 sayılır. */
export const SOCIAL_X_URL_WEIGHT = 23;

const X_URL_PATTERN = /https?:\/\/[^\s<>"']+/gu;

/**
 * X ağırlıklı uzunluk. Kod noktası saymaz:
 * - bağlantı 23
 * - geniş/karma (emoji, CJK, tam genişlik) 2
 * - diğer 1
 */
export function xWeightedLength(text: string): number {
  let total = 0;
  const withoutUrls = text.replace(X_URL_PATTERN, () => {
    total += SOCIAL_X_URL_WEIGHT;
    return "";
  });
  for (const char of withoutUrls) {
    const code = char.codePointAt(0) ?? 0;
    total += isWideCodePoint(code) ? 2 : 1;
  }
  return total;
}

function isWideCodePoint(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0x303e) ||
    (code >= 0x3041 && code <= 0x33ff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xa000 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x1f000 && code <= 0x1faff) ||
    (code >= 0x1f300 && code <= 0x1f9ff) ||
    (code >= 0x20000 && code <= 0x3fffd)
  );
}

/**
 * Ölçülmemiş sonuç vaadi. `onaylandı` yalnız hibe/başvuru bağlamında yasaktır;
 * "ödeme onaylandı" gibi meşru cümleyi bloklamaz.
 */
const OVERCLAIM = new RegExp(
  [
    "kesin hibe",
    "kesin uygun",
    "%100 uygun",
    "yüzde yüz uygun",
    "garanti eder",
    "iş vaadi",
    "müşteri kazand",
    "(?:hibe|başvuru|proje|destek|uygunluk|dosya)[^.!?\\n]{0,40}onayland[ıi]",
    "onayland[ıi][^.!?\\n]{0,20}(?:hibe|başvuru|proje)",
  ].join("|"),
  "iu",
);

export type SocialDraft = {
  module: SocialModule;
  platform: SocialPlatform;
  title: string;
  body: string;
  imagePrompt: string;
  targetUrl: string;
};

export type SocialConnectionCard = {
  id: "linkedin" | "meta" | "x" | "gemini";
  label: string;
  /** missing = anahtar yok; blocked = jeton süresiz/bozuk; connected = varlık + sağlık OK. */
  state: "connected" | "missing" | "blocked";
  detail: string;
  /**
   * Panelden anlık değişen kanal şalteri. `false` iken bu kanala içerik
   * üretilmez ve zamanlı yayın ağa çıkmaz — anahtar sağlığı yeşil olsa bile.
   */
  enabled: boolean;
  /** Şalterin kalıcı kaynağı: panel satırı mı, env yedeği mi? */
  switchSource: "database" | "env";
  /** Jeton bitiş / son rotasyon referansı (normalize ISO). Hesaplanamazsa null. */
  tokenExpiresAt: string | null;
  /** Bugünden itibaren kalan gün; geçmişteyse negatif. Hesaplanamazsa null. */
  daysRemaining: number | null;
};

/** Panelden okunabilen opsiyonel jeton tarihleri (değer değil, damga). */
export type SocialTokenDates = {
  linkedinTokenExpiresAt?: string | null;
  metaPageAccessTokenExpiresAt?: string | null;
  xAccessTokenLastRotatedAt?: string | null;
};

const SOCIAL_DAY_MS = 24 * 60 * 60 * 1000;
const SOCIAL_ISO_LIKE = /^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/u;

export type SocialTokenCountdown = {
  tokenExpiresAt: string;
  daysRemaining: number;
};

/**
 * Jeton geri sayacı. Tarih ISO 8601 değilse veya takvimde yoksa `null`
 * döner — kart jetonsuz gibi davranmaz, geri sayım basılmaz (fail-safe).
 */
export function socialTokenCountdown(
  raw: string | null | undefined,
  now: Date = new Date(),
): SocialTokenCountdown | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value || !SOCIAL_ISO_LIKE.test(value)) {
    return null;
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || !Number.isFinite(now.getTime())) {
    return null;
  }
  return {
    tokenExpiresAt: new Date(ms).toISOString(),
    daysRemaining: Math.ceil((ms - now.getTime()) / SOCIAL_DAY_MS),
  };
}

/** Panelden yazılabilen canlı şalter görünümü (jeton taşımaz). */
export type SocialSwitchView = {
  autopublishEnabled: boolean;
  linkedinEnabled: boolean;
  metaEnabled: boolean;
  xEnabled: boolean;
  geminiAutoReplyEnabled: boolean;
  autoReplyConfidenceFloor: number;
  specialDaysEnabled: boolean;
  source: "database" | "env";
};

export type SocialConnectionHealth = {
  linkedin: SocialConnectionHealthStatus;
  meta: SocialConnectionHealthStatus;
  x: SocialConnectionHealthStatus;
};

export type SocialConnectionHealthStatus =
  | { ok: true; note?: string }
  | { ok: false; reason: string }
  | { ok: null; reason: "skipped" | "skipped_disabled" };

/**
 * Canlı gönderi kimliğinden tıklanabilir platform adresi.
 * LinkedIn `urn:li:share:` / `urn:li:ugcPost:` → feed update URL'i; X tweet
 * kimliği → x.com status adresi. Bilinmeyen biçimlerde `null` (düz kimlik basılır).
 */
export function socialExternalPostUrl(platform: SocialPlatform, externalPostId: string): string | null {
  const first = externalPostId.split(",")[0]?.trim() ?? "";
  if (!first) {
    return null;
  }
  if (platform === "LINKEDIN") {
    const share = /^urn:li:(share|ugcPost):(\d+)$/u.exec(first);
    if (share) {
      return `https://www.linkedin.com/feed/update/urn:li:${share[1]}:${share[2]}/`;
    }
    return null;
  }
  if (platform === "X") {
    if (/^\d{5,30}$/u.test(first)) {
      return `https://x.com/i/web/status/${first}`;
    }
    return null;
  }
  return null;
}

export type SocialKeyReport = {
  linkedinMissing: string[];
  xMissing: string[];
  facebookMissing: string[];
  instagramMissing: string[];
  linkedinClientPresent: boolean;
  xBearerPresent: boolean;
  metaAdsPresent: boolean;
  /** false iken appsecret_proof sessizce atlanır — kartta uyarı basılır. */
  metaAppSecretPresent: boolean;
  geminiPresent: boolean;
};

export type SocialQueueItemView = {
  id: string;
  module: SocialModule;
  platform: SocialPlatform;
  title: string;
  body: string;
  imageUrl: string | null;
  imagePrompt: string;
  targetUrl: string;
  status: SocialPostStatus;
  externalPostId: string | null;
  lastError: string;
  scheduledAt: string | null;
  autoApproved: boolean;
  attempts: number;
  nextRetryAt: string | null;
  createdAt: string;
};

export type SocialQueueQuery = {
  status?: SocialPostStatus | "ALL";
  platform?: SocialPlatform | "ALL";
  page?: number;
  pageSize?: number;
  /** true ise ARCHIVED dahil (yalnız status=ALL iken). */
  includeArchived?: boolean;
};

export type SocialQueuePage = {
  items: SocialQueueItemView[];
  page: number;
  pageSize: number;
  total: number;
  status: SocialPostStatus | "ALL";
  platform: SocialPlatform | "ALL";
};

export type SocialBoardView = {
  connections: SocialConnectionCard[];
  items: SocialQueueItemView[];
  queue: SocialQueuePage;
  inbound: SocialInboundView[];
  settings: SocialSwitchView;
  /** Yaklaşan / bugünkü özel günler (TRT). */
  specialDays: SocialSpecialDayOccurrence[];
  autonomy: {
    enabled: boolean;
    dailyLimit: number;
    publishedToday: number;
    remaining: number;
    platformHourlyLimit: number;
  };
};

export type SocialEdit = {
  id: string;
  title: string;
  body: string;
  imageUrl: string | null;
  imagePrompt: string;
  targetUrl: string;
};

export type SocialScheduleEdit = {
  id: string;
  scheduledAt: string;
};

type Pack = {
  title: string;
  linkedin: string;
  instagram: string;
  facebook: string;
  tweets: readonly [string, string, string];
  imagePrompt: string;
};

const PACKS: Record<SocialModule, Pack> = {
  AI_TEZGAH: {
    title: "Tezgâh ile aynı gün çıktı",
    linkedin:
      "KOBİ ekipleri ürün kartı, teklif metni ve site tetkikini aynı tezgahta üretir. Çıktı dakikalar içinde hazırlanır. Misafir günde 3 üretim; ücretsiz üye ayda 30 üretim. Kota sayfada yazar; bu metin rakam uydurmaz.\n\nTezgâh bir ajans sözleşmesi değildir. Metin senin ürünün ve senin onayındır.\n\nTezgâh: https://yetkin.ai/tezgah",
    instagram:
      "Esnafın ürün kartı ve teklif metni aynı tezgahta çıkar. Kota sayfada yazar; burada rakam uydurulmaz.\n\nhttps://yetkin.ai/tezgah\n\n#KOBİ #esnaf #akıllıişaraçları",
    facebook:
      "Dükkânın için ürün metnini ve teklifi tek yerde hazırlarsın. Sonucu sen okur, sen paylaşırsın. Kota sayfada durur.\n\nhttps://yetkin.ai/tezgah",
    tweets: [
      "Ürün kartı, teklif ve site tetkiki tek tezgahta. Çıktı dakikalar sürer; sonuç uydurulmaz.",
      "Misafir günde 3 üretim; ücretsiz üye ayda 30 üretim.",
      "Tezgâh: https://yetkin.ai/tezgah",
    ],
    imagePrompt: "Açık mavi masa, sade dizüstü, yetkin.ai tezgâh ekranı. Abartısız, logo uydurma yok.",
  },
  COMMERCE: {
    title: "Yetkin Commerce: tek stok, komisyonsuz vitrin",
    linkedin:
      "Yetkin Commerce, KOBİ vitrinini komisyonsuz açar. Ürün, stok ve pazaryeri bağlantısı (Trendyol, Hepsiburada) aynı masadadır. Satılan ürünün stoğu düşünce kayıt düşer. Fiyatı işletme yazar; bu metin tutar uydurmaz.\n\nYetkin Commerce: https://yetkin.ai/e-ticaret",
    instagram:
      "Komisyonsuz vitrin, tek stok. Trendyol ve Hepsiburada bağını aynı yerden kurarsın. Fiyatı sen yazarsın.\n\nhttps://yetkin.ai/e-ticaret\n\n#KOBİ #esnaf #eticaret",
    facebook:
      "Mağazanı aç, ürününü tek havuzda tut. Pazaryeri stoğu düşünce kayıt da düşer. Tutar alanı sendedir.\n\nhttps://yetkin.ai/e-ticaret",
    tweets: [
      "Komisyonsuz vitrin ve tek stok havuzu. Trendyol ile Hepsiburada aynı masada bağlanır.",
      "Satılan ürünün stoğu düşer. Tutarı sen yazarsın; biz fiyat uydurmayız.",
      "Yetkin Commerce: https://yetkin.ai/e-ticaret",
    ],
    imagePrompt: "Küçük dükkân tezgâhı, sade ürün kutuları, açık mavi vitrin ekranı. Fiyat etiketi yok.",
  },
  TUBITAK_1507: {
    title: "TÜBİTAK 1507 dosyası, uydurma uygunluk yok",
    linkedin:
      "TÜBİTAK 1507 KOBİ Ar-Ge başlangıç dosyası için iskelet tezgahta hazırlanır. Uygunluk cümlesi, çağrı metni olmadan yazılmaz. Hibe kararı kurumundur. Bu paylaşım onay iddiası taşımaz.\n\n1507 masası: https://yetkin.ai/hibe",
    instagram:
      "1507 dosyasını toplarken uygunluk cümlesi uydurulmaz. Karar kurumundur. İskelet tezgahta durur.\n\nhttps://yetkin.ai/hibe\n\n#KOBİ #ArGe #TÜBİTAK",
    facebook:
      "Hibe dosyası için proje iskeleti hazırlanır. Kurumun kararı burada yazılmaz. Çağrı satırını sen kontrol edersin.\n\nhttps://yetkin.ai/hibe",
    tweets: [
      "TÜBİTAK 1507 dosyasında uygunluk cümlesi uydurulmaz. Çağrı metni kaynak ister.",
      "Proje iskeleti tezgahta hazırlanır. Hibe kararı kurumundur.",
      "1507 masası: https://yetkin.ai/hibe",
    ],
    imagePrompt: "Sade çalışma masası, dosya klasörü ve açık mavi ekran. Mühür veya onay damgası yok.",
  },
  WEB_TETKIK: {
    title: "Web Tetkik: ölçülen satır, uydurma skor yok",
    linkedin:
      "Web Tetkik, sitedeki boş başlık, hız ve güven satırını ölçer. Skor, ölçüm dönmeden yazılmaz. Eksik satır fırsat cümlesine döner. Rapor sayfada kalır.\n\nWeb Tetkik: https://yetkin.ai/tezgah?tool=tetkik",
    instagram:
      "Sitenin boş kalan satırını ölçer, skor uydurmaz. Eksik neyse rapor odur.\n\nhttps://yetkin.ai/tezgah?tool=tetkik\n\n#KOBİ #esnaf #web",
    facebook:
      "Dükkân sitesinde boş başlık ve yavaş sayfa varsa tetkik onu yazar. Uydurma puan yoktur.\n\nhttps://yetkin.ai/tezgah?tool=tetkik",
    tweets: [
      "Sitenin boş başlık, hız ve güven satırı ölçülür. Skor uydurulmaz.",
      "Eksik satır fırsat cümlesine döner. Rapor sayfada kalır.",
      "Web Tetkik: https://yetkin.ai/tezgah?tool=tetkik",
    ],
    imagePrompt: "Sade tarayıcı penceresi, kontrol listesi, açık mavi arka plan. Puan rozeti yok.",
  },
  CAREER_COACH: {
    title: "AI Kariyer Koçu: doğrulanmış rozet, iş sözü yok",
    linkedin:
      "AI Kariyer Koçu hedef rol, deneyim ve mühürlü rozete bakar. Rozet sayısı doğrulanmadan yazılmaz. İş sözü verilmez. Plan, sayfadaki satırla sınırlıdır.\n\nAI Kariyer Koçu: https://yetkin.ai/career",
    instagram:
      "Hedef rolünü ve mühürlü rozetini yaz. Koç, olmayan rozeti eklemez. İş sözü yoktur.\n\nhttps://yetkin.ai/career\n\n#kariyer #KOBİ #yetkin",
    facebook:
      "Kariyer planı, doğrulanmış rozetin kadar konuşur. Olmayan başarı eklenmez.\n\nhttps://yetkin.ai/career",
    tweets: [
      "Kariyer koçu hedef rol, deneyim ve mühürlü rozete bakar. İş sözü verilmez.",
      "Rozet sayısı uydurulmaz. Planda yalnız doğrulanmış satır durur.",
      "AI Kariyer Koçu: https://yetkin.ai/career",
    ],
    imagePrompt: "Sade masa, açık defter ve kariyer ekranı. Sahte diploma veya rozet yok.",
  },
};

export function isSocialModule(value: unknown): value is SocialModule {
  return typeof value === "string" && (SOCIAL_MODULES as readonly string[]).includes(value);
}

export function isSocialPlatform(value: unknown): value is SocialPlatform {
  return typeof value === "string" && (SOCIAL_PLATFORMS as readonly string[]).includes(value);
}

export function isSocialPostStatus(value: unknown): value is SocialPostStatus {
  return typeof value === "string" && (SOCIAL_POST_STATUSES as readonly string[]).includes(value);
}

export function parseSocialQueueQuery(input: {
  status?: string | null;
  platform?: string | null;
  page?: string | null;
  pageSize?: string | null;
  includeArchived?: string | null;
}): SocialQueueQuery {
  const statusRaw = typeof input.status === "string" ? input.status.trim().toUpperCase() : "";
  const platformRaw = typeof input.platform === "string" ? input.platform.trim().toUpperCase() : "";
  const page = Math.max(1, Number.parseInt(input.page ?? "1", 10) || 1);
  const pageSizeRaw = Number.parseInt(input.pageSize ?? String(SOCIAL_QUEUE_PAGE_SIZE_DEFAULT), 10);
  const pageSize = Math.min(
    SOCIAL_QUEUE_PAGE_SIZE_MAX,
    Math.max(1, Number.isFinite(pageSizeRaw) ? pageSizeRaw : SOCIAL_QUEUE_PAGE_SIZE_DEFAULT),
  );
  return {
    status: statusRaw === "ALL" || statusRaw === "" ? "ALL" : isSocialPostStatus(statusRaw) ? statusRaw : "ALL",
    platform:
      platformRaw === "ALL" || platformRaw === ""
        ? "ALL"
        : isSocialPlatform(platformRaw)
          ? platformRaw
          : "ALL",
    page,
    pageSize,
    includeArchived: input.includeArchived === "1" || input.includeArchived === "true",
  };
}

export function isYetkinHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "yetkin.ai" && value.length <= 300;
  } catch {
    return false;
  }
}

export function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && value.length <= 500;
  } catch {
    return false;
  }
}

export function socialCopyIsHonest(text: string): boolean {
  return !OVERCLAIM.test(text);
}

/** Bölücü satır: yalnız `---` (kenar boşluklarına toleranslı). */
const X_FLOOD_SEPARATOR = /^[ \t]*---[ \t]*$/u;

export function splitXFlood(body: string): string[] {
  // Ardışık bölücüler (`---` / `---`) tek bölücü sayılır; aksi hâlde literal
  // `---` yayınlanan tweet'e sızıyordu.
  const parts: string[] = [];
  let current: string[] = [];
  for (const line of body.split(/\r?\n/u)) {
    if (X_FLOOD_SEPARATOR.test(line)) {
      parts.push(current.join("\n").trim());
      current = [];
      continue;
    }
    current.push(line);
  }
  parts.push(current.join("\n").trim());
  const kept = parts.filter((part) => hasTweetBody(part));
  return kept.length > 0 ? kept : [body.trim()].filter((part) => hasTweetBody(part));
}

/** Boşluk/noktalama dışında en az bir harf veya rakam taşıyan parça. */
function hasTweetBody(part: string): boolean {
  return /[\p{L}\p{N}]/u.test(part);
}

export function joinXFlood(tweets: readonly string[]): string {
  return tweets.map((tweet) => tweet.trim()).join("\n---\n");
}

export function composeBrandPackage(module: SocialModule): SocialDraft[] {
  const pack = PACKS[module];
  const targetUrl = SOCIAL_MODULE_LINKS[module];
  const drafts: SocialDraft[] = [
    {
      module,
      platform: "LINKEDIN",
      title: pack.title,
      body: pack.linkedin,
      imagePrompt: pack.imagePrompt,
      targetUrl,
    },
    {
      module,
      platform: "INSTAGRAM",
      title: pack.title,
      body: pack.instagram,
      imagePrompt: pack.imagePrompt,
      targetUrl,
    },
    {
      module,
      platform: "FACEBOOK",
      title: pack.title,
      body: pack.facebook,
      imagePrompt: pack.imagePrompt,
      targetUrl,
    },
    {
      module,
      platform: "X",
      title: pack.title,
      body: joinXFlood(pack.tweets),
      imagePrompt: pack.imagePrompt,
      targetUrl,
    },
  ];
  for (const draft of drafts) {
    assertDraftShape(draft);
  }
  return drafts;
}

/**
 * Özel gün marka şablonu. Modül `AI_TEZGAH` (marka yüzü); hedef kök site.
 * imagePrompt sonuna `özel-gün:{id}` mührü eklenir — mükerrer kutlama kapısı.
 */
export function composeSpecialDayPackage(day: SocialSpecialDayOccurrence): SocialDraft[] {
  const targetUrl = SOCIAL_ORIGIN;
  const seal = `özel-gün:${day.id}`;
  const isMemorial = day.tone === "commemoration";
  const title = isMemorial ? `${day.name} · saygıyla` : `${day.name} · yetkin.ai`;
  const opening = isMemorial
    ? `${day.name}'nü saygı ve birlikle anıyoruz.`
    : `${day.name}'nüzü kutlarız.`;
  const close = isMemorial
    ? "Sessiz, birleştirici bir anmayla yanınızdayız."
    : "Birlikte, saygıyla ve umutla.";
  const imagePrompt = `Sade, abartısız ${day.name} görseli. Logo uydurma yok. ${seal}`;
  const drafts: SocialDraft[] = [
    {
      module: "AI_TEZGAH",
      platform: "LINKEDIN",
      title,
      body: `${opening}\n\n${close}\n\nSiyasi tartışma yok; yalnız saygı ve ortak gelecek.\n\n${targetUrl}`,
      imagePrompt,
      targetUrl,
    },
    {
      module: "AI_TEZGAH",
      platform: "INSTAGRAM",
      title,
      body: `${opening}\n\n${close}\n\n${targetUrl}\n\n#yetkinai`,
      imagePrompt,
      targetUrl,
    },
    {
      module: "AI_TEZGAH",
      platform: "FACEBOOK",
      title,
      body: `${opening}\n\n${close}\n\n${targetUrl}`,
      imagePrompt,
      targetUrl,
    },
    {
      module: "AI_TEZGAH",
      platform: "X",
      title,
      body: joinXFlood([
        `${opening} ${close}`,
        `Saygılı ve birleştirici bir gün dileriz.`,
        targetUrl,
      ]),
      imagePrompt,
      targetUrl,
    },
  ];
  for (const draft of drafts) {
    assertDraftShape(draft);
  }
  return drafts;
}

/** Model JSON → özel gün taslağı. Mühür yoksa imagePrompt'a eklenir. */
export function acceptModelSpecialDayPack(
  day: SocialSpecialDayOccurrence,
  raw: string,
  platforms?: readonly SocialPlatform[],
): SocialDraft[] | null {
  // platforms verilirse yalnız o platformlar zorunludur: kapalı kanalın (ör. X)
  // bozuk/eksik satırı açık platformları düşürmez; istenmeyen satırlar atlanır.
  const wanted = platforms && platforms.length > 0 ? [...platforms] : [...SOCIAL_PLATFORMS];
  let parsed: unknown;
  try {
    const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/u, "").trim();
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const posts = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    return null;
  }
  const targetUrl = SOCIAL_ORIGIN;
  const seal = `özel-gün:${day.id}`;
  const byPlatform = new Map<SocialPlatform, SocialDraft>();
  for (const row of posts) {
    if (!row || typeof row !== "object") {
      continue;
    }
    const record = row as Record<string, unknown>;
    if (!isSocialPlatform(record.platform) || !wanted.includes(record.platform)) {
      continue;
    }
    const title = typeof record.title === "string" ? record.title.trim() : "";
    const body = typeof record.body === "string" ? record.body.trim() : "";
    let imagePrompt = typeof record.imagePrompt === "string" ? record.imagePrompt.trim() : "";
    if (title.length < 2 || title.length > 180 || body.length < 2) {
      return null;
    }
    if (!body.includes(targetUrl)) {
      return null;
    }
    if (!socialCopyIsHonest(`${title}\n${body}`)) {
      return null;
    }
    if (publishTextIssue(record.platform, body)) {
      return null;
    }
    if (!imagePrompt.includes(seal)) {
      imagePrompt = `${imagePrompt} ${seal}`.trim().slice(0, 500);
    }
    byPlatform.set(record.platform, {
      module: "AI_TEZGAH",
      platform: record.platform,
      title: title.slice(0, 180),
      body,
      imagePrompt: imagePrompt.slice(0, 500),
      targetUrl,
    });
  }
  if (byPlatform.size < wanted.length) {
    return null;
  }
  return wanted.map((platform) => byPlatform.get(platform)!);
}

export function publishTextIssue(platform: SocialPlatform, body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) {
    return "Metin boş.";
  }
  if (!socialCopyIsHonest(trimmed)) {
    return "Metin ölçülmemiş sonuç vaadi taşıyor.";
  }
  if (platform === "X") {
    const parts = splitXFlood(trimmed);
    if (parts.length > SOCIAL_X_MAX_PARTS) {
      return `X flood en fazla ${SOCIAL_X_MAX_PARTS} tweet.`;
    }
    for (const [index, part] of parts.entries()) {
      const weight = xWeightedLength(part);
      if (weight > SOCIAL_X_TWEET_LIMIT) {
        return `X ${index + 1}. tweet ${weight} ağırlıklı karakter; sınır ${SOCIAL_X_TWEET_LIMIT}.`;
      }
    }
    return null;
  }
  if ([...trimmed].length > SOCIAL_BODY_LIMIT[platform]) {
    return `${SOCIAL_PLATFORM_LABELS[platform]} metni sınırı aşıyor.`;
  }
  return null;
}

/**
 * Model JSON → modül taslağı. `platforms` verilirse yalnız o platformlar zorunludur:
 * kapalı kanal (ör. X) için metin istenmez ve o satırın validasyon hatası açık
 * platformları düşürmez. İstenmeyen platform satırları doğrulanmadan atlanır.
 */
export function acceptModelSocialPack(
  module: SocialModule,
  raw: string,
  platforms?: readonly SocialPlatform[],
): SocialDraft[] | null {
  const wanted = platforms && platforms.length > 0 ? [...platforms] : [...SOCIAL_PLATFORMS];
  let parsed: unknown;
  try {
    const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/u, "").trim();
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const posts = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    return null;
  }
  const targetUrl = SOCIAL_MODULE_LINKS[module];
  const byPlatform = new Map<SocialPlatform, SocialDraft>();
  for (const row of posts) {
    if (!row || typeof row !== "object") {
      continue;
    }
    const record = row as Record<string, unknown>;
    if (!isSocialPlatform(record.platform) || !wanted.includes(record.platform)) {
      continue;
    }
    const title = typeof record.title === "string" ? record.title.trim() : "";
    const body = typeof record.body === "string" ? record.body.trim() : "";
    const imagePrompt = typeof record.imagePrompt === "string" ? record.imagePrompt.trim() : "";
    if (title.length < 2 || title.length > 180 || body.length < 2) {
      return null;
    }
    if (!body.includes(targetUrl) || !socialCopyIsHonest(`${title}\n${body}`)) {
      return null;
    }
    if (publishTextIssue(record.platform, body)) {
      return null;
    }
    byPlatform.set(record.platform, {
      module,
      platform: record.platform,
      title,
      body,
      imagePrompt: imagePrompt.slice(0, 500),
      targetUrl,
    });
  }
  if (byPlatform.size !== wanted.length) {
    return null;
  }
  return wanted.map((platform) => byPlatform.get(platform)!);
}

export function detectReplyModule(inbound: string): SocialModule | null {
  const text = inbound.toLocaleLowerCase("tr-TR");
  if (/tübitak|tubitak|1507|hibe/.test(text)) {
    return "TUBITAK_1507";
  }
  if (/tetkik|seo|web site|websitem|sitem/.test(text)) {
    return "WEB_TETKIK";
  }
  if (/mağaza|magaza|trendyol|hepsiburada|stok|commerce|vitrin/.test(text)) {
    return "COMMERCE";
  }
  if (/kariyer|özgeçmiş|ozgecmis|rozet|koç|koc/.test(text)) {
    return "CAREER_COACH";
  }
  if (/tezgah|tezgâh|ürün kart|urun kart|teklif/.test(text)) {
    return "AI_TEZGAH";
  }
  return null;
}

/** Serbest yorum kutusu: metin ipucu kullanıcı seçiminden önce gelir (yapıştırılan metin asıl sinyaldir). */
export function resolveReplyModule(inbound: string, selected: SocialModule | null): SocialModule {
  return detectReplyModule(inbound) ?? selected ?? "AI_TEZGAH";
}

/**
 * Gelen kutu satırı: operatörün o satır için seçtiği modül önceliklidir.
 * Seçim yoksa metinden tahmin, o da yoksa mevcut satır değeri.
 */
export function resolveInboundReplyModule(input: {
  selected: SocialModule | null;
  stored: SocialModule | null;
  inbound: string;
}): SocialModule {
  return (
    input.selected ??
    detectReplyModule(input.inbound) ??
    input.stored ??
    "AI_TEZGAH"
  );
}

export function composeSocialReply(input: {
  inbound: string;
  module: SocialModule;
}): { draft: string; module: SocialModule; targetUrl: string } {
  const inbound = input.inbound.trim();
  const targetUrl = SOCIAL_MODULE_LINKS[input.module];
  const label = SOCIAL_MODULE_LABELS[input.module];
  const asksPrice = /fiyat|ücret|ucret|ne kadar|tutar/i.test(inbound);
  const asksGuarantee = /kesin|garanti|onaylanır|çıkar mı|cikar mi/i.test(inbound);
  const priceLine = asksPrice ? "Güncel tutar bu taslakta yoktur; sayfada durur." : "";
  const guaranteeLine = asksGuarantee ? "Ölçülmemiş sonuç veya kurum kararı burada yazılmaz." : "";
  const draft = [
    `Yorumun için ${label} sayfasını bırakıyorum.`,
    priceLine,
    guaranteeLine,
    `İlgili sayfa: ${targetUrl}`,
  ]
    .filter((line) => line.length > 0)
    .join("\n");
  if (!socialCopyIsHonest(draft) || !draft.includes(targetUrl)) {
    throw new Error("Yanıt şablonu marka kuralını bozuyor.");
  }
  return { draft, module: input.module, targetUrl };
}

export function acceptModelReply(module: SocialModule, raw: string): string | null {
  const draft = raw.trim();
  const targetUrl = SOCIAL_MODULE_LINKS[module];
  if (draft.length < 20 || draft.length > 1200) {
    return null;
  }
  if (!draft.includes(targetUrl) || !socialCopyIsHonest(draft)) {
    return null;
  }
  return draft;
}

/**
 * L1 kapısı sayı ister: yanıt metni **ve** güven. Model düz metin de dönebilir
 * (geriye uyum) — o zaman güven `null` olur ve karar tablosu L2'ye düşürür.
 * `confidence` 0–1 veya 0–100 kabul edilir; 0–100 tam sayıya indirgenir.
 */
export function acceptModelReplyPayload(
  module: SocialModule,
  raw: string,
): { draft: string; confidence: number | null } | null {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/u, "").trim();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(trimmed) as unknown;
  } catch {
    // Düz metin yanıtı: metin kapısından geçerse kabul, güven yok.
    const plain = acceptModelReply(module, trimmed);
    return plain ? { draft: plain, confidence: null } : null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const row = parsed as Record<string, unknown>;
  const candidate = typeof row.reply === "string" ? row.reply.trim() : "";
  const draft = acceptModelReply(module, candidate);
  if (!draft) {
    return null;
  }
  return { draft, confidence: normalizeConfidence(row.confidence) };
}

/** 0–1 veya 0–100 → 0–100 tam sayı. Geçersizse `null` (fail-closed: L2). */
function normalizeConfidence(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return null;
  }
  if (raw >= 0 && raw <= 1) {
    return Math.round(raw * 100);
  }
  if (raw >= 0 && raw <= 100) {
    return Math.round(raw);
  }
  return null;
}

export function socialConnectionCards(
  report: SocialKeyReport,
  health?: SocialConnectionHealth | null,
  switches?: SocialSwitches | null,
  tokens?: (SocialTokenDates & { linkedinOrganizationId?: string | null }) | null,
): SocialConnectionCard[] {
  const linkedinExtra =
    report.linkedinClientPresent && report.linkedinMissing.includes("LINKEDIN_ACCESS_TOKEN")
      ? "LINKEDIN_CLIENT_ID yayın jetonu değildir."
      : "";
  const xExtra =
    report.xBearerPresent && report.xMissing.length > 0
      ? "X_BEARER_TOKEN okuma içindir; yayın OAuth 1.0a ister."
      : "";
  const metaMissing = unique([...report.facebookMissing, ...report.instagramMissing]);
  const metaExtras: string[] = [];
  if (report.metaAdsPresent && metaMissing.length > 0) {
    metaExtras.push(
      "META_ADS_ACCESS_TOKEN organik sayfa anahtarı değildir. Yayın denemesinde Graph sayfa listesi sorulur.",
    );
  }
  if (!report.metaAppSecretPresent) {
    metaExtras.push("META_APP_SECRET yok — jeton bağlama kanıtı gönderilmiyor.");
  }
  const metaExtra = metaExtras.join(" ");
  const switchOf = (channel: SocialSwitchChannel): { enabled: boolean; source: "database" | "env" } => ({
    enabled: switches?.channels[channel] ?? true,
    source: switches?.source ?? "env",
  });
  const countdownOf = (raw: string | null | undefined): SocialTokenCountdown | null =>
    socialTokenCountdown(raw);
  const cards = [
    card("linkedin", "LinkedIn", report.linkedinMissing, linkedinExtra, health?.linkedin, switchOf("LINKEDIN"), countdownOf(tokens?.linkedinTokenExpiresAt)),
    card("meta", "Meta", metaMissing, metaExtra, health?.meta, switchOf("META"), countdownOf(tokens?.metaPageAccessTokenExpiresAt)),
    card("x", "X", report.xMissing, xExtra, health?.x, switchOf("X"), countdownOf(tokens?.xAccessTokenLastRotatedAt)),
    card(
      "gemini",
      SOCIAL_SWITCH_LABELS.GEMINI,
      report.geminiPresent ? [] : ["GEMINI_API_KEY"],
      "",
      undefined,
      switchOf("GEMINI"),
    ),
  ];
  // Hedef şeffaflığı: LinkedIn yayınları kişisel profil değil organizasyon
  // sayfasına gider — kart bunu maskeli kimlikle açıkça yazar.
  const linkedinCard = cards[0];
  const orgRaw = tokens?.linkedinOrganizationId?.trim() ?? "";
  if (linkedinCard && orgRaw) {
    const digits = orgRaw.replace(/^urn:li:organization:/u, "").replace(/\D/gu, "");
    const tail = digits.slice(-4) || orgRaw.slice(-4);
    linkedinCard.detail = `Hedef: LinkedIn organizasyon sayfası (…${tail}). ${linkedinCard.detail}`;
  } else if (linkedinCard) {
    linkedinCard.detail = `Hedef: LinkedIn organizasyon sayfası. ${linkedinCard.detail}`;
  }
  return cards;
}

/** Panel şalter yaması görünümü. Jeton yok; yalnız bayrak ve eşik. */
export function socialSwitchView(switches: SocialSwitches): SocialSwitchView {
  return {
    autopublishEnabled: switches.autopublishEnabled,
    linkedinEnabled: switches.channels.LINKEDIN,
    metaEnabled: switches.channels.META,
    xEnabled: switches.channels.X,
    geminiAutoReplyEnabled: switches.channels.GEMINI,
    autoReplyConfidenceFloor: switches.autoReplyConfidenceFloor,
    specialDaysEnabled: switches.specialDaysEnabled,
    source: switches.source,
  };
}

export function validateSocialEdit(input: unknown): { ok: true; value: SocialEdit } | { ok: false; reason: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, reason: "Taslak gövdesi yok." };
  }
  const row = input as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (id.length < 8 || id.length > 40) {
    return { ok: false, reason: "Taslak kimliği yok." };
  }
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (title.length < 2 || title.length > 180) {
    return { ok: false, reason: "Başlık 2–180 karakter olmalı." };
  }
  const body = typeof row.body === "string" ? row.body.trim() : "";
  if (body.length < 2 || body.length > 5000) {
    return { ok: false, reason: "Metin 2–5000 karakter olmalı." };
  }
  if (!socialCopyIsHonest(`${title}\n${body}`)) {
    return { ok: false, reason: "Metin ölçülmemiş sonuç vaadi taşıyor." };
  }
  const targetUrl = typeof row.targetUrl === "string" ? row.targetUrl.trim() : "";
  if (!isYetkinHttpsUrl(targetUrl)) {
    return { ok: false, reason: "Hedef link https://yetkin.ai olmalı." };
  }
  const imagePrompt = typeof row.imagePrompt === "string" ? row.imagePrompt.trim().slice(0, 500) : "";
  const imageRaw = typeof row.imageUrl === "string" ? row.imageUrl.trim() : "";
  if (imageRaw && !isPublicHttpsUrl(imageRaw)) {
    return { ok: false, reason: "Görsel linki https olmalı." };
  }
  return {
    ok: true,
    value: {
      id,
      title,
      body,
      imageUrl: imageRaw || null,
      imagePrompt,
      targetUrl,
    },
  };
}

export const SOCIAL_SCHEDULE_MAX_AHEAD_MS = 90 * 24 * 60 * 60 * 1000;

export function validateSocialSchedule(
  input: unknown,
  now: Date = new Date(),
): { ok: true; value: SocialScheduleEdit } | { ok: false; reason: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, reason: "Zamanlama gövdesi yok." };
  }
  const row = input as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (id.length < 8 || id.length > 40) {
    return { ok: false, reason: "Taslak kimliği yok." };
  }
  const raw = typeof row.scheduledAt === "string" ? row.scheduledAt.trim() : "";
  if (!raw) {
    return { ok: false, reason: "Zamanlama tarihi yok." };
  }
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) {
    return { ok: false, reason: "Zamanlama tarihi geçersiz." };
  }
  // Geçmiş tarih "hemen yayınla" gizli kapısıdır; otonom iş 10 dk içinde alır.
  if (parsed <= now.getTime()) {
    return { ok: false, reason: "Zamanlama gelecekte olmalı. Hemen yayın için «Onayla ve Yayınla»." };
  }
  if (parsed > now.getTime() + SOCIAL_SCHEDULE_MAX_AHEAD_MS) {
    return { ok: false, reason: "Zamanlama en fazla 90 gün sonrası olabilir." };
  }
  return {
    ok: true,
    value: {
      id,
      scheduledAt: new Date(parsed).toISOString(),
    },
  };
}

function card(
  id: SocialConnectionCard["id"],
  label: string,
  missing: string[],
  extra: string,
  health?: SocialConnectionHealthStatus,
  liveSwitch?: { enabled: boolean; source: "database" | "env" },
  countdown?: SocialTokenCountdown | null,
): SocialConnectionCard {
  const tokenExpiresAt = countdown?.tokenExpiresAt ?? null;
  const daysRemaining = countdown?.daysRemaining ?? null;
  const offlineLine = liveSwitch && !liveSwitch.enabled ? "Şalter kapalı — bu kanala yayın yapılmaz." : "";
  const withOffline = (detail: string): string => {
    const parts = [detail, offlineLine].filter((part) => part.length > 0);
    return parts.join(" ");
  };
  if (missing.length > 0) {
    const base = `Eksik: ${missing.join(", ")}.`;
    return {
      id,
      label,
      state: "missing",
      detail: withOffline(extra ? `${base} ${extra}` : base),
      enabled: liveSwitch?.enabled ?? true,
      switchSource: liveSwitch?.source ?? "env",
      tokenExpiresAt,
      daysRemaining,
    };
  }
  if (health && health.ok === false) {
    return {
      id,
      label,
      state: "blocked",
      detail: withOffline(health.reason),
      enabled: liveSwitch?.enabled ?? true,
      switchSource: liveSwitch?.source ?? "env",
      tokenExpiresAt,
      daysRemaining,
    };
  }
  // Anahtarlar duruyor ama canlı denetim yapılmadıysa kart bunu gizlemez:
  // şalter kapalıyken health isteği atılmaz (cache'ten yeşil basılmaz).
  const skippedLine =
    health && health.ok === null && health.reason === "skipped_disabled"
      ? "Canlı denetim atlandı — şalter kapalıyken health isteği yapılmaz."
      : "";
  // `ok: true` yanında uyarı notu taşınabilir (ör. Instagram işletme hesabı bağlı değil).
  const noteLine = health && health.ok === true && health.note ? health.note : "";
  const base = "Yayın anahtarları duruyor.";
  return {
    id,
    label,
    state: "connected",
    detail: withOffline(
      [extra ? `${base} ${extra}` : base, noteLine, skippedLine].filter((part) => part.length > 0).join(" "),
    ),
    enabled: liveSwitch?.enabled ?? true,
    switchSource: liveSwitch?.source ?? "env",
    tokenExpiresAt,
    daysRemaining,
  };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function assertDraftShape(draft: SocialDraft): void {
  if (!draft.body.includes(draft.targetUrl)) {
    throw new Error(`${draft.module} ${draft.platform} linki yok.`);
  }
  if (!socialCopyIsHonest(`${draft.title}\n${draft.body}`)) {
    throw new Error(`${draft.module} ${draft.platform} vaat sınırı.`);
  }
  const issue = publishTextIssue(draft.platform, draft.body);
  if (issue) {
    throw new Error(`${draft.module} ${draft.platform}: ${issue}`);
  }
}
