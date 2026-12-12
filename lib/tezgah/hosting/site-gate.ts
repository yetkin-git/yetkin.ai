/**
 * Barındırılan site — saf kurallar (DB, ağ ve zaman kaynağı yok).
 *
 * Kamu yayın kapısı tek yerde: `isHostedSiteLive`. Sayfa (`/v/[slug]`) ve
 * kenar (özel alan adı) aynı fonksiyonu kullanır. Para ve defter yoktur.
 */

export const HOSTED_SITE_TIERS = ["basit", "standart", "kurumsal"] as const;
export type HostedSiteTier = (typeof HOSTED_SITE_TIERS)[number];

export const HOSTED_SITE_STATUSES = ["draft", "active", "suspended"] as const;
export type HostedSiteStatus = (typeof HOSTED_SITE_STATUSES)[number];

export const HOSTED_SITE_TOOL_KEYS = ["dukkan", "mobil"] as const;
export type HostedSiteToolKey = (typeof HOSTED_SITE_TOOL_KEYS)[number];

/** Yayın HTML'i üst sınırı (bayt). Arşiv çıktısı sınırıyla aynı mertebe. */
export const HOSTED_SITE_HTML_MAX_BYTES = 400_000;

/** Bir hesabın açabileceği en çok site; adres işgalini (slug squatting) keser. */
export const HOSTED_SITE_MAX_PER_USER = 10;

/** Veritabanı CHECK ifadesiyle aynı: küçük harf, rakam, tek tire; ≥3, ≤48. */
export const HOSTED_SITE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const HOSTED_SITE_SLUG_MIN = 3;
export const HOSTED_SITE_SLUG_MAX = 48;

/** `/v/<slug>` kökünde başka rotayla çakışan veya yanıltıcı adresler. */
const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "www",
  "api",
  "admin",
  "app",
  "login",
  "register",
  "panel",
  "tezgah",
  "kasa",
  "legal",
  "yetkin",
  "yetkinai",
  "destek",
  "support",
  "mail",
  "static",
  "assets",
]);

export function isHostedSiteSlug(value: string): boolean {
  return (
    value.length >= HOSTED_SITE_SLUG_MIN &&
    value.length <= HOSTED_SITE_SLUG_MAX &&
    HOSTED_SITE_SLUG_RE.test(value)
  );
}

export function isReservedHostedSiteSlug(value: string): boolean {
  return RESERVED_SLUGS.has(value);
}

export type HostedSiteLiveInput = {
  status: string;
  publishedHtml: string | null;
  subscriptionEndsAt: Date | null;
};

/**
 * Yayında mı? Yalnız `status === "active"`, dolu `publishedHtml` ve
 * `subscriptionEndsAt > now`. Bitiş anının kendisi yayında **değildir**.
 */
export function isHostedSiteLive(site: HostedSiteLiveInput, now: Date = new Date()): boolean {
  return (
    site.status === "active" &&
    typeof site.publishedHtml === "string" &&
    site.publishedHtml.length > 0 &&
    site.subscriptionEndsAt !== null &&
    site.subscriptionEndsAt.getTime() > now.getTime()
  );
}
