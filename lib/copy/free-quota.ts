import {
  TEZGAH_FREE_MONTHLY_CREDITS,
  TEZGAH_GUEST_DAILY_LIMIT,
} from "@/lib/tezgah/catalog";

/**
 * Kamu kota cümlesi. Rakamlar `lib/tezgah/catalog.ts` sabitlerinden okunur.
 * Misafir günlük kovadadır; ücretsiz üye aylık havuzdadır.
 * Bu cümle **metin araçları** (teklif, ürün kartı, reklam…) içindir; Web Site Analizi ve Web Site
 * Oluşturucu ayrı kurallıdır (`WEB_STARS_RULE_LINE`).
 */
export const FREE_QUOTA_PUBLIC_LINE =
  `Misafir günde ${TEZGAH_GUEST_DAILY_LIMIT} üretim; ücretsiz üye ayda ${TEZGAH_FREE_MONTHLY_CREDITS} üretim`;

/** Üyelik ekranındaki boş Tezgâh kartı. Kota cümlesi kamu standardıyla aynıdır. */
export const MEMBER_QUOTA_EMPTY_LINE =
  `${FREE_QUOTA_PUBLIC_LINE}. Pro, 30 günlük erişim paketidir.`;

/**
 * Ana sayfa "Öne Çıkan Araçlar" kartının altındaki **gerçek kural**.
 * Genel Tezgâh kotası (`FREE_QUOTA_PUBLIC_LINE`) bu iki araç için geçerli değildir.
 */
export const WEB_STARS_RULE_LINE =
  "Web site analizi hesap ve alan adı başına 1 kez ücretsizdir. Basit site önizlemesi ücretsizdir; Standart ve Kurumsal paketler satın almayla açılır.";

/** `/tetkik` kamu sayfasındaki çift kilit özeti. Sınır aşılınca çıkış yolu tekil üretim kredisidir. */
export const TETKIK_FREE_RULE_LINE =
  "Ücretsiz hak: hesap başına ömür boyu 1 analiz, alan adı başına 1 kez. Sonrası tekil üretim kredisiyle sürer.";
