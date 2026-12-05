import {
  TEZGAH_FREE_MONTHLY_CREDITS,
  TEZGAH_GUEST_DAILY_LIMIT,
} from "@/lib/tezgah/catalog";

/**
 * Kamu kota cümlesi. Rakamlar `lib/tezgah/catalog.ts` sabitlerinden okunur.
 * Misafir günlük kovadadır; ücretsiz üye aylık havuzdadır.
 */
export const FREE_QUOTA_PUBLIC_LINE =
  `Misafir günde ${TEZGAH_GUEST_DAILY_LIMIT} üretim; ücretsiz üye ayda ${TEZGAH_FREE_MONTHLY_CREDITS} üretim`;

/** Üyelik ekranındaki boş Tezgâh kartı. Kota cümlesi kamu standardıyla aynıdır. */
export const MEMBER_QUOTA_EMPTY_LINE =
  `${FREE_QUOTA_PUBLIC_LINE}. Pro, 30 günlük erişim paketidir.`;
