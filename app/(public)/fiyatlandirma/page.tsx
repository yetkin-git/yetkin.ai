import type { Metadata } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { Route } from "next";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/link-button";
import { IconCheck, IconShield } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { JsonLd } from "@/components/seo/json-ld";
import { LandingFaq } from "@/components/seo/landing-faq";
import { GuestCheckoutReturnSignal } from "@/components/tezgah/guest-return-signal";
import { TrustBadgeList } from "@/components/pricing/trust-badge-list";
import { CommercePanelPreviewStrip } from "@/components/commerce/panel-preview-strip";
import { buttonClassName } from "@/components/ui/button";
import { breadcrumbListJsonLd, jsonLdDocument, productsJsonLd } from "@/lib/copy/json-ld";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import {
  COMMERCE_TRUST_LINES,
  PILOT_BODY,
  PILOT_CONTACT_CTA,
  PILOT_CONTACT_HREF,
  PILOT_HEADLINE,
  PILOT_WHATSAPP_CTA,
  PILOT_WHATSAPP_HREF,
} from "@/lib/copy/pilot-program";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { parseCommercePlanUnit } from "@/lib/commerce/plan-offer";
import { getSession } from "@/lib/kernel/auth/session";
import { isProtectedCitizenPath } from "@/lib/kernel/security/edge-guard";
import { loadPublicPricingVitrine, type PublicVitrineItem } from "@/lib/pricing/public-vitrine";
import { loadVerifiedGuestPurchase } from "@/lib/kernel/payments/verified-purchase";
import { FREE_QUOTA_PUBLIC_LINE } from "@/lib/copy/free-quota";
import { PRICING_PURCHASE_FAQ } from "@/lib/pricing/pricing-faq";
import {
  TRIAL_CARD_MICRO,
  TRIAL_INTRO_NOTE,
  TRIAL_PLAN_NOTE,
  YETKINCV_SCORE_MICRO,
  commercePlanCheckoutCta,
} from "@/lib/pricing/trial-copy";
import { TEZGAH_CREDIT_PACK_SIZE, TEZGAH_PRO_MONTHLY_CREDITS } from "@/lib/tezgah/catalog";

export const metadata: Metadata = pageMetadata(PAGE_SEO.pricing);

const FEATURED_VITRINE_ID = "commerce:growth";

/**
 * Faz 3 / tedavi §4 — ilk ekran kritik olmayan ağır istemci adaları ayrı
 * chunk'ta iner. İkisi de SSR metni taşımaz: tracker `null` döner, misafir
 * kartı fiyatı tıklamada `/api/tezgah/offers`'tan çeker. `ssr` açık kalır;
 * karşılaştırma tablosu (`data-pricing-compare`) ve tüm vitrin SSR'dadır.
 */
const PricingCheckoutTracker = dynamic(
  () =>
    import("@/components/pricing/pricing-checkout-tracker").then(
      (mod) => mod.PricingCheckoutTracker,
    ),
  { loading: () => null },
);

const TezgahGuestCheckoutCard = dynamic(
  () =>
    import("@/components/tezgah/guest-checkout-card").then(
      (mod) => mod.TezgahGuestCheckoutCard,
    ),
  { loading: () => null },
);

const PRICING_DECISION_LINKS = [
  { label: "Pazaryerlerimi yönetmek istiyorum", href: "#pricing-commerce" },
  { label: "İçerik veya site üretmek istiyorum", href: "#pricing-tezgah" },
  { label: "Hibe / destek dosyası lazım", href: "#pricing-hibe" },
  { label: "Aday veya ekip değerlendiriyorum", href: "#pricing-kurumsal" },
] as const;

const COMMERCE_PLAN_BOUNDARY_NOTE =
  "Başlangıç 1 pazaryeri içindir. Trendyol, Hepsiburada, Amazon TR ve N11’in tamamı Büyüme ve üzerindedir.";

/** Katalog satırı henüz canlı değilken soğuk "Yakında" yerine sıcak dönüş yolu (K2). */
const PLANNED_SOFT_CTA = "Ücretsiz hesabı aç, Tezgâh’ı hemen dene" as const;
const PLANNED_SOFT_HREF = "/register?next=%2Ftezgah" as const;
const PLANNED_CALLBACK_CTA = "Öncelikli aktivasyon için yaz" as const;
const PLANNED_CALLBACK_HREF = "/iletisim" as const;

/**
 * Ops kontrol notu — PriceCatalogEntry nasıl açılır:
 * 1) Admin: `/admin/catalog` → ilgili moduleKey/unitKey satırında amountMinor + isActive=true.
 * 2) Kamu paket vitrini (tek komut): `npm run ops:seed-public-vitrine-catalog`
 *    (commerce/tezgah/hibe/career/kurumsal; Super Admin güncellediği satırı ezmez).
 * 3) Tohum: `npx tsx scripts/ops-seed-tezgah-hosted-catalog.ts` (Tezgâh hosted SKU).
 * 4) Pazar senkronu: `npm run ops:market-pricing-catalog-sync` (akademi/freelancer floor).
 * 5) Vitrin yayın: `npx tsx scripts/ops-publish-vitrine-catalog.ts` (is_published + is_active).
 * Satır yokken honesty=planned kalır; tutar koddan basılmaz.
 */
const CATALOG_ACTIVATION_NOTE =
  "Ücretli paketler PriceCatalogEntry.isActive satırı açılınca listelenir. Şimdilik ücretsiz Tezgâh kotasıyla başlayabilir veya öncelikli aktivasyon için yazabilirsin." as const;

function isPlannedItem(item: PublicVitrineItem): boolean {
  return item.honesty === "planned";
}

function plannedFallbackHref(item: PublicVitrineItem): Route {
  if (item.id.startsWith("commerce:")) {
    return "/e-ticaret" as Route;
  }
  if (item.id === "tezgah:grant-dossier" || item.id === "hibe:agency") {
    return "/hibe#home-grant" as Route;
  }
  if (item.id === "kurumsal") {
    return "/kurumsal" as Route;
  }
  if (item.id === "career:yetkincv-exam") {
    return "/career#yetkincv" as Route;
  }
  return PLANNED_SOFT_HREF as Route;
}

function plannedCtaLabel(item: PublicVitrineItem): string {
  if (item.id.startsWith("commerce:")) {
    return "E-ticaret planlarını incele";
  }
  if (item.id === "kurumsal") {
    return "Kurumsal teklife git";
  }
  if (item.id === "career:yetkincv-exam") {
    return "Ücretsiz YetkinCV sınavına git";
  }
  return PLANNED_SOFT_CTA;
}

function plannedPriceLine(item: PublicVitrineItem): string {
  if (item.id.startsWith("commerce:")) {
    return "Liste açılınca ilk ay tanışma ve yenileme tutarı burada görünür.";
  }
  return "Liste açılınca fiyat burada görünür. Şimdilik ücretsiz başla.";
}

type CompareCell = boolean | string;

type CompareRow = {
  id: string;
  label: string;
  /** Vitrin sırası: free, pro, credits, commerce, grant, career, kurumsal. */
  values: readonly [CompareCell, CompareCell, CompareCell, CompareCell, CompareCell, CompareCell, CompareCell];
};

const COMPARE_COLUMNS = [
  { id: "free", label: "Ücretsiz" },
  { id: "pro", label: "Tezgâh Pro (30 gün)" },
  { id: "credits", label: "Üretim kredisi" },
  { id: "commerce", label: "E-Ticaret" },
  { id: "grant", label: "Hibe Dosyası" },
  { id: "career", label: "YetkinCV" },
  { id: "kurumsal", label: "Aday Eleme" },
] as const;

/**
 * Karşılaştırma matrisi — satırlar ürünün gerçek sınırlarıdır.
 * Değerler uydurulmaz: her hücre `lib/tezgah/catalog.ts`, `lib/pricing/public-vitrine.ts`
 * ve `/career` sınav sözleşmesinden türetilmiştir. "—" = paket kapsamı dışında.
 * S-01: kredi rakamları elle yazılmaz; `TEZGAH_*_MONTHLY_CREDITS` sabitinden okunur.
 */
const COMPARE_ROWS: readonly CompareRow[] = [
  {
    id: "quota",
    label: "Üretim hakkı",
    values: [
      FREE_QUOTA_PUBLIC_LINE,
      `30 günde ${TEZGAH_PRO_MONTHLY_CREDITS} üretim hakkı (otomatik yenileme yok)`,
      `${TEZGAH_CREDIT_PACK_SIZE} ücretli kredi (hesap gerekir)`,
      "—",
      "—",
      "—",
      "Ekip kotası",
    ],
  },
  {
    id: "download",
    label: "DOCX / ZIP İndirme",
    values: ["—", true, "Tezgâh çıktısına göre", "—", true, true, true],
  },
  {
    id: "marketplace",
    label: "Pazaryeri Entegrasyonu",
    values: ["—", "Ürün açıklaması", "—", true, "—", "—", true],
  },
  {
    id: "grant",
    label: "Hibe Dosyası",
    values: ["Ücretsiz ön tarama", "—", "—", "—", true, "—", "Talep üzerine"],
  },
  {
    id: "passport",
    label: "YetkinCV Pasaportu",
    values: ["Sınav ücretsiz", "—", "—", "—", "—", "Sınav ücretsiz · yayın tek seferlik", "Aday eleme"],
  },
  {
    id: "tetkik",
    label: "Web Site Analizi (tetkik)",
    values: [
      "Hesap ve alan adı başına 1 ücretsiz",
      "Ek hak yok — devamı krediyle",
      "Yeni analiz = 1 kredi",
      "—",
      "—",
      "—",
      "—",
    ],
  },
  {
    id: "hosted",
    label: "Canlı site yayını",
    values: [
      "—",
      "Sitelerim yayın paketi ayrı",
      "—",
      "—",
      "—",
      "—",
      "—",
    ],
  },
  {
    id: "support",
    label: "Öncelikli Destek",
    values: ["—", true, "—", true, true, "—", true],
  },
];

function compareCell(cell: CompareCell): string {
  return typeof cell === "string" ? cell : "Var";
}

function featureLines(summary: string): string[] {
  const lines = summary
    .split(/(?<=\.)\s+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return lines.length > 0 ? lines : [summary];
}

/**
 * SEO-01: `Offer.price` için tam lira metni.
 * `amountMinor` null ise `null` döner ve ürün şemaya girmez — fiyat uydurulmaz.
 * Kuruş hanesi varsa `"590.50"`, yoksa `"590.00"` biçiminde yazılır (schema.org ondalık ister).
 */
function priceMajorOf(item: PublicVitrineItem): string | null {
  if (item.amountMinor == null || !Number.isInteger(item.amountMinor) || item.amountMinor <= 0) {
    return null;
  }
  const whole = Math.floor(item.amountMinor / 100);
  const kurus = item.amountMinor % 100;
  return `${whole}.${String(kurus).padStart(2, "0")}`;
}

/**
 * Vitrin CTA'sı korumalı hedefi ham basmaz: `/panel/e-ticaret` oturumsuz ziyaretçiyi
 * çıplak `/login` duvarına düşürmesin diye `next` parametreli kayıt yoluna çevrilir.
 */
function vitrineHref(href: string): Route {
  if (!href.startsWith("/")) {
    return href as Route;
  }
  return (isProtectedCitizenPath(href) ? buildCitizenRegisterHref(href) : href) as Route;
}

function PriceMark({ item }: { item: PublicVitrineItem }) {
  const planned = item.honesty === "planned";
  return (
    <p
      className="text-3xl font-semibold tracking-tight text-[var(--foreground)]"
      data-price-honesty={item.honesty}
    >
      {planned ? item.statusLabel : item.priceLabel}
    </p>
  );
}

function DecisionFacts({ id, lines }: { id: string; lines: readonly string[] }) {
  return (
    <ul
      className="mt-3 grid gap-1 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-[var(--border)]"
      data-pricing-decision={id}
    >
      {lines.map((line) => (
        <li key={line} className="text-sm font-medium leading-6 text-[var(--foreground)]">
          {line}
        </li>
      ))}
    </ul>
  );
}

function FeatureList({
  lines,
  className,
  compact = false,
}: {
  lines: readonly string[];
  className?: string;
  compact?: boolean;
}) {
  return (
    <ul className={cn("grid content-start", compact ? "gap-1" : "gap-2", className)}>
      {lines.map((line) => (
        <li
          key={line}
          className={cn(
            "flex items-start",
            compact ? "gap-1.5 text-[13px] leading-[1.1875rem]" : "gap-2 text-sm leading-6",
          )}
        >
          <IconCheck
            className={cn(
              "shrink-0 text-emerald-500",
              compact ? "mt-0.5 h-3.5 w-3.5" : "mt-1 h-4 w-4",
            )}
          />
          <span className="text-[var(--foreground)]">{line}</span>
        </li>
      ))}
    </ul>
  );
}

function pricingCtaIntent(id: string): string {
  if (id.startsWith("commerce:")) return "select_license_plan";
  switch (id) {
    case "free-start": return "try_free_tool";
    case "tezgah:pro": return "review_pro_package";
    case "tezgah:credit-pack": return "review_credit_pack";
    case "tezgah:hosted-basit":
    case "tezgah:hosted-standart":
    case "tezgah:hosted-kurumsal":
      return "review_hosted_site";
    case "tezgah:grant-dossier": return "review_grant_dossier";
    case "career:yetkincv-exam": return "explore_exam";
    case "kurumsal": return "request_quote";
    default: return "review_offer";
  }
}

function itemLines(item: PublicVitrineItem): readonly string[] {
  return item.lines && item.lines.length > 0 ? item.lines : featureLines(item.summary);
}

/**
 * Aylık e-ticaret planı. `/e-ticaret` kartlarıyla aynı sade düzen: başlık, fiyat,
 * madde listesi, CTA. Masaüstünde dört kart aynı altı satırı paylaşır (subgrid):
 * başlık, fiyat, yenileme, liste, deneme notu ve buton yatayda hizalı kalır.
 * Deneme ve iptal tek satır (`TRIAL_PLAN_NOTE`); "otomatik yenilenir" kartta bir kez.
 */
const PLAN_ROWS = "md:row-span-6 md:grid md:grid-rows-subgrid md:gap-y-0";

function PlanCard({ item, cta }: { item: PublicVitrineItem; cta: string }) {
  const planned = isPlannedItem(item);
  const featured = item.id === FEATURED_VITRINE_ID;
  const href = item.href ? vitrineHref(item.href) : planned ? plannedFallbackHref(item) : null;
  return (
    <article
      data-vitrine-item={item.id}
      className={cn(
        "flex flex-col rounded-[var(--radius-card)] bg-[var(--surface)] p-5 shadow-sm",
        PLAN_ROWS,
        featured
          ? "border border-blue-500 ring-2 ring-blue-500/30"
          : "border border-[color-mix(in_srgb,var(--foreground)_10%,transparent)]",
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
            {item.code}
          </p>
          <h4 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">{item.title}</h4>
        </div>
        {featured ? <Badge tone="safir">Önerilen</Badge> : null}
      </header>
      <div className="mt-3">
        {!planned && item.introPriceLabel ? (
          <div className="flex flex-wrap items-end gap-2">
            <p
              className="text-3xl font-semibold tracking-tight text-[var(--foreground)]"
              data-price-honesty={item.honesty}
            >
              {item.introPriceLabel}
            </p>
            {item.introDiscountPercent ? (
              <Badge tone="emerald">{`%${item.introDiscountPercent} ilk ay`}</Badge>
            ) : null}
          </div>
        ) : (
          <PriceMark item={item} />
        )}
      </div>
      <p className="mt-1 min-h-6 text-sm text-[var(--muted)]">
        {planned ? plannedPriceLine(item) : (item.renewalLabel ?? item.trial?.renewalLabel ?? item.statusLabel)}
      </p>
      <FeatureList lines={itemLines(item)} className="mt-3" compact />
      {item.trial ? (
        <p
          className="mt-3 text-xs font-medium leading-4 text-[var(--emerald)]"
          data-vitrine-trial-headline={item.id}
        >
          {TRIAL_PLAN_NOTE}
        </p>
      ) : (
        <span aria-hidden />
      )}
      {href ? (
        <div className="mt-3 grid gap-2">
          <LinkButton
            href={href}
            size="md"
            variant={planned ? "outline" : "primary"}
            data-pricing-cta={item.id}
            data-pricing-intent={planned ? "try_free_while_planned" : pricingCtaIntent(item.id)}
            className="!w-full"
          >
            {planned ? plannedCtaLabel(item) : cta}
          </LinkButton>
          {planned ? (
            <LinkButton
              href={PLANNED_CALLBACK_HREF as Route}
              size="sm"
              variant="ghost"
              data-pricing-cta-secondary={item.id}
              className="!w-full"
            >
              {PLANNED_CALLBACK_CTA}
            </LinkButton>
          ) : null}
        </div>
      ) : (
        <span aria-hidden />
      )}
    </article>
  );
}

function VitrineCard({ item, cta }: { item: PublicVitrineItem; cta: string }) {
  const planned = isPlannedItem(item);
  const grant = item.id === "tezgah:grant-dossier";
  const href = item.href ? vitrineHref(item.href) : planned ? plannedFallbackHref(item) : null;
  return (
    <article
      data-vitrine-item={item.id}
      className={cn(
        "flex h-full flex-col rounded-[var(--radius-card)] p-6",
        grant
          ? "border border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-amber-50 shadow-sm ring-2 ring-emerald-500/40"
          : "border border-[var(--border)] bg-[var(--surface)] shadow-sm",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">{item.code}</p>
        <Badge tone={planned ? "amber" : "emerald"}>{planned ? "Liste hazırlanıyor" : "Açık"}</Badge>
      </div>
      <h4 className="mt-3 text-lg font-semibold tracking-tight text-[var(--foreground)]">{item.title}</h4>
      <div className="mt-4">
        <PriceMark item={item} />
        {planned ? (
          <p className="mt-1 text-sm font-medium text-[var(--muted)]">
            Fiyat listesi açılınca burada görünür. Ücretsiz Tezgâh şimdi açık.
          </p>
        ) : (
          <p className="mt-1 text-sm font-medium text-[var(--muted)]">{item.statusLabel}</p>
        )}
        {item.id === "career:yetkincv-exam" ? (
          <p className="mt-2 text-xs font-medium text-[var(--muted)]" data-vitrine-score-note={item.id}>
            {YETKINCV_SCORE_MICRO}
          </p>
        ) : null}
        {/* P0-2: Tezgâh Pro tek seferlik 30 günlük erişimdir; E-Ticaret
            aboneliklerinden ayrımı ilk bakışta okunur olsun. */}
        {item.id === "tezgah:pro" ? (
          <p className="mt-2 text-xs font-medium text-[var(--muted)]" data-vitrine-billing-note={item.id}>
            Tek seferlik ödeme · abonelik yok
          </p>
        ) : null}
      </div>
      {item.facts && item.facts.length > 0 ? <DecisionFacts id={item.id} lines={item.facts} /> : null}
      <FeatureList lines={itemLines(item)} className="mt-4 flex-1" />
      {href ? (
        <div className="mt-5 grid gap-2">
          <LinkButton
            href={href}
            size="md"
            variant={planned ? "outline" : "primary"}
            data-pricing-cta={item.id}
            data-pricing-intent={planned ? "try_free_while_planned" : pricingCtaIntent(item.id)}
            className="!w-full"
          >
            {planned ? plannedCtaLabel(item) : cta}
          </LinkButton>
          {planned ? (
            <LinkButton
              href={PLANNED_CALLBACK_HREF as Route}
              size="sm"
              variant="ghost"
              data-pricing-cta-secondary={item.id}
              className="!w-full"
            >
              {PLANNED_CALLBACK_CTA}
            </LinkButton>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Ek Hizmetler şeridi kartı — site yayınlama lisansları için VitrineCard'dan
 * daha ince tek sütun: kod, başlık, fiyat, karar satırları, madde listesi, CTA.
 */
function AddOnStripCard({ item, cta }: { item: PublicVitrineItem; cta: string }) {
  const planned = isPlannedItem(item);
  const href = item.href ? vitrineHref(item.href) : planned ? plannedFallbackHref(item) : null;
  return (
    <article
      data-vitrine-item={item.id}
      className="flex h-full flex-col rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">{item.code}</p>
        <Badge tone={planned ? "amber" : "emerald"}>{planned ? "Liste hazırlanıyor" : "Açık"}</Badge>
      </div>
      <h4 className="mt-2 text-base font-semibold tracking-tight text-[var(--foreground)]">{item.title}</h4>
      <div className="mt-3">
        <PriceMark item={item} />
        <p className="mt-1 text-sm font-medium text-[var(--muted)]">
          {planned ? "Fiyat listesi açılınca burada görünür." : item.statusLabel}
        </p>
      </div>
      {item.facts && item.facts.length > 0 ? <DecisionFacts id={item.id} lines={item.facts} /> : null}
      <FeatureList lines={itemLines(item)} className="mt-3 flex-1" />
      {href ? (
        <div className="mt-4 grid gap-2">
          <LinkButton
            href={href}
            size="sm"
            variant={planned ? "outline" : "primary"}
            data-pricing-cta={item.id}
            data-pricing-intent={planned ? "try_free_while_planned" : pricingCtaIntent(item.id)}
            className="!w-full"
          >
            {planned ? plannedCtaLabel(item) : cta}
          </LinkButton>
          {planned ? (
            <LinkButton
              href={PLANNED_CALLBACK_HREF as Route}
              size="sm"
              variant="ghost"
              data-pricing-cta-secondary={item.id}
              className="!w-full"
            >
              {PLANNED_CALLBACK_CTA}
            </LinkButton>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/** Tek seferlik kredi paketi: abonelik sütunlarından ayrı, tam genişlikte yatay blok. */
function CreditPackBlock({ item, cta }: { item: PublicVitrineItem; cta: string }) {
  const planned = isPlannedItem(item);
  const href = item.href ? vitrineHref(item.href) : planned ? plannedFallbackHref(item) : null;
  return (
    <article
      data-vitrine-item={item.id}
      className="grid gap-6 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(12rem,16rem)] md:items-center"
    >
      <div>
        <div className="flex items-center gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">{item.code}</p>
          <Badge tone={planned ? "amber" : "emerald"}>{planned ? "Liste hazırlanıyor" : "Tek seferlik"}</Badge>
        </div>
        <h4 className="mt-2 text-lg font-semibold tracking-tight text-[var(--foreground)]">{item.title}</h4>
        <div className="mt-3">
          <PriceMark item={item} />
        </div>
        {item.facts && item.facts.length > 0 ? (
          <ul className="mt-3 grid gap-1" data-pricing-decision={item.id}>
            {item.facts.map((line) => (
              <li key={line} className="text-sm leading-6 text-[var(--muted)]">
                {line}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <FeatureList lines={itemLines(item)} />
      {href ? (
        <div className="grid gap-2">
          <LinkButton
            href={href}
            size="md"
            variant={planned ? "outline" : "primary"}
            data-pricing-cta={item.id}
            data-pricing-intent={planned ? "try_free_while_planned" : pricingCtaIntent(item.id)}
            className="!w-full"
          >
            {planned ? plannedCtaLabel(item) : cta}
          </LinkButton>
          {planned ? (
            <LinkButton
              href={PLANNED_CALLBACK_HREF as Route}
              size="sm"
              variant="ghost"
              data-pricing-cta-secondary={item.id}
              className="!w-full"
            >
              {PLANNED_CALLBACK_CTA}
            </LinkButton>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function firstQuery(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{
    odeme?: string | string[];
    sonuc?: string | string[];
    merchant_oid?: string | string[];
  }>;
}) {
  const [vitrine, session, query] = await Promise.all([
    loadPublicPricingVitrine(),
    getSession(),
    searchParams,
  ]);
  // P0-1: misafir PayTR dönüşü. `odeme`/`sonuc` işareti tek başına kanıt değildir;
  // başarı bandı yalnız CLEARED misafir emriyle (`merchant_oid` + guestEmail) basılır.
  const odeme = firstQuery(query.odeme) ?? "";
  const sonuc = firstQuery(query.sonuc) ?? "";
  const merchantOid = firstQuery(query.merchant_oid);
  const guestFailed = sonuc === "fail" || odeme === "misafir-fail";
  const guestVerified =
    !guestFailed && merchantOid ? await loadVerifiedGuestPurchase({ merchantOid }) : null;
  const guestClaimMailSent = guestVerified?.claimMailSent === true;
  const guestPending =
    !guestFailed && !guestVerified && merchantOid ? merchantOid : null;
  const tezgahPro = (session || !vitrine.tezgahPro.href)
    ? vitrine.tezgahPro
    : { ...vitrine.tezgahPro, href: "#guest-checkout-heading" };
  const creditPack = (session || !vitrine.tezgahCreditPack.href)
    ? vitrine.tezgahCreditPack
    : { ...vitrine.tezgahCreditPack, href: buildCitizenRegisterHref(vitrine.tezgahCreditPack.href) };
  const hostedPlans = vitrine.hostedPlans.map((plan) =>
    session && plan.href ? { ...plan, href: "/tezgah/sitelerim" } : plan,
  );
  const catalogGap = [
    tezgahPro,
    creditPack,
    ...hostedPlans,
    ...vitrine.commercePlans,
    vitrine.grantDossier,
  ].some(isPlannedItem);
  // SEO-01: Product/Offer yalnız canlı katalog tutarı olan satırlardan üretilir.
  const productNodes = productsJsonLd({
    name: "yetkin.ai paketleri",
    path: PAGE_SEO.pricing.path,
    items: [
      {
        id: vitrine.tezgahPro.id,
        name: vitrine.tezgahPro.title,
        description: vitrine.tezgahPro.summary,
        priceMajor: priceMajorOf(vitrine.tezgahPro),
        path: PAGE_SEO.pricing.path,
      },
      {
        id: creditPack.id,
        name: creditPack.title,
        description: creditPack.summary,
        priceMajor: priceMajorOf(creditPack),
        path: PAGE_SEO.pricing.path,
      },
      ...hostedPlans.map((plan) => ({
        id: plan.id,
        name: plan.title,
        description: plan.summary,
        priceMajor: priceMajorOf(plan),
        path: PAGE_SEO.pricing.path,
      })),
      ...vitrine.commercePlans.map((plan) => ({
        id: plan.id,
        name: plan.title,
        description: plan.summary,
        priceMajor: priceMajorOf(plan),
        path: PAGE_SEO.pricing.path,
      })),
      {
        id: vitrine.grantDossier.id,
        name: vitrine.grantDossier.title,
        description: vitrine.grantDossier.summary,
        priceMajor: priceMajorOf(vitrine.grantDossier),
        path: PAGE_SEO.pricing.path,
      },
    ],
  });
  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-16 pt-10">
      <JsonLd
        data={jsonLdDocument([
          ...productNodes,
          breadcrumbListJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "Fiyatlar", path: PAGE_SEO.pricing.path },
          ]),
        ])}
      />
      <PricingCheckoutTracker />
      {guestVerified ? (
        <div
          className={cn(
            "mb-6 rounded-[var(--radius-card)] border p-4",
            guestClaimMailSent
              ? "border-emerald-300 bg-emerald-50/80"
              : "border-amber-300 bg-amber-50/80",
          )}
          data-pricing-guest-ok=""
          data-claim-mail-sent={guestClaimMailSent ? "1" : "0"}
          role="status"
        >
          {guestClaimMailSent ? (
            <p className="text-sm font-semibold leading-6 text-emerald-950">
              Ödemen alındı! 30 günlük Tezgâh Pro aktivasyon bağlantısı e-posta adresine gönderildi.
            </p>
          ) : (
            <div className="text-sm leading-6 text-amber-950">
              <p className="font-semibold">
                Ödemen alındı; aktivasyon e-postası henüz doğrulanamadı.
              </p>
              <p className="mt-1">
                Birkaç dakika içinde gelmezse spam klasörünü kontrol et veya{" "}
                <Link href="/iletisim" className="font-semibold underline underline-offset-2">
                  destekle iletişime geç
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      ) : null}
      {guestFailed ? (
        <div
          className="mb-6 rounded-[var(--radius-card)] border border-rose-300 bg-rose-50/80 p-4"
          data-pricing-guest-fail=""
          role="alert"
        >
          <p className="text-sm font-semibold leading-6 text-rose-950">
            Ödeme tamamlanamadı veya iptal edildi. Yeniden denemek için aşağıdaki misafir ödeme
            formunu kullanabilirsin.
          </p>
        </div>
      ) : null}
      {guestPending || guestVerified || guestFailed ? (
        <GuestCheckoutReturnSignal
          state={guestVerified ? "verified" : guestFailed ? "failed" : "pending"}
          merchantOid={merchantOid}
          purchase={guestVerified ? { amountMinor: guestVerified.amountMinor, currencyCode: guestVerified.currencyCode } : null}
        />
      ) : null}
      <section className="relative overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-slate-50 via-blue-50/80 to-white px-6 py-6 ring-1 ring-blue-100">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.22),transparent_68%)]"
        />
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--safir-deep)]">Fiyatlar</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-4xl">
          Ücretsiz başla, seçenekleri karşılaştır.
        </h1>

        <ul
          id="pricing-commerce"
          className="mt-2 scroll-mt-24 grid items-stretch gap-x-6 gap-y-6 md:grid-cols-3"
          data-pricing-group="commerce"
          data-pricing-commerce-plans=""
        >
          {vitrine.commercePlans.map((plan) => {
            const unit = parseCommercePlanUnit(plan.id.slice("commerce:".length));
            return (
              <li key={plan.id} className="contents">
                <PlanCard item={plan} cta={unit ? commercePlanCheckoutCta(unit) : "E-ticaret planını incele"} />
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs leading-5 text-[var(--muted)]" data-pricing-micro="grid">
          {TRIAL_CARD_MICRO}
        </p>
        <p className="mt-3 max-w-2xl text-base leading-7 text-[var(--muted)]">
          Yetkin Commerce aylık e-ticaret lisansları ana üründür. AI Tezgâh tarafında ücretsiz kota,
          30 günlük Pro ve tek seferlik üretim kredisi vardır. Hibe ön taraması ve YetkinCV sınavı
          ücretsizdir; site yayınlama lisansları Ek Hizmetler şeridinde, diğer tek seferlik paketler
          ayrı bölümde listelenir.
        </p>
        <p className="mt-4 text-sm font-medium">
          <Link href="/" className="inline-flex min-h-6 items-center text-[var(--safir-deep)] hover:underline">
            Ana sayfa
          </Link>
        </p>
        {catalogGap ? (
          <div
            className="mt-6 grid gap-3 rounded-[var(--radius-card)] border border-emerald-200 bg-emerald-50/70 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-center"
            data-pricing-catalog-gap=""
          >
            <p className="text-sm leading-6 text-emerald-950">{CATALOG_ACTIVATION_NOTE}</p>
            <LinkButton href={PLANNED_SOFT_HREF as Route} size="sm" variant="primary">
              {PLANNED_SOFT_CTA}
            </LinkButton>
            <LinkButton href={PLANNED_CALLBACK_HREF as Route} size="sm" variant="outline">
              {PLANNED_CALLBACK_CTA}
            </LinkButton>
          </div>
        ) : null}
      </section>

      <section className="mt-10" aria-label="Paketler ve fiyatlar">
        <h2 id="pricing-packages-heading" className="text-xl font-semibold tracking-tight">
          Paketler
        </h2>

        <div className="mt-6" data-pricing-group="commerce-detail">
          <h3 className="text-base font-semibold tracking-tight">
            Yetkin Commerce — ana ürün, aylık e-ticaret lisansı
          </h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Trendyol, Hepsiburada, Amazon TR ve N11&apos;de stok ve sipariş tek panelde; komisyon,
            kargo ve indirim sonrası gerçek kârını gör.
          </p>
          <p
            className="mt-2 max-w-2xl text-sm font-medium leading-6 text-[var(--foreground)]"
            data-commerce-plan-boundary=""
          >
            {COMMERCE_PLAN_BOUNDARY_NOTE}
          </p>
          <p
            className="mt-2 max-w-2xl text-sm font-medium leading-6 text-[var(--foreground)]"
            data-commerce-trial-intro=""
          >
            {TRIAL_INTRO_NOTE}
          </p>
          <div className="mt-5">
            <TrustBadgeList />
          </div>
          <div className="mt-5">
            <CommercePanelPreviewStrip compact />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <LinkButton
              href={PUBLIC_SEN.eTicaret.profitAuditHref}
              size="sm"
              variant="outline"
              data-pricing-cta="profit-audit"
            >
              Ücretsiz kâr hesaplama aracıyla dene
            </LinkButton>
          </div>
        </div>

        <section
          className="mt-10 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5"
          aria-labelledby="pricing-decision-guide-heading"
          data-pricing-decision-guide=""
        >
          <h2 id="pricing-decision-guide-heading" className="text-base font-semibold tracking-tight">
            Hangi plan bana göre?
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PRICING_DECISION_LINKS.map((item) => (
              <li key={item.href}>
                <LinkButton
                  href={item.href}
                  size="sm"
                  variant="outline"
                  className="!h-full !w-full !items-start !justify-start whitespace-normal text-left"
                  data-pricing-guide-link={item.href.slice(1)}
                >
                  {item.label}
                </LinkButton>
              </li>
            ))}
          </ul>
        </section>

        <div id="pricing-tezgah" className="mt-10 scroll-mt-24" data-pricing-group="tezgah">
          <h3 className="text-base font-semibold tracking-tight">AI Tezgâh — üretim araçları</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Ücretsiz kota, 30 günlük tek seferlik Pro (abonelik yok) ve tek seferlik üretim kredisi.
          </p>
          <ul className="mt-3 grid items-stretch gap-6 md:grid-cols-2">
            <li>
              <VitrineCard item={vitrine.freeStart} cta="Ürün açıklaması oluştur" />
            </li>
            <li>
              <VitrineCard item={tezgahPro} cta={session ? "Tezgâh’a git" : "Kayıt olmadan Pro ödeme adımına geç"} />
            </li>
          </ul>
          {/*
            P0-1: misafir ödeme kartı Tezgâh Pro'nun hemen altında durur;
            `#guest-checkout-heading` artık sayfa sonuna değil bu bölüme iner.
            Oturumlu kullanıcıda misafir formu basılmaz — hesabıyla devam eder.
          */}
          {session ? null : (
            <section className="mt-4" aria-labelledby="guest-checkout-heading" data-pricing-guest="">
              <h3 id="guest-checkout-heading" className="scroll-mt-24 text-base font-semibold tracking-tight">
                Kayıt olmadan Pro&apos;ya geç
              </h3>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
                Fatura bilgilerini ve e-posta adresini gir, kartla öde. Ödeme onaylanınca hesabını e-postadaki bağlantıyla açarsın.
              </p>
              <div className="mt-4">
                <TezgahGuestCheckoutCard />
              </div>
            </section>
          )}
          <div className="mt-4">
            <CreditPackBlock
              item={creditPack}
              cta={session ? "Tezgâh’a git" : "Üretim kredisi için hesap aç"}
            />
          </div>
        </div>

        <div className="mt-10" data-pricing-group="addons">
          <h3 className="text-base font-semibold tracking-tight">Ek Hizmetler — site yayınlama</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Canlı yayın Tezgâh Pro veya krediyle açılmaz; Sitelerim&apos;den ayrı 30 günlük pakettir.
          </p>
          <ul
            className="mt-3 grid items-stretch gap-x-6 gap-y-6 md:grid-cols-3"
            data-pricing-hosted-plans=""
          >
            {hostedPlans.map((plan) => (
              <li key={plan.id}>
                <AddOnStripCard item={plan} cta={session ? "Sitelerime git" : "Önce site taslağını üret"} />
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-10" data-pricing-group="one-off">
          <h3 className="text-base font-semibold tracking-tight">Tek seferlik paketler — Hibe, YetkinCV, kurumsal</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Ön taramalar ücretsizdir; ücretli çıktılar tek seferlik paketlerdir.
          </p>
          <ul className="mt-3 grid items-stretch gap-x-6 gap-y-6 md:grid-cols-2 xl:grid-cols-4">
            <li id="pricing-hibe" className="scroll-mt-24">
              <AddOnStripCard item={vitrine.grantDossier} cta="Ücretli proje dosyası seçeneklerini gör" />
            </li>
            {vitrine.grantAgency.honesty === "live" && vitrine.grantAgency.amountMinor != null ? (
              <li>
                <AddOnStripCard item={vitrine.grantAgency} cta="Ajans paketini incele" />
              </li>
            ) : null}
            <li>
              <AddOnStripCard item={vitrine.yetkinCv} cta="Ücretsiz sınavı incele" />
            </li>
            <li id="pricing-kurumsal" className="scroll-mt-24">
              <AddOnStripCard
                item={vitrine.kurumsal}
                cta={
                  vitrine.kurumsal.amountMinor != null
                    ? "Kurumsal eleme paketini incele"
                    : "Kurumsal teklife git"
                }
              />
            </li>
          </ul>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="pricing-compare-heading" data-pricing-compare="">
        <h2 id="pricing-compare-heading" className="text-xl font-semibold tracking-tight">
          Paketleri yan yana karşılaştır
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          “—” işareti paket kapsamı dışında demektir.
        </p>
        <div className="relative mt-4 overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
          <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
            <caption className="sr-only">
              Yetkin paketlerinin özellik karşılaştırması: üretim hakkı, DOCX/ZIP indirme,
              pazaryeri entegrasyonu, hibe dosyası, YetkinCV pasaportu, web site analizi,
              canlı site yayını ve öncelikli destek.
            </caption>
            <thead>
              <tr className="bg-[var(--surface-muted)]">
                <th
                  scope="col"
                  className="sticky left-0 z-10 border-r border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]"
                >
                  Özellik
                </th>
                {COMPARE_COLUMNS.map((column) => (
                  <th
                    key={column.id}
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--foreground)]"
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARE_ROWS.map((row) => (
                <tr key={row.id} className="border-t border-[var(--border)]">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-r border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-medium text-[var(--foreground)]"
                  >
                    {row.label}
                  </th>
                  {row.values.map((cell, index) => (
                    <td
                      key={COMPARE_COLUMNS[index]?.id ?? index}
                      className={cn(
                        "px-4 py-3",
                        cell === true ? "text-emerald-700" : "text-[var(--muted)]",
                      )}
                    >
                      {cell === true ? (
                        <span className="inline-flex items-center gap-1.5">
                          <IconCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                          <span className="sr-only">Kapsam içinde</span>
                        </span>
                      ) : (
                        compareCell(cell)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="pricing-trust-heading" data-pricing-trust="">
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2
            id="pricing-trust-heading"
            className="flex items-center gap-2 text-base font-semibold tracking-tight text-[var(--foreground)]"
          >
            <IconShield className="h-4 w-4 text-blue-600" />
            Verin ve onay sınırı
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {COMMERCE_TRUST_LINES.map((line) => (
              <li
                key={line}
                className="flex items-start gap-2 text-sm leading-6 text-[var(--foreground)]"
              >
                <IconCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-500" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="pricing-pilot-heading" data-pricing-pilot="">
        <div className="rounded-[var(--radius-card)] border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">
            Pilot programı
          </p>
          <h2
            id="pricing-pilot-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-[var(--foreground)]"
          >
            {PILOT_HEADLINE}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{PILOT_BODY}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={PILOT_CONTACT_HREF}
              className={buttonClassName("primary", "sm")}
              data-sem-kind="pilot"
              data-sem-surface="pricing_pilot"
              data-sem-target="contact_form"
            >
              {PILOT_CONTACT_CTA}
            </a>
            <a
              href={PILOT_WHATSAPP_HREF}
              className={buttonClassName("outline", "sm")}
              rel="noopener noreferrer"
              data-sem-kind="whatsapp"
              data-sem-surface="pricing_pilot"
              data-sem-target="pilot_whatsapp"
            >
              {PILOT_WHATSAPP_CTA}
            </a>
          </div>
        </div>
      </section>

      <section className="mt-12 max-w-3xl rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5" data-pricing-micro="">
        <p className="text-xs leading-5 text-[var(--muted)]">{TRIAL_CARD_MICRO}</p>
        <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
          İlk ay tanışma, cayma istisnası ve iade koşulları{" "}
          <Link
              href="/legal/mesafeli-satis"
              className="inline-flex min-h-11 items-center font-medium text-[var(--safir-deep)] hover:underline"
            >
            Mesafeli Satış Sözleşmesi
          </Link>
          ’nde yazılıdır.
        </p>
      </section>

      <LandingFaq heading="Satın alma hakkında sık sorulanlar" items={PRICING_PURCHASE_FAQ} includeJsonLd />
    </div>
  );
}
