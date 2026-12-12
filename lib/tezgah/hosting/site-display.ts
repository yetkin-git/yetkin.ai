/**
 * Hosted Sites arayüz etiketleri — saf biçimlendirme (DB/ağ yok).
 * Admin muafiyeti uzak bitiş (yıl ≥ 9999) ve yüksek revizyon sayacı yazar;
 * kullanıcıya ham sentinel yerine sade etiket gösterilir.
 */

/** Bu eşiğin üstü (dahil) «Sınırsız» sayılır; paket tavanları bunun çok altındadır. */
export const HOSTED_SITE_UNLIMITED_REVISION_THRESHOLD = 1000;

/** Bitiş yılı bu değere ulaşınca veya aşınca «Süresiz» gösterilir. */
export const HOSTED_SITE_INDEFINITE_END_YEAR = 9999;

export const HOSTED_SITE_UNLIMITED_REVISION_LABEL = "Sınırsız" as const;
export const HOSTED_SITE_INDEFINITE_END_LABEL = "Süresiz" as const;

/**
 * Kalan sohbet revizyonu. `null`/`undefined` veya eşiğin üstü → «Sınırsız»;
 * aksi halde düz sayı metni.
 */
export function formatHostedRevisionQuotaRemaining(remaining: number | null | undefined): string {
  if (remaining == null || remaining >= HOSTED_SITE_UNLIMITED_REVISION_THRESHOLD) {
    return HOSTED_SITE_UNLIMITED_REVISION_LABEL;
  }
  return String(remaining);
}

/**
 * Abonelik bitiş tarihi. Yoksa «—»; yıl ≥ 9999 ise «Süresiz»;
 * aksi halde tr-TR uzun tarih.
 */
export function formatHostedSubscriptionEndsAt(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  if (date.getUTCFullYear() >= HOSTED_SITE_INDEFINITE_END_YEAR) {
    return HOSTED_SITE_INDEFINITE_END_LABEL;
  }
  return date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}
