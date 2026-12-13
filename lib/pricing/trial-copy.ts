/**
 * E-Ticaret 30 gün denemesi — tek doğruluk kaynağı (B-05).
 *
 * Aynı teklif dört yüzeyde dört farklı tonda yazılıyordu: vitrin kartı, lisans
 * ekranı, fiyat sayfası ve rehber. Dürüstlük iddiası olan bir üründe tutarsız
 * cümle, "hangisi doğru" tereddüdü üretir — özellikle 1.490 TL/ay otomatik
 * yenileme varken bu tereddüt pahalıdır.
 *
 * Kural:
 * - Tutar burada **uydurulmaz**. Doğrulama bedeli `COMMERCE_TRIAL_VERIFY_MINOR`
 *   sabitinden, yenileme tutarı canlı katalog satırından gelir.
 * - Dil sözleşmesi **sen** aksıdır (`verify:sen-axis` bu dosyayı da tarar).
 * - "1 TL" yalnız buradaki `verifyLabel` üzerinden basılır; elle yazılmaz.
 */

import { COMMERCE_PLANS } from "@/lib/commerce/plan-gates";
import { COMMERCE_TRIAL_VERIFY_MINOR } from "@/lib/commerce/subscription-lifecycle";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { formatMinor, formatMinorCompact } from "@/lib/kernel/money/format";

/** Deneme süresi. Tek yerde: 30 gün. */
export const TRIAL_PERIOD_DAYS = 30;

/** Bugün çekilen sembolik kart doğrulama bedeli (1,00 TL). Katalog fiyatı değildir. */
export const TRIAL_VERIFY_AMOUNT_LABEL = formatMinor(COMMERCE_TRIAL_VERIFY_MINOR, "TRY");

/** @deprecated Yeni kod `TRIAL_VERIFY_AMOUNT_LABEL` okur. Geriye dönük ad. */
export const TRIAL_VERIFY_LABEL = TRIAL_VERIFY_AMOUNT_LABEL;

/** Vitrin rozeti — kart üstü tek satır. */
export const TRIAL_BADGE = `İlk ${TRIAL_PERIOD_DAYS} Gün Ücretsiz` as const;

/** Kart başlığı. */
export const TRIAL_TITLE = `${TRIAL_PERIOD_DAYS} gün ücretsiz deneme` as const;

/**
 * Tek cümlelik vaat. Bugün ne çekilir, dönem içinde ne çekilmez.
 * "sen" aksı: "sen" / "dene" / "iptal et".
 */
export const TRIAL_HEADLINE =
  `İlk ${TRIAL_PERIOD_DAYS} gün ücretsiz (${TRIAL_VERIFY_LABEL} sembolik kart doğrulama)` as const;

/** Bugün çekilen tutarın açıklaması. */
export const TRIAL_VERIFY_LINE =
  `Bugün yalnız ${TRIAL_VERIFY_LABEL} kart doğrulama bedeli tahsil edilir; ${TRIAL_PERIOD_DAYS} gün boyunca aylık ücret alınmaz.` as const;

/** Rehber adımının "girdi" satırı — aynı vaat, form doldurma dilinde. */
export const TRIAL_INPUT_LINE =
  `Kart doğrulaması için sadece ${TRIAL_VERIFY_LABEL} çekilir; ${TRIAL_PERIOD_DAYS} gün boyunca başka hiçbir ücret alınmaz.` as const;

/** Lisans ekranındaki kısa etiket. */
export const TRIAL_VERIFY_FIELD_LABEL = "Bugün çekilecek tutar (kart doğrulama)" as const;

/** Yenileme alanı etiketi. */
export const TRIAL_RENEWAL_FIELD_LABEL = `${TRIAL_PERIOD_DAYS} gün sonra aylık yenileme` as const;

/**
 * Yenileme cümlesi. Tutar katalog satırından okunur; satır yoksa `null` döner ve
 * hiçbir yüzey yenileme tutarı basmaz.
 */
export function trialRenewalLine(catalogAmountMinor: number | null | undefined): string | null {
  if (catalogAmountMinor == null || !Number.isInteger(catalogAmountMinor) || catalogAmountMinor <= 0) {
    return null;
  }
  const amount = formatMinorCompact(catalogAmountMinor, SETTLEMENT_CURRENCY);
  return `${TRIAL_PERIOD_DAYS} gün sonra ${amount} / Ay otomatik yenilenir`;
}

/** İptal cümlesi. Tek tıkla, dönem sonunda; erken iptal cezası yok. */
export const TRIAL_CANCEL_LINE =
  "Dönem sonu iptali tek tıkla mağaza panelinden yapılır; erken iptal cezası yok." as const;

/**
 * Dürüstlük cümlesi. Doğrulama bedelinin bakiye olmadığını, iade taahhüdü
 * olmadığını ve denemenin kimlik başına bir kez açıldığını söyler.
 * (Rehber adımının `tip` satırı bu cümleyi taşır.)
 */
export const TRIAL_HONESTY_LINE =
  `${TRIAL_VERIFY_LABEL} kart doğrulama bedelidir. Deneme, vergi kimliği (VKN veya TCKN) başına bir kez açılır. İptal dönem sonunda işler.` as const;

/**
 * Fiyat sayfasının "Dürüstlük notu" paragrafı. Aynı vaadi bir bütün paragraf
 * olarak anlatır; VKN/TCKN hane sayısı gibi ayrıntı rehber adımında kalır.
 *
 * Sadeleştirme turu: bu paragraf artık **fiyat sayfasında basılmaz**; metin
 * `/legal/mesafeli-satis` ve `/legal/kullanim` sözleşmesine taşındı. Kamu
 * kartında tek satır `TRIAL_CARD_MICRO` durur. Sabit silinmedi: sözleşme hedefi
 * ve rehber adımı aynı cümleyi okumaya devam eder.
 */
export const TRIAL_HONESTY_NOTE =
  `E-Ticaret lisansında ilk ${TRIAL_PERIOD_DAYS} gün ücretsizdir. Bu dönemde yalnız ${TRIAL_VERIFY_LABEL} kart doğrulama bedeli tahsil edilir. Deneme, vergi kimliği (VKN veya TCKN) başına bir kez açılır. Deneme bitince aylık yenileme güncel fiyat listesinden başlar. Dönem sonu iptali mağaza panelindedir.` as const;

/**
 * Kart altı tek satır mikro-metin (Sadeleştirme turu).
 *
 * Fiyat sayfasındaki 563 karakterlik "Dürüstlük notu" kutusunun yerini alır.
 * Satın alma anında görülmesi gereken dört mali gerçeği taşır; hukuki ayrıntı
 * (deneme kimlik başına bir kez, iade taahhüdü yok, cayma istisnası) sözleşmede
 * (`/legal/mesafeli-satis`) durur. Yeni cümle eklemek yerine bu sabiti düzenle.
 */
export const TRIAL_CARD_MICRO =
  `KDV dahil · Fatura tahsilatta · İlk ${TRIAL_PERIOD_DAYS} gün ${TRIAL_VERIFY_AMOUNT_LABEL.replace(",00", "")} doğrulama (TCKN veya VKN gerekir) · Tek tıkla iptal` as const;

/**
 * Aylık plan kartındaki tek satırlık deneme notu. Kart başına bir kez basılır:
 * deneme süresi, doğrulama bedeli ve iptal. Yenileme tutarı kartın fiyat satırıdır;
 * "otomatik yenilenir" cümlesi (`trialRenewalLine`) kartta ayrıca tekrarlanmaz.
 */
export const TRIAL_PLAN_NOTE =
  `İlk ${TRIAL_PERIOD_DAYS} gün ücretsiz · ${TRIAL_VERIFY_AMOUNT_LABEL.replace(",00", "")} kart doğrulama (TCKN/VKN) · tek tıkla iptal` as const;

/** YetkinCV kartı altı tek satır: puanın nereden geldiğini söyler. */
export const YETKINCV_SCORE_MICRO = "Puanı uygulamalı test belirler." as const;

/** CTA metni. */
export const TRIAL_CTA = `${TRIAL_PERIOD_DAYS} Gün Ücretsiz Başlat (${TRIAL_VERIFY_LABEL.replace(",00", "")} Doğrulama)` as const;

/**
 * Deneme CTA'sının altındaki ücret satırı.
 * Doğrulama bedeli ve taban plan tutarı kod sabitinden okunur; cümle uydurulmaz.
 * Taban, en düşük açılış tutarıdır (`COMMERCE_PLANS`).
 */
export const TRIAL_RENEWAL_FLOOR_LINE = (() => {
  const floorMinor = COMMERCE_PLANS.reduce(
    (min, plan) => (plan.listPriceMinor < min ? plan.listPriceMinor : min),
    COMMERCE_PLANS[0]?.listPriceMinor ?? 0,
  );
  const amount = formatMinorCompact(floorMinor, SETTLEMENT_CURRENCY);
  return `İlk ${TRIAL_PERIOD_DAYS} gün ${TRIAL_VERIFY_AMOUNT_LABEL} kart doğrulaması, sonrasında ${amount}/aydan başlayan plan. Tek tıkla iptal.`;
})();

/** Tüm yüzeylerin okuyacağı paket. */
export const TRIAL_COPY = {
  periodDays: TRIAL_PERIOD_DAYS,
  badge: TRIAL_BADGE,
  title: TRIAL_TITLE,
  headline: TRIAL_HEADLINE,
  verifyLabel: TRIAL_VERIFY_LINE,
  verifyFieldLabel: TRIAL_VERIFY_FIELD_LABEL,
  renewalFieldLabel: TRIAL_RENEWAL_FIELD_LABEL,
  cancelLine: TRIAL_CANCEL_LINE,
  honestyLine: TRIAL_HONESTY_LINE,
  /** Kart/checkout altı tek satır — fiyat sayfası ve lisans ekranı aynı sabiti basar. */
  cardMicro: TRIAL_CARD_MICRO,
  cta: TRIAL_CTA,
  floorLine: TRIAL_RENEWAL_FLOOR_LINE,
} as const;
