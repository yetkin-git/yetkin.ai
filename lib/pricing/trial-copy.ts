/**
 * E-Ticaret ilk ay tanışma fiyatı — tek doğruluk kaynağı.
 *
 * Aynı teklif vitrin kartı, lisans ekranı, fiyat sayfası ve rehberde farklı
 * yazılmaz. Tutar burada uydurulmaz: ilk ay tutarı `commerceIntroAmountMinor`
 * ile tam aylık katalog/list tutarından, yenileme tutarı canlı katalog
 * satırından okunur. Dil sözleşmesi **sen** aksıdır.
 */

import {
  commerceIntroAmountMinor,
  commerceIntroDiscountPercent,
} from "@/lib/commerce/intro-pricing";
import type { CommercePlanUnit } from "@/lib/commerce/plan-gates";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { formatMinorCompact } from "@/lib/kernel/money/format";

/** İlk dönem süresi. Tek yerde: 30 gün. */
export const TRIAL_PERIOD_DAYS = 30;

/** Faz 2B-2.1 üst notu — tüm kamu yüzeyleri aynı cümleyi okur. */
export const TRIAL_INTRO_NOTE =
  "İşletme başına tek seferlik ilk ay tanışma fiyatı: Başlangıç ve Büyüme'de %90, Kurumsal'da %50 indirim; sonraki aylar liste fiyatından yenilenir." as const;

/** Vitrin rozeti — kart üstü tek satır. */
export const TRIAL_BADGE = "İlk Ay Tanışma Fiyatı" as const;

/** Kart başlığı. */
export const TRIAL_TITLE = "İlk ay tanışma fiyatı" as const;

/** Tek cümlelik vaat. */
export const TRIAL_HEADLINE =
  "İlk ay tanışma fiyatıyla başla; ikinci aydan itibaren liste fiyatıyla yenilenir" as const;

/** Uygun kullanıcı için bugün çekilen tutarın açıklaması. */
export const TRIAL_VERIFY_LINE =
  "Bugün seçtiğin planın ilk ay tanışma tutarı tahsil edilir; ikinci aydan itibaren yenileme liste fiyatından yapılır." as const;

/** Rehber adımının "girdi" satırı — aynı vaat, form doldurma dilinde. */
export const TRIAL_INPUT_LINE =
  "Ödeme onayından önce bugün çekilecek ilk ay tanışma tutarı ve ikinci aydan itibaren geçerli liste fiyatı görünür." as const;

/** Lisans ekranındaki kısa etiket. */
export const TRIAL_VERIFY_FIELD_LABEL = "Bugün çekilecek tutar" as const;

/** Yenileme alanı etiketi. */
export const TRIAL_RENEWAL_FIELD_LABEL = "2. aydan itibaren aylık yenileme" as const;

/** Plan ve liste tutarından dinamik ilk ay etiketi (`₺149` gibi). */
export function commerceIntroAmountLabel(unit: CommercePlanUnit, listPriceMinor: number): string {
  return formatMinorCompact(commerceIntroAmountMinor(unit, listPriceMinor), SETTLEMENT_CURRENCY);
}

/** Plan kartındaki indirim rozeti (`%90 ilk ay` / `%50 ilk ay`). */
export function commerceIntroDiscountLabel(unit: CommercePlanUnit): string {
  return `%${commerceIntroDiscountPercent(unit)} ilk ay`;
}

/**
 * Yenileme cümlesi. Geçerli liste/katalog tutarı verilirse basılır; tutar yoksa
 * `null` döner ve hiçbir yüzey yenileme tutarı uyduramaz.
 */
export function trialRenewalLine(catalogAmountMinor: number | null | undefined): string | null {
  if (catalogAmountMinor == null || !Number.isInteger(catalogAmountMinor) || catalogAmountMinor <= 0) {
    return null;
  }
  const amount = formatMinorCompact(catalogAmountMinor, SETTLEMENT_CURRENCY);
  return `Sonraki aylar ${amount} / ay`;
}

/** İptal cümlesi. Tek tıkla, dönem sonunda; erken iptal cezası yok. */
export const TRIAL_CANCEL_LINE =
  "Dönem sonu iptali tek tıkla mağaza panelinden yapılır; erken iptal cezası yok." as const;

/**
 * Dürüstlük cümlesi. İlk ay ödemesinin kart doğrulama ücreti değil hizmet
 * bedeli olduğunu ve hakkın kimlik başına bir kez açıldığını söyler.
 */
export const TRIAL_HONESTY_LINE =
  "İlk ay tanışma tutarı lisansın ilk ay hizmet bedelidir; kart doğrulama için ayrıca ücret alınmaz. Hak vergi kimliği (VKN veya TCKN) başına bir kez açılır. İptal dönem sonunda işler." as const;

/** Hukuk ve rehberin okuyacağı bütün paragraf. */
export const TRIAL_HONESTY_NOTE =
  `E-Ticaret lisansında ilk ay tanışma fiyatı işletme başına bir kez açılır. Bu tutar ilk ay hizmet bedelidir; kart doğrulama için ayrıca ücret alınmaz. Hak vergi kimliği (VKN veya TCKN) başına bir kez kullanılır. İkinci aydan itibaren aylık yenileme güncel fiyat listesinden başlar. Dönem sonu iptali mağaza panelindedir.` as const;

/** Kart altı tek satır mikro-metin. */
export const TRIAL_CARD_MICRO =
  "KDV dahil · Fatura tahsilatta · TCKN/VKN ile tek ilk ay hakkı · Sonraki aylar liste fiyatı · Tek tıkla iptal" as const;

/** Aylık plan kartındaki tek satırlık ilk ay notu. */
export const TRIAL_PLAN_NOTE =
  "İlk ay tanışma fiyatı · sonraki aylar liste fiyatı · TCKN/VKN · tek tıkla iptal" as const;

/** YetkinCV kartı altı tek satır: puanın nereden geldiğini söyler. */
export const YETKINCV_SCORE_MICRO = "Puanı uygulamalı test belirler." as const;

/** Genel CTA metni. Plan bilinmiyorsa kullanılır. */
export const TRIAL_CTA = "İlk Ay Tanışma Fiyatıyla Başlat" as const;

/** Plan kartının ana eylemi. */
export function commercePlanCheckoutCta(unit: CommercePlanUnit): string {
  if (unit === "starter") {
    return "Başlangıç Planını Başlat";
  }
  return unit === "growth" ? "Büyüme Planını Başlat" : "Kurumsal Planı Başlat";
}

/**
 * Genel fiyat satırı. Tutar basılmaz; plan kartı kendi katalog tutarını gösterir.
 */
export const TRIAL_RENEWAL_FLOOR_LINE =
  "İlk ay tanışma fiyatıyla başla; sonraki aylar seçtiğin planın liste fiyatından yenilenir. Tek tıkla iptal." as const;

/** Tüm yüzeylerin okuyacağı paket. */
export const TRIAL_COPY = {
  periodDays: TRIAL_PERIOD_DAYS,
  badge: TRIAL_BADGE,
  title: TRIAL_TITLE,
  headline: TRIAL_HEADLINE,
  introNote: TRIAL_INTRO_NOTE,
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
