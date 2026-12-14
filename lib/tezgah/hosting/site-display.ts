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

/** Bu eşiğin altında (dahil) kalan gün uyarı rozeti gösterilir. */
export const HOSTED_SITE_EXPIRY_WARN_DAYS = 7;

/**
 * Abonelik bitişine kalan tam gün (yukarı yuvarlanır).
 * Yok / bozuk / süresiz → `null`. Bittiğinde 0 veya negatif.
 */
export function hostedSubscriptionDaysRemaining(
  iso: string | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  if (!iso) {
    return null;
  }
  const end = Date.parse(iso);
  if (Number.isNaN(end)) {
    return null;
  }
  if (new Date(end).getUTCFullYear() >= HOSTED_SITE_INDEFINITE_END_YEAR) {
    return null;
  }
  return Math.ceil((end - nowMs) / 86_400_000);
}

/** Kalan gün ≤ uyarı eşiği ve abonelik henüz bitmemişse erken uyarı. */
export function hostedSubscriptionExpiryUrgent(
  iso: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  const days = hostedSubscriptionDaysRemaining(iso, nowMs);
  return days != null && days >= 0 && days <= HOSTED_SITE_EXPIRY_WARN_DAYS;
}
