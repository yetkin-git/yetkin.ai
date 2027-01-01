import "server-only";

import { unstable_cache } from "next/cache";
import { toAmountMinor, type AmountMinor } from "@/lib/kernel/money/amount-minor";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { formatMinorCompact } from "@/lib/kernel/money/format";
import { isPrismaUnavailableError } from "@/lib/kernel/db-errors";
import { createPrismaPriceCatalogStore } from "@/lib/kernel/pricing/prisma-catalog-store";
import {
  PRICING_VITRINE_CACHE_TAG,
  PRICING_VITRINE_REVALIDATE_SECONDS,
  type PriceCatalogEntryKey,
  type PriceCatalogEntrySnapshot,
} from "@/lib/kernel/pricing/catalog";
import {
  TRIAL_CANCEL_LINE,
  TRIAL_HEADLINE,
  TRIAL_HONESTY_LINE,
  TRIAL_INTRO_NOTE,
  TRIAL_VERIFY_LINE,
  trialRenewalLine,
} from "@/lib/pricing/trial-copy";
import {
  commerceIntroAmountMinor,
  commerceIntroDiscountPercent,
} from "@/lib/commerce/intro-pricing";
import { PUBLIC_GRANT_PROGRAM_LIST } from "@/lib/copy/grant-programs";
import { FREE_QUOTA_PUBLIC_LINE } from "@/lib/copy/free-quota";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { COMMERCE_PLANS } from "@/lib/commerce/os-rules";
import { resolveCommercePlanOffer } from "@/lib/commerce/plan-offer";
import { COMMERCE_MONTHLY_MODULE } from "@/lib/commerce/subscription";
import {
  TEZGAH_CREDIT_PACK_SIZE,
  TEZGAH_FREE_MONTHLY_CREDITS,
  TEZGAH_PATH,
  TEZGAH_PRO_MONTHLY_CREDITS,
} from "@/lib/tezgah/catalog";
import {
  HIBE_DOSSIER_PRIMARY_MODULE,
  HIBE_DOSSIER_PRIMARY_UNIT,
  readHibeCatalogAmount,
  readTezgahPackAmount,
  resolveHibeDossierPrice,
  TEZGAH_CREDIT_UNIT,
  TEZGAH_GRANT_UNIT,
  TEZGAH_PRO_MODULE,
  TEZGAH_PRO_PERIOD_LABEL,
} from "@/lib/tezgah/paid-lane";
import {
  commerceMonthlyShowcase,
  PUBLIC_FREE_EVALUATION_LABEL,
  PUBLIC_KURUMSAL_QUOTE_LABEL,
  type PriceHonesty,
} from "@/lib/pricing/showcase-price";
import { loadKurumsalOfferPricesUncached } from "@/lib/sales/kurumsal-offers";
import { KURUMSAL_SCREENING_MODULE, KURUMSAL_SCREENING_UNIT } from "@/lib/sales/kurumsal-screening";
import {
  HOSTED_SITE_PERIOD_DAYS,
  HOSTED_SITE_PLANS,
} from "@/lib/tezgah/hosting/plans";
import { HOSTED_SITE_TIERS } from "@/lib/tezgah/hosting/site-gate";

export type PublicVitrineItem = {
  id: string;
  code: string;
  title: string;
  summary: string;
  /** Vitrin kartında madde madde basılır. Yoksa özet cümlelere bölünür. */
  lines?: readonly string[];
  /** Aylık aboneliğin yenileme cümlesi. İlk ay teklifinden bağımsızdır; ücretli planlarda da görünür. */
  renewalLabel?: string | null;
  /** Uygun işletmede bugün çekilecek ilk ay tanışma tutarı (kuruş). */
  introAmountMinor?: AmountMinor | null;
  /** İlk ay indirimi: Başlangıç/Büyüme 90, Kurumsal 50. */
  introDiscountPercent?: number | null;
  /** İkinci aydan itibaren tam liste/katalog tutarı (kuruş). */
  renewalAmountMinor?: AmountMinor | null;
  /** Vitrinde büyük basılan ilk ay tutarı (`₺149` gibi). */
  introPriceLabel?: string | null;
  /**
   * Satın alma kararı. Kart başlığının hemen altında, fiyatın üstünde basılır.
   * Kapsam maddelerinden ayrıdır: kota, deneme, yenileme ve erişim burada durur.
   */
  facts?: readonly string[];
  href: string | null;
  honesty: PriceHonesty;
  amountMinor: AmountMinor | null;
  priceLabel: string;
  statusLabel: string;
  /**
   * İlk ay tanışma teklifi. E-Ticaret kartlarında doludur: müşteri indirimli ilk
   * ay tutarını, ikinci aydan itibaren tam yenileme tutarını ve tek tıkla dönem
   * sonu iptal hakkını görür. Tutar katalog/liste satırından hesaplanır; uydurulmaz.
   */
  trial?: {
    headline: string;
    verifyLabel: string;
    renewalLabel: string | null;
    cancelLine: string;
  };
};

/**
 * İlk ekran fiyat çapası. Tutarlar canlı katalogdan çözülmüş plandan okunur;
 * satır yoksa açılış/yedek tutar kamuya fiyat gibi basılmaz.
 */
export function commerceStarterPriceAnchorLine(
  plan: Pick<PublicVitrineItem, "honesty" | "introPriceLabel" | "renewalAmountMinor"> | null | undefined,
): string | null {
  const renewal = plan?.renewalAmountMinor;
  if (plan?.honesty !== "live" || !plan.introPriceLabel || renewal == null || renewal <= 0) {
    return null;
  }
  return `Başlangıç: ilk ay ${plan.introPriceLabel}, sonrasında ayda ${formatMinorCompact(renewal, SETTLEMENT_CURRENCY)} (KDV dahil).`;
}

export type PublicPricingVitrine = {
  freeStart: PublicVitrineItem;
  tezgahPro: PublicVitrineItem;
  tezgahCreditPack: PublicVitrineItem;
  commerce: PublicVitrineItem;
  /** Başlangıç, Büyüme, E-Ticaret Kurumsal. Tutar katalog satırı; satır yoksa plan açılış tutarı. */
  commercePlans: readonly PublicVitrineItem[];
  grantDossier: PublicVitrineItem;
  /**
   * YetkinHibe Ajans / Danışman paketi (`hibe/agency`).
   * Canlıysa tutar katalogdan; checkout paneldedir (`/panel/hibe?mod=agency`).
   * Satır yoksa/pasifse `planned` — vitrin kartı basılmaz.
   */
  grantAgency: PublicVitrineItem;
  yetkinCv: PublicVitrineItem;
  kurumsal: PublicVitrineItem;
  /** `tezgah/hosted-basit|standart|kurumsal`. Satır yoksa `planned`. */
  hostedPlans: readonly PublicVitrineItem[];
};

const ZERO = toAmountMinor(0);

const PUBLIC_VITRINE_CATALOG_KEYS: readonly PriceCatalogEntryKey[] = [
  { moduleKey: TEZGAH_PRO_MODULE, unitKey: "pro" },
  { moduleKey: TEZGAH_PRO_MODULE, unitKey: TEZGAH_CREDIT_UNIT },
  { moduleKey: TEZGAH_PRO_MODULE, unitKey: TEZGAH_GRANT_UNIT },
  { moduleKey: COMMERCE_MONTHLY_MODULE, unitKey: "monthly" },
  { moduleKey: COMMERCE_MONTHLY_MODULE, unitKey: "starter" },
  { moduleKey: COMMERCE_MONTHLY_MODULE, unitKey: "growth" },
  { moduleKey: COMMERCE_MONTHLY_MODULE, unitKey: "scale" },
  { moduleKey: HIBE_DOSSIER_PRIMARY_MODULE, unitKey: HIBE_DOSSIER_PRIMARY_UNIT },
  { moduleKey: HIBE_DOSSIER_PRIMARY_MODULE, unitKey: "agency" },
  { moduleKey: "career", unitKey: "yetkincv-exam" },
  { moduleKey: KURUMSAL_SCREENING_MODULE, unitKey: KURUMSAL_SCREENING_UNIT },
  ...HOSTED_SITE_TIERS.map((tier) => ({
    moduleKey: TEZGAH_PRO_MODULE,
    unitKey: HOSTED_SITE_PLANS[tier].unitKey,
  })),
];

function pricingVitrineKey(moduleKey: string, unitKey: string): string {
  return `${moduleKey}:${unitKey}`;
}

function catalogItem(input: {
  id: string;
  code: string;
  title: string;
  summary: string;
  lines?: readonly string[];
  href: string | null;
  entry: { amountMinor: AmountMinor; isActive: boolean } | null;
  /** Aylık **yenilenen** ürün mü (E-Ticaret lisansı). Tezgâh Pro `false`. */
  monthly?: boolean;
  /** Aylık yenilenmeyen ama dönemi adlandırılan ürün (Tezgâh Pro). */
  periodLabel?: string;
}): PublicVitrineItem {
  const price = commerceMonthlyShowcase(input.entry);
  const live = price.honesty === "live";
  if (live && input.monthly) {
    return {
      id: input.id,
      code: input.code,
      title: input.title,
      summary: input.summary,
      lines: input.lines,
      href: input.href,
      honesty: price.honesty,
      amountMinor: price.amountMinor,
      priceLabel: `${price.label} / Ay`,
      statusLabel: "Aylık",
    };
  }
  if (live && input.periodLabel) {
    return {
      id: input.id,
      code: input.code,
      title: input.title,
      summary: input.summary,
      lines: input.lines,
      href: input.href,
      honesty: price.honesty,
      amountMinor: price.amountMinor,
      priceLabel: `${price.label} / ${input.periodLabel}`,
      statusLabel: input.periodLabel,
    };
  }
  return {
    id: input.id,
    code: input.code,
    title: input.title,
    summary: input.summary,
    lines: input.lines,
    href: live ? input.href : null,
    honesty: price.honesty,
    amountMinor: price.amountMinor,
    priceLabel: price.label,
    statusLabel: live ? "Liste" : price.label,
  };
}

/**
 * Kamu fiyat vitrini. Kurs kartı basılmaz.
 * Tutarlar `PriceCatalogEntry` satırından okunur. Satır yoksa tutar uydurulmaz.
 *
 * Faz 3 / tedavi §1: gövde istek başına ~13 katalog okuması yapıyordu; artık
 * `unstable_cache` (900 sn, `pricing-vitrine` etiketi) arkasında. Etiket
 * Super Admin katalog PATCH'iyle `revalidateTag` üzerinden anında düşer.
 * Faz 2B-2 / canlı log §6: cache yenilemesi bile serverless `max: 1` havuzunda
 * 13 paralel SELECT açmaz; aktif satırlar tek `findMany` ile alınır ve ürün
 * çözücüleri bu anlık görüntüden beslenir.
 */
async function buildPublicPricingVitrine(
  rows: readonly PriceCatalogEntrySnapshot[],
): Promise<PublicPricingVitrine> {
  const entries = new Map<string, PriceCatalogEntrySnapshot>();
  for (const row of rows) {
    entries.set(pricingVitrineKey(row.moduleKey, row.unitKey), row);
  }
  const entry = (moduleKey: string, unitKey: string): PriceCatalogEntrySnapshot | null =>
    entries.get(pricingVitrineKey(moduleKey, unitKey)) ?? null;
  const batchedCatalog = {
    async findActiveEntry(moduleKey: string, unitKey: string) {
      return entry(moduleKey, unitKey);
    },
  };
  const catalogAmount = async (moduleKey: string, unitKey: string): Promise<number | null> => {
    const row = entry(moduleKey, unitKey);
    if (!row || row.unitType !== "MINOR" || row.currencyCode !== "TRY" || row.amountMinor <= 0) {
      return null;
    }
    return row.amountMinor;
  };
  /**
   * B6: hibe dosyası **tek** çözücüden okunur (`resolveHibeDossierPrice`:
   * `hibe/dossier` birincil, `tezgah/grant-dossier` yedek). Kasa aynı fonksiyonu
   * çağırır; iki yüzey farklı satır görmez. Buradaki okuma artık DB'ye inmez;
   * yukarıdaki tek katalog anlık görüntüsünü kullanır.
   */
  const tezgahPro = entry(TEZGAH_PRO_MODULE, "pro");
  const creditPackAmount = await readTezgahPackAmount(catalogAmount);
  const commerceEntry = entry(COMMERCE_MONTHLY_MODULE, "monthly");
  const grantDossierPrice = await resolveHibeDossierPrice(catalogAmount);
  const grantAgencyAmount = await readHibeCatalogAmount("agency", catalogAmount);
  const yetkinCvPublicationEntry = entry("career", "yetkincv-exam");
  const starterOffer = await resolveCommercePlanOffer(batchedCatalog, "starter");
  const growthOffer = await resolveCommercePlanOffer(batchedCatalog, "growth");
  const scaleOffer = await resolveCommercePlanOffer(batchedCatalog, "scale");
  const kurumsalOffers = await loadKurumsalOfferPricesUncached(batchedCatalog);
  const hostedEntries = {
    basit: entry(TEZGAH_PRO_MODULE, HOSTED_SITE_PLANS.basit.unitKey),
    standart: entry(TEZGAH_PRO_MODULE, HOSTED_SITE_PLANS.standart.unitKey),
    kurumsal: entry(TEZGAH_PRO_MODULE, HOSTED_SITE_PLANS.kurumsal.unitKey),
  } as const;
  const hostedPlans: PublicVitrineItem[] = HOSTED_SITE_TIERS.map((tier) => {
    const plan = HOSTED_SITE_PLANS[tier];
    const entry = hostedEntries[tier];
    return {
      ...catalogItem({
        id: `tezgah:${plan.unitKey}`,
        code: `YAYIN-${tier.toUpperCase()}`,
        title: plan.label,
        summary: `Canlı yayın ${HOSTED_SITE_PERIOD_DAYS} gün. Tezgâh Pro ve üretim kredisi bu paketi açmaz.`,
        lines: [...plan.features, `Tek seferlik ${HOSTED_SITE_PERIOD_DAYS} gün · otomatik yenileme yok`],
        href: "/tezgah?tool=dukkan",
        entry,
        periodLabel: `${HOSTED_SITE_PERIOD_DAYS} gün`,
      }),
      facts: [
        "Önce Tezgâh’ta site taslağını üretirsin; yayın paketi bu taslağa bağlanır.",
        "yetkin.ai/v/adres canlı yayını bu pakettedir; ZIP indirme ayrı üründür.",
        "Web Site Analizi bu paketten hak almaz.",
        entry
          ? `Tek seferlik ${HOSTED_SITE_PERIOD_DAYS} günlük yayın.`
          : "Liste açılınca tutar burada görünür.",
      ],
    };
  });
  const grantDossierEntry = grantDossierPrice
    ? { amountMinor: toAmountMinor(grantDossierPrice.amountMinor), isActive: true }
    : null;
  const grantAgencyEntry =
    grantAgencyAmount != null
      ? { amountMinor: toAmountMinor(grantAgencyAmount), isActive: true }
      : null;
  const jobScreening = kurumsalOffers.jobScreening;
  const jobScreeningLive =
    jobScreening.honesty === "live" &&
    jobScreening.amountMinor != null &&
    jobScreening.amountMinor > 0;
  const yetkinCvPublicationAmountMinor =
    yetkinCvPublicationEntry?.isActive && yetkinCvPublicationEntry.amountMinor > 0
      ? yetkinCvPublicationEntry.amountMinor
      : null;
  const yetkinCvPublicationLive = yetkinCvPublicationAmountMinor != null;
  const creditPackEntry = creditPackAmount == null
    ? null
    : { amountMinor: toAmountMinor(creditPackAmount), isActive: true };
  const creditPack = catalogItem({
    id: `tezgah:${TEZGAH_CREDIT_UNIT}`,
    code: "TEZGAH-KREDI",
    title: `${TEZGAH_CREDIT_PACK_SIZE} üretim kredisi`,
    summary: "Ücretsiz üretim hakkın dolduğunda kullanabileceğin tek seferlik kredi paketi.",
    lines: [
      `${TEZGAH_CREDIT_PACK_SIZE} ücretli üretim kredisi`,
      "Tek seferlik ödeme. Otomatik yenileme yok.",
    ],
    href: TEZGAH_PATH,
    entry: creditPackEntry,
  });
  const planOffers = [starterOffer, growthOffer, scaleOffer];
  const commercePlans: PublicVitrineItem[] = COMMERCE_PLANS.map((plan, index) => {
    const offer = planOffers[index] ?? starterOffer;
    const live = offer.honesty === "live";
    const item = catalogItem({
      id: `commerce:${plan.unit}`,
      code: plan.code,
      title: plan.title,
      summary: plan.summary,
      lines: plan.lines,
      href: live ? `/e-ticaret?plan=${plan.unit}` : null,
      entry: live ? { amountMinor: toAmountMinor(offer.amountMinor), isActive: true } : null,
      monthly: true,
    });
    const renewalLabel = trialRenewalLine(offer.amountMinor);
    const introAmount = commerceIntroAmountMinor(plan.unit, offer.amountMinor);
    return {
      ...item,
      renewalLabel,
      introAmountMinor: toAmountMinor(introAmount),
      introDiscountPercent: commerceIntroDiscountPercent(plan.unit),
      renewalAmountMinor: toAmountMinor(offer.amountMinor),
      introPriceLabel: formatMinorCompact(introAmount, SETTLEMENT_CURRENCY),
      facts: [
        TRIAL_INTRO_NOTE,
        TRIAL_HONESTY_LINE,
        renewalLabel ?? "Dönem sonu yenileme, güncel fiyat listesinden başlar.",
        TRIAL_CANCEL_LINE,
      ],
      trial: {
        headline: TRIAL_HEADLINE,
        verifyLabel: TRIAL_VERIFY_LINE,
        renewalLabel,
        cancelLine: TRIAL_CANCEL_LINE,
      },
    };
  });
  const yetkinCvPublicationLine = yetkinCvPublicationAmountMinor == null
    ? "Kamuya açık yayın henüz satışa kapalı; sınav şimdilik tamamen ücretsiz"
    : `Kamuya açık kariyer kartı + uzman dizini görünürlüğü — tek seferlik ${formatMinorCompact(
        yetkinCvPublicationAmountMinor,
        SETTLEMENT_CURRENCY,
      )}`;

  return {
    freeStart: {
      id: "free-start",
      code: "BASLANGIC",
      title: "Ücretsiz Başlangıç",
      summary: FREE_QUOTA_PUBLIC_LINE,
      facts: [
        `${FREE_QUOTA_PUBLIC_LINE}.`,
        "Kayıt olmadan Tezgâh ve ön taramalar açık.",
      ],
      lines: [
        `Ücretsiz üyelikle Tezgâh’ta ayda ${TEZGAH_FREE_MONTHLY_CREDITS} üretim hakkı`,
        "Tüm Uygulama Rehberleri",
        // CRO: katalogda karşılığı olmayan seviye testi vaadi yerine gerçek ürün.
        "YetkinCV & Yetkinlik Pasaportu",
      ],
      href: PUBLIC_SEN.home.productDescriptionHref,
      honesty: "live",
      amountMinor: ZERO,
      priceLabel: formatMinorCompact(ZERO, SETTLEMENT_CURRENCY),
      statusLabel: "Ücretsiz",
    },
    tezgahPro: {
      ...catalogItem({
        id: "tezgah:pro",
        code: "TEZGAH-PRO",
        title: "Tezgâh Pro",
        summary: `30 günde ${TEZGAH_PRO_MONTHLY_CREDITS} üretim hakkı. Tek seferlik ödeme, otomatik yenileme yok.`,
        lines: [
          `30 günlük pencerede ${TEZGAH_PRO_MONTHLY_CREDITS} üretim hakkı`,
          "Ücretsiz ay içi kullanım bu paketten düşülmez",
          "Standart ve Kurumsal web siteleri bu paketle (veya tekil üretim kredisiyle) üretilir ve ZIP olarak indirilir",
          "Web Site Analizi: hesap ve alan adı başına 1 ücretsiz analiz; Pro ek hak açmaz, devamı üretim kredisiyledir",
          "Canlı site yayını (yetkin.ai/v/adres, özel alan) bu pakette yoktur — Sitelerim'den ayrı yayın paketi gerekir",
          "Word ve PDF indirmeleri hesap açmadan da açıktır; site ve mobil vitrin HTML/ZIP indirmesi üretim hakkı veya kredi harcar",
          "Tek seferlik ödeme · 30 gün · aylık otomatik yenileme yok",
        ],
        href: TEZGAH_PATH,
        entry: tezgahPro,
        periodLabel: TEZGAH_PRO_PERIOD_LABEL,
      }),
      facts: [
        `30 günde ${TEZGAH_PRO_MONTHLY_CREDITS} üretim hakkı.`,
        "Örnek: 200 ürün kartı, 150 teklif ve 150 reklam metni.",
        "Tek seferlik ödeme. Otomatik yenileme yok.",
        "İptal adımı gerekmez. Süre bitince ücret kesilmez.",
        "Web Site Analizi ek hakkı yoktur. Canlı yayın ayrı Sitelerim paketidir.",
      ],
    },
    tezgahCreditPack: {
      ...creditPack,
      facts: [
        "Bu paket ücretsiz kotadan ve 30 günlük Pro erişiminden ayrıdır.",
        ...(creditPackEntry ? ["Üretim hakkın dolduğunda Tezgâh’ta hesabınla satın alabilirsin."] : []),
      ],
      statusLabel: creditPackEntry ? "Tek seferlik" : "Şu an satışa kapalı",
    },
    grantDossier: {
      ...catalogItem({
        id: "tezgah:grant-dossier",
        code: "HIBE-DOSYA",
        title: "YetkinHibe Tam Proje Dosyası",
        summary: "Uygunluk taraması ücretsiz. Tam proje dosyası tek seferlik ödeme.",
        lines: [
          "Firma Uygunluk Analizi",
          `${PUBLIC_GRANT_PROGRAM_LIST} proje dosyası`,
          "Bütçe ve İş Paketi Tabloları",
        ],
        href: PUBLIC_SEN.hibe.dossierVitrineHref,
        entry: grantDossierEntry,
      }),
      facts: [
        "Uygunluk taraması ücretsiz.",
        grantDossierEntry
          ? `Tam proje dosyası tek seferlik ${formatMinorCompact(grantDossierEntry.amountMinor, SETTLEMENT_CURRENCY)}.`
          : "Tam proje dosyası tek seferlik ödeme.",
        "Ön tarama ve dosya hazırlanması, kurumun başvuru kararını belirlemez.",
      ],
      statusLabel: grantDossierEntry ? "Tek seferlik" : "Şu an satışa kapalı",
    },
    grantAgency: {
      ...catalogItem({
        id: "hibe:agency",
        code: "HIBE-AJANS",
        title: "YetkinHibe Ajans / Danışman Paketi",
        summary: "Danışman ve ajans ekipleri için çoklu müşteri hibe masası. Tek seferlik ödeme.",
        lines: [
          "Ajans modunda çoklu müşteri profili",
          "Müşteri–çağrı eşleştirme matrisi",
          "Panelden tek seferlik satın alma",
        ],
        href: PUBLIC_SEN.hibe.agencyVitrineHref,
        entry: grantAgencyEntry,
      }),
      facts: [
        "Dosya paketinden ayrı üründür.",
        grantAgencyEntry
          ? `Tek seferlik ${formatMinorCompact(grantAgencyEntry.amountMinor, SETTLEMENT_CURRENCY)}.`
          : "Satış açılınca tutar burada görünür.",
        "Satın alma paneldedir; vitrin yalnızca keşif ve yönlendirmedir.",
      ],
      statusLabel: grantAgencyEntry ? "Tek seferlik" : "Şu an satışa kapalı",
    },
    yetkinCv: {
      id: "career:yetkincv-exam",
      code: "YETKINCV",
      title: "YetkinCV Doğrulama Kartı Yayını",
      summary: "Sınav, puan, SWOT ve 30/60/90 planı ücretsizdir. Puanı uygulamalı test belirler.",
      facts: [
        "Kapsam: uygulamalı test, puan, SWOT ve 30/60/90 planı.",
        "Sınava girmek için hesabınla devam et. Puanın sınav bitince açılır.",
        yetkinCvPublicationLive
          ? "Tutar yalnız isteğe bağlı kamu kartı yayını içindir."
          : "Kamu yayını şu an satışa kapalı. Sınav ücretsiz açık.",
      ],
      lines: [
        "Uygulamalı vaka testi — ücretsiz",
        "Puan, SWOT ve 30/60/90 planı — ücretsiz",
        "Paylaşılabilir doğrulama bağı — ücretsiz",
        yetkinCvPublicationLine,
      ],
      href: "/career#yetkincv",
      // Faz 3 / §4.3: sınav canlı ve ücretsizdir; fakat kartın fiyat dürüstlüğü
      // **yayın satışı** içindir. Yayın katalog satırı yoksa "Açık" rozeti basılmaz.
      honesty: yetkinCvPublicationLive ? "live" : "planned",
      amountMinor: yetkinCvPublicationAmountMinor,
      priceLabel: yetkinCvPublicationAmountMinor == null
        ? PUBLIC_FREE_EVALUATION_LABEL
        : formatMinorCompact(yetkinCvPublicationAmountMinor, SETTLEMENT_CURRENCY),
      statusLabel: yetkinCvPublicationLive
        ? "Sınav ücretsiz · yayın tek seferlik"
        : PUBLIC_FREE_EVALUATION_LABEL,
    },
    commerce: {
      ...catalogItem({
        id: "commerce:monthly",
        code: "COMMERCE",
        title: "Yetkin Commerce",
        // Y-01: yalnız bugün canlı kanallar yazılır (Trendyol, Hepsiburada, Amazon TR, N11).
        summary: "Trendyol, Hepsiburada, Amazon TR ve N11 çift yönlü stok ve sipariş yönetimi.",
        lines: [
          "Trendyol, Hepsiburada, Amazon TR ve N11 tek panelden stok ve sipariş",
          "Tezgâh ile ürün açıklaması aktarımı",
          "Müşteri sorusu gelen kutusu ve fatura/KDV uyumu",
          "Dönem sonu iptali tek tıkla mağaza panelinde",
        ],
        href: "/e-ticaret",
        entry: commerceEntry,
        monthly: true,
      }),
      // Miras tekil satır kamu vitrininde basılmaz; ilk ay teklifi üç planda da açılabilir.
      facts: [
        TRIAL_INTRO_NOTE,
        "Plan seçimi Başlangıç, Büyüme ve E-Ticaret Kurumsal kartlarından yapılır.",
        trialRenewalLine(commerceEntry?.isActive ? commerceEntry.amountMinor : null) ??
          "Dönem sonu yenileme, güncel fiyat listesinden başlar.",
        TRIAL_CANCEL_LINE,
      ],
    },
    commercePlans,
    hostedPlans,
    kurumsal: {
      id: "kurumsal",
      code: "KURUMSAL",
      title: "Kurumsal İlan ve Aday Eleme",
      summary: "İlan, ağırlıklı test, kısa liste ve görüşme daveti. Çoklu mağaza için e-ticaret Kurumsal (Scale) planı.",
      facts: [
        "Kapsam: ilan, aday puanı, kısa liste ve görüşme daveti.",
        jobScreeningLive
          ? `Aday eleme paketi tek seferlik ${jobScreening.label}.`
          : "Aday eleme ödemesi onaylanınca ilan hakkın aynı gün açılır.",
        "Çoklu mağaza ihtiyacı e-ticaret Kurumsal (Scale) planındadır; ayrı ajans lisansı satılmaz.",
      ],
      lines: [
        "Aday eleme: ilan, puan, kısa liste ve görüşme daveti.",
        "Ekip rozeti: 5 ve üzeri koltukta toplu yetkinlik ölçümü (teklif).",
        "Çoklu mağaza: e-ticaret Kurumsal (Scale) veya teklif formu.",
      ],
      // Canlı eleme paketi → satın alma alanı; aksi hâlde teklif formu.
      href: jobScreeningLive ? "/kurumsal#kurumsal-paketler" : "/kurumsal",
      honesty: jobScreeningLive ? "live" : "planned",
      amountMinor: jobScreeningLive ? toAmountMinor(jobScreening.amountMinor!) : null,
      priceLabel: jobScreeningLive ? jobScreening.label : PUBLIC_KURUMSAL_QUOTE_LABEL,
      statusLabel: jobScreeningLive ? "Tek seferlik" : PUBLIC_KURUMSAL_QUOTE_LABEL,
    },
  };
}

type PublicPricingVitrineRuntimeState = {
  lastGood?: PublicPricingVitrine;
  failureUntil?: number;
  inflight?: Promise<PublicPricingVitrine>;
};

const PUBLIC_PRICING_VITRINE_FAILURE_BACKOFF_MS = 120_000;
const PUBLIC_PRICING_VITRINE_BACKOFF_ERROR = "pricing_vitrine_db_backoff";

const pricingVitrineGlobal = globalThis as typeof globalThis & {
  __yetkinPublicPricingVitrine?: PublicPricingVitrineRuntimeState;
};

function pricingVitrineRuntime(): PublicPricingVitrineRuntimeState {
  if (!pricingVitrineGlobal.__yetkinPublicPricingVitrine) {
    pricingVitrineGlobal.__yetkinPublicPricingVitrine = {};
  }
  return pricingVitrineGlobal.__yetkinPublicPricingVitrine;
}

function pricingVitrineErrorName(error: unknown): string {
  if (!(error instanceof Error)) {
    return "unknown";
  }
  const name = error.name || "Error";
  if (/connection terminated/i.test(error.message)) {
    return `${name}:CONNECTION_TERMINATED`;
  }
  if (/timeout/i.test(error.message)) {
    return `${name}:TIMEOUT`;
  }
  return name;
}

function warnPublicPricingVitrineDegraded(error: unknown, mode: "last_good" | "empty_fallback"): void {
  console.warn(
    JSON.stringify({
      event: "pricing.vitrine.db_degraded",
      mode,
      errorName: pricingVitrineErrorName(error),
      backoffMs: PUBLIC_PRICING_VITRINE_FAILURE_BACKOFF_MS,
    }),
  );
}

async function readPublicPricingVitrineFromCatalog(): Promise<PublicPricingVitrine> {
  const catalog = createPrismaPriceCatalogStore();
  const rows = await catalog.listActiveEntriesByKeys(PUBLIC_VITRINE_CATALOG_KEYS);
  return buildPublicPricingVitrine(rows);
}

/**
 * DB kopuşunda vitrin düşmez. İzolatta daha önce okunmuş canlı anlık görüntü
 * varsa onu döndürmek fiyat uydurmaktan daha güvenlidir; yoksa çağıran katman
 * satın alma bağlantısı olmayan "liste hazırlanıyor" yedeğine iner. Boş yedek
 * `unstable_cache`e yazılmaz; kısa backoff yalnız DB denemesini keser.
 */
async function loadPublicPricingVitrineUncached(): Promise<PublicPricingVitrine> {
  const runtime = pricingVitrineRuntime();
  const now = Date.now();
  if (runtime.failureUntil != null && now < runtime.failureUntil) {
    if (runtime.lastGood) {
      return runtime.lastGood;
    }
    throw new Error(PUBLIC_PRICING_VITRINE_BACKOFF_ERROR);
  }
  if (runtime.inflight) {
    return runtime.inflight;
  }
  const flight = (async () => {
    try {
      const vitrine = await readPublicPricingVitrineFromCatalog();
      runtime.lastGood = vitrine;
      runtime.failureUntil = undefined;
      return vitrine;
    } catch (error) {
      if (!isPrismaUnavailableError(error)) {
        throw error;
      }
      runtime.failureUntil = Date.now() + PUBLIC_PRICING_VITRINE_FAILURE_BACKOFF_MS;
      if (runtime.lastGood) {
        warnPublicPricingVitrineDegraded(error, "last_good");
        return runtime.lastGood;
      }
      warnPublicPricingVitrineDegraded(error, "empty_fallback");
      throw error;
    }
  })();
  runtime.inflight = flight;
  try {
    return await flight;
  } finally {
    if (runtime.inflight === flight) {
      runtime.inflight = undefined;
    }
  }
}

function isPublicPricingVitrineBackoffError(error: unknown): boolean {
  return error instanceof Error && error.message === PUBLIC_PRICING_VITRINE_BACKOFF_ERROR;
}

function isPublicPricingVitrineDegradedError(error: unknown): boolean {
  return isPrismaUnavailableError(error) || isPublicPricingVitrineBackoffError(error);
}

async function degradedPublicPricingVitrine(): Promise<PublicPricingVitrine> {
  return pricingVitrineRuntime().lastGood ?? buildPublicPricingVitrine([]);
}

/**
 * Katalog satırları insan hızında değişir; veri cache'i istek başına Prisma
 * SELECT maliyetini `/fiyatlandirma`, `/e-ticaret`, `/hibe`, `/kurumsal` ve
 * `/llms.txt` TTFB'sinden siler. `revalidate: false` değil: etiket invalidate'i
 * birincil yol, 900 sn'lik TTL ops-script yazımlarının sigortasıdır.
 */
const cachedPublicPricingVitrine = unstable_cache(loadPublicPricingVitrineUncached, [
  "public-pricing-vitrine",
], {
  revalidate: PRICING_VITRINE_REVALIDATE_SECONDS,
  tags: [PRICING_VITRINE_CACHE_TAG],
});

/**
 * `unstable_cache` incremental cache ister; istek bağlamı olmayan ortamlarda
 * (vitest, `tsx` ops script) `incrementalCache missing` invariant'ı fırlatır.
 * Bu durumda önbellek yokmuş gibi davranılır — doğruluk korunur, hız kazancı
 * yalnız Next çalışma zamanında geçerlidir.
 */
function isMissingIncrementalCache(error: unknown): boolean {
  return error instanceof Error && error.message.includes("incrementalCache");
}

export async function loadPublicPricingVitrine(): Promise<PublicPricingVitrine> {
  try {
    const vitrine = await cachedPublicPricingVitrine();
    pricingVitrineRuntime().lastGood = vitrine;
    return vitrine;
  } catch (error) {
    if (isMissingIncrementalCache(error)) {
      try {
        return await loadPublicPricingVitrineUncached();
      } catch (uncachedError) {
        if (isPublicPricingVitrineDegradedError(uncachedError)) {
          return degradedPublicPricingVitrine();
        }
        throw uncachedError;
      }
    }
    if (isPublicPricingVitrineDegradedError(error)) {
      return degradedPublicPricingVitrine();
    }
    throw error;
  }
}
