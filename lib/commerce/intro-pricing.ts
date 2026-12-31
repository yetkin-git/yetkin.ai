import type { CommercePlanUnit } from "@/lib/commerce/plan-gates";

/**
 * İlk ay tanışma fiyatı — tek saf hesap noktası.
 *
 * Baz fiyat `COMMERCE_PLANS` veya canlı katalog satırıdır; bu modül yalnız
 * yüzdeyi uygular. Sunucu checkout tutarı buradan hesaplanır, kamu yüzeyleri
 * de aynı yardımcıyı okur. Şema veya migration gerekmez.
 */

/** İlk ayda liste fiyatının ödenecek yüzdesi. İndirim: %90 / %90 / %50. */
export const COMMERCE_INTRO_FIRST_MONTH_PERCENT: Readonly<Record<CommercePlanUnit, number>> = {
  starter: 10,
  growth: 10,
  scale: 50,
};

/** Kartlarda basılan indirim yüzdesi. */
export const COMMERCE_INTRO_DISCOUNT_PERCENT: Readonly<Record<CommercePlanUnit, number>> = {
  starter: 90,
  growth: 90,
  scale: 50,
};

export function commerceIntroFirstMonthPercent(unit: CommercePlanUnit): number {
  return COMMERCE_INTRO_FIRST_MONTH_PERCENT[unit];
}

export function commerceIntroDiscountPercent(unit: CommercePlanUnit): number {
  return COMMERCE_INTRO_DISCOUNT_PERCENT[unit];
}

/**
 * İlk ay tanışma tutarı (kuruş). Yuvarlama yalnız burada:
 * `Math.round((listPriceMinor * percent) / 100)`.
 */
export function commerceIntroAmountMinor(unit: CommercePlanUnit, listPriceMinor: number): number {
  if (!Number.isInteger(listPriceMinor) || listPriceMinor <= 0) {
    throw new Error("İlk ay tanışma fiyatı için geçerli liste tutarı gerekli.");
  }
  return Math.round((listPriceMinor * commerceIntroFirstMonthPercent(unit)) / 100);
}

/** Sipariş tutarı, verilen yenileme/liste tutarının ilk ay tanışma karşılığı mı. */
export function commerceOrderMatchesIntroPrice(input: {
  unit: CommercePlanUnit;
  listPriceMinor: number;
  amountMinor: number;
}): boolean {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    return false;
  }
  if (!Number.isInteger(input.listPriceMinor) || input.listPriceMinor <= 0) {
    return false;
  }
  return input.amountMinor === commerceIntroAmountMinor(input.unit, input.listPriceMinor);
}
