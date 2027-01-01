import type { Metadata, Route } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { IconCheck, IconShield } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { TipPanel } from "@/components/ui/public-hero";
import { breadcrumbListJsonLd, jsonLdDocument, productsJsonLd } from "@/lib/copy/json-ld";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { buildCitizenLoginHref } from "@/lib/kernel/auth/redirects";
import { getSession } from "@/lib/kernel/auth/session";
import { parseCommercePlanUnit } from "@/lib/commerce/plan-offer";
import { EcommerceContextualBridges } from "@/components/kernel/contextual-bridge-presets";
import { CommerceAlternativeComparisonTable } from "@/components/commerce/alternative-comparison-table";
import { CommercePanelPreviewStrip } from "@/components/commerce/panel-preview-strip";
import { CommercePlanAnchorScroll } from "@/components/commerce/plan-anchor-scroll";
import { PilotBanner } from "@/components/pricing/pilot-banner";
import { COMMERCE_TRUST_LINES } from "@/lib/copy/pilot-program";
import { parseBridgeKaynak } from "@/lib/kernel/contextual-bridge-params";
import {
  commerceStarterPriceAnchorLine,
  loadPublicPricingVitrine,
  type PublicVitrineItem,
} from "@/lib/pricing/public-vitrine";
import {
  TRIAL_CARD_MICRO,
  TRIAL_COPY,
  TRIAL_INTRO_NOTE,
  commerceIntroDiscountLabel,
  commercePlanCheckoutCta,
} from "@/lib/pricing/trial-copy";

export const metadata: Metadata = pageMetadata(PAGE_SEO.eTicaret);
export const dynamic = "force-dynamic";

/** Kuruş → tam lira metni (`"1490.00"`). Tutar yoksa `null`; Offer basılmaz. */
function priceMajorOf(item: PublicVitrineItem): string | null {
  if (item.amountMinor == null || !Number.isInteger(item.amountMinor) || item.amountMinor <= 0) {
    return null;
  }
  const whole = Math.floor(item.amountMinor / 100);
  const kurus = item.amountMinor % 100;
  return `${whole}.${String(kurus).padStart(2, "0")}`;
}

/** Katalog satırı yoksa yenileme tutarı basılmaz; bu cümle yerine geçer. */
const RENEWAL_FALLBACK = "Planın aylık ücretini ödeme onayından önce panelde görürsün.";

const COPY = PUBLIC_SEN.eTicaret;
const HERO_BADGES = [COPY.channelBadge, "Stok onayı sende", "İlk ay tanışma fiyatı"] as const;
const PLAN_CHANNEL_BOUNDARY = "Başlangıç tek pazaryeri / dört kanal Büyüme ve üzerindedir";

/** Bugün çalışan akışlar. Her madde kod yolunda var; kapsam dışı bir şey burada yazılmaz. */
const LIVE_CAPABILITIES = [
  {
    title: "Stok ve sipariş, iki yönlü",
    body: "Stok ve fiyat panelden pazaryerine gider. Pazaryerinde düşen sipariş panele gelir.",
  },
  {
    title: "Müşteri sorusuna akıllı taslak",
    body: "Gelen soruya marka dilinde taslak yanıt hazırlanır. Taslak, sen onaylamadan müşteriye gitmez.",
  },
  {
    title: "Stok defteri",
    body: "Her stok hareketi deftere işlenir. Satış stoğu eksiye düşmez.",
  },
] as const;

/** Dört kâr ve büyüme motoru — panelde canlı. Rakamlar kodda; akıllı taslak yalnız metin önerir. */
const PROFIT_ENGINES = [
  {
    title: "Kâr korumalı indirim",
    body: "İndirim ve komisyon sonrası net kârını, indirimi yayına almadan önce görürsün. Başabaşın üstü zarar uyarısı verir.",
  },
  {
    title: "Barem kırıcı paketler",
    body: "2’li ve 3’lü setlerle aynı kargo bandında kargo tasarrufu ve net kâr artışı önerir.",
  },
  {
    title: "Günlük kâr özeti",
    body: "Zarar eden SKU’ları ve kritik stoğu sabah özetler; tek tıkla fiyat veya paket aksiyonu sunar.",
  },
  {
    title: "Ne satılır? radarı",
    body: "Kategori ve fiyat boşluklarını tarar; veri yetmezse tahmin yerine beklemede kalır.",
  },
] as const;

const STEPS = COPY.steps;

/**
 * Yenileme tutarı canlı katalogdan okunur. Veritabanı yanıt vermezse sayfa
 * düşmez; tutar basılmaz ve yalnız dürüst yedek cümle görünür.
 */
async function loadCommerceVitrine() {
  try {
    return await loadPublicPricingVitrine();
  } catch {
    return null;
  }
}

export default async function ETicaretVitrinePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const rawPlan = Array.isArray(query.plan) ? query.plan[0] : query.plan;
  const selectedPlan = parseCommercePlanUnit(rawPlan);
  const highlightedPlan = selectedPlan ?? "growth";
  // P1-2: `?kaynak=` ile gelen kullanıcıya geri dönüş köprüsü basılmaz.
  const bridgeCameFrom = parseBridgeKaynak(query.kaynak);
  const panelPath = selectedPlan ? `/panel/e-ticaret?plan=${selectedPlan}` : "/panel/e-ticaret";
  const [session, vitrine] = await Promise.all([getSession(), loadCommerceVitrine()]);
  const plans = vitrine?.commercePlans ?? [];
  const starterPriceAnchor = commerceStarterPriceAnchorLine(plans.find((plan) => plan.id === "commerce:starter"));
  const selectedOffer = plans.find((plan) => plan.id === `commerce:${selectedPlan}`);
  const renewalLabel = selectedOffer?.trial?.renewalLabel ?? null;
  const loginHref = buildCitizenLoginHref(panelPath) as Route;
  /**
   * H7: katalogda canlı fiyatı olan planlar için `Product`/`Offer` şeması.
   * Tutar yoksa satır şemaya girmez (`productsJsonLd` null'ları sessizce düşürür).
   */
  const productNodes = productsJsonLd({
    name: "Yetkin Commerce",
    path: PAGE_SEO.eTicaret.path,
    items: plans.map((plan) => ({
      id: plan.id,
      name: plan.title,
      description: plan.summary,
      priceMajor: priceMajorOf(plan),
      path: PAGE_SEO.eTicaret.path,
    })),
  });

  return (
    <RoomFrame className="px-6 pb-16 pt-10">
      <CommercePlanAnchorScroll />
      <JsonLd
        data={jsonLdDocument([
          ...productNodes,
          breadcrumbListJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "E-Ticaret", path: PAGE_SEO.eTicaret.path },
          ]),
        ])}
      />

      <section className="relative overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-slate-50 via-blue-50/80 to-white px-6 py-8 ring-1 ring-blue-100">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.22),transparent_68%)]"
        />
        <PageHeader
          eyebrow="Yetkin Commerce"
          title={PAGE_SEO.eTicaret.title}
          description={PUBLIC_SEN.eTicaret.heroDescription}
        />
        <ul className="mt-5 flex flex-wrap gap-2">
          {HERO_BADGES.map((badge) => (
            <li
              key={badge}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-sm ring-1 ring-slate-200"
            >
              <IconShield className="h-3.5 w-3.5 text-blue-600" />
              {badge}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {session ? (
            <LinkButton href={panelPath as Route} size="lg">
              {selectedPlan ? COPY.memberCta : "E-ticaret panelini aç"}
            </LinkButton>
          ) : (
            <>
              <LinkButton
                href="#eticaret-planlar"
                size="lg"
                data-sem-kind="commerce"
                data-sem-surface="ecommerce_hero"
                data-sem-item="commerce:plan-picker"
                data-sem-intent="choose_plan"
              >
                {COPY.choosePlanCta}
              </LinkButton>
              <Link
                href={loginHref}
                className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-[var(--safir-deep)] underline-offset-4 hover:underline"
              >
                {COPY.loginCta}
              </Link>
            </>
          )}
        </div>
        {starterPriceAnchor ? (
          <p
            className="mt-4 max-w-2xl rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-sm font-semibold leading-6 text-emerald-950"
            data-commerce-price-anchor=""
          >
            {starterPriceAnchor}
          </p>
        ) : null}
        <p
          className="mt-3 inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200"
          data-commerce-plan-boundary=""
        >
          {PLAN_CHANNEL_BOUNDARY}
        </p>
        <p className="mt-4 text-sm text-slate-700">
          <Link
            href={PUBLIC_SEN.eTicaret.profitAuditHref as Route}
            className="inline-flex min-h-11 items-center font-semibold text-[var(--safir-deep)] underline-offset-4 hover:underline"
          >
            {PUBLIC_SEN.eTicaret.profitAuditLabel}
          </Link>
        </p>
      </section>

      {/* P1-1: pilot programı ve WhatsApp kanalı vitrin hero'sunun altında. */}
      <PilotBanner />

      <section
        aria-labelledby="eticaret-guven-heading"
        className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5"
        data-commerce-trust=""
      >
        <h2
          id="eticaret-guven-heading"
          className="flex items-center gap-2 text-base font-semibold tracking-tight text-[var(--foreground)]"
        >
          <IconShield className="h-4 w-4 text-blue-600" />
          Verin ve onay sınırı
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {COMMERCE_TRUST_LINES.map((line) => (
            <li key={line} className="flex items-start gap-2 text-sm leading-6 text-[var(--foreground)]">
              <IconCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-500" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="eticaret-fark" className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--safir-deep)]">
            {PUBLIC_SEN.eTicaret.compareKicker}
          </p>
          <h2 id="eticaret-fark" className="mt-1 text-xl font-semibold tracking-tight text-[var(--foreground)]">
            {PUBLIC_SEN.eTicaret.compareTitle}
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">{PUBLIC_SEN.eTicaret.compareLead}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {PUBLIC_SEN.eTicaret.contrasts.map((item) => (
            <Card key={item.title} title={item.title}>
              {item.body}
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="eticaret-bugun" className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--safir-deep)]">
            Bugün canlı
          </p>
          <h2 id="eticaret-bugun" className="mt-1 text-xl font-semibold tracking-tight text-[var(--foreground)]">
            Bugün ne çalışır
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{PUBLIC_SEN.eTicaret.scope}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {LIVE_CAPABILITIES.map((item) => (
            <Card key={item.title} title={item.title}>
              {item.body}
            </Card>
          ))}
        </div>
      </section>

      <CommercePanelPreviewStrip />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.7fr)]">
        <Card variant="featured" eyebrow="İlk ay tanışma fiyatı" title={TRIAL_COPY.title}>
          <p className="text-base leading-7 text-[var(--foreground)]">
            İlk ay tutarın plan kartında büyük görünür; ödeme onayından önce bugün çekilecek tutarı ve sonraki ayın liste fiyatını ayrıca görürsün.
          </p>
          <ul className="mt-4 grid gap-2">
            <li className="flex items-start gap-2">
              <IconCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-500" />
              <span>{renewalLabel ?? RENEWAL_FALLBACK}</span>
            </li>
            <li className="flex items-start gap-2">
              <IconCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-500" />
              <span>{TRIAL_COPY.cancelLine}</span>
            </li>
          </ul>
          <p className="mt-4 text-xs leading-5 text-[var(--muted)]" data-trial-card-micro="">
            {TRIAL_CARD_MICRO}
          </p>
        </Card>
        <TipPanel title="Nasıl başlarsın">
          <ol className="list-decimal space-y-2 pl-5">
            {STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </TipPanel>
      </div>

      <section aria-labelledby="eticaret-planlar" className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--safir-deep)]">
            Üç plan
          </p>
          <h2 id="eticaret-planlar" className="mt-1 scroll-mt-24 text-xl font-semibold tracking-tight text-[var(--foreground)]">
            Başlangıç, Büyüme ve E-Ticaret Kurumsal
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {TRIAL_INTRO_NOTE}
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((plan) => {
            const unit = parseCommercePlanUnit(plan.id.slice("commerce:".length));
            const planPath = unit ? `/panel/e-ticaret?plan=${unit}` : panelPath;
            const planHref = (session ? planPath : buildCitizenLoginHref(planPath)) as Route;
            const live = plan.honesty === "live" && unit != null;
            const highlighted = unit === highlightedPlan;
            const planCta = unit ? commercePlanCheckoutCta(unit) : TRIAL_COPY.cta;
            return (
              <Card
                key={plan.id}
                id={unit ? `commerce-${unit}` : undefined}
                eyebrow={plan.code}
                title={plan.title}
                action={highlighted ? <Badge tone="emerald">Seçili plan</Badge> : undefined}
                variant={highlighted ? "featured" : "default"}
                className={highlighted ? "ring-2 ring-[var(--safir)] ring-offset-2 ring-offset-white" : ""}
              >
                {live ? (
                  <>
                    <div className="flex flex-wrap items-end gap-2">
                      <p className="text-3xl font-semibold tracking-tight">{plan.introPriceLabel ?? plan.priceLabel}</p>
                      {unit ? (
                        <Badge tone="emerald">{commerceIntroDiscountLabel(unit)}</Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-medium text-[var(--muted)]">
                      {plan.renewalLabel ?? RENEWAL_FALLBACK}
                    </p>
                  </>
                ) : (
                  <p className="text-lg font-semibold">{plan.statusLabel}</p>
                )}
                <ul className="mt-3 grid gap-1.5">
                  {(plan.lines ?? []).map((line) => (
                    <li key={line} className="flex items-start gap-2 text-sm">
                      <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                {live ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <LinkButton
                      href={planHref}
                      aria-label={`${plan.title}: ${planCta}`}
                      data-commerce-plan={unit}
                      data-sem-kind="commerce"
                      data-sem-surface="ecommerce_plan_card"
                      data-sem-item={"commerce:" + unit}
                      data-sem-intent={session ? "member_continue" : "login_continue"}
                      size="lg"
                    >
                      {planCta}
                    </LinkButton>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="eticaret-kar" className="space-y-4">
        <div>
          <Badge tone="emerald">Canlı</Badge>
          <h2 id="eticaret-kar" className="mt-2 text-xl font-semibold tracking-tight text-[var(--foreground)]">
            Dört kâr ve büyüme motoru
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Hesabı motor yapar; sen sadece maliyeti girersin.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {PROFIT_ENGINES.map((item) => (
            <Card key={item.title} title={item.title}>
              {item.body}
            </Card>
          ))}
        </div>
      </section>

      <CommerceAlternativeComparisonTable />

      {/* P1-2: kamu vitrini → Tezgâh / Hibe / Kurumsal. Hibe ve Kurumsal
          hedefleri oturumsuz ziyaretçiyi kokpit yerine kamu vitrinine indirir. */}
      <EcommerceContextualBridges
        cameFrom={bridgeCameFrom}
        hibeHref="/hibe?kaynak=e-ticaret"
        kurumsalHref="/kurumsal?kaynak=e-ticaret"
      />

      <section className="flex flex-col gap-4 rounded-[var(--radius-card)] bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 p-6 text-white shadow-xl sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-white">E-ticaret lisansıyla devam et</h2>
          <p className="mt-1 text-sm leading-6 text-blue-100">
            Paketi seç; ilk ay tanışma uygunluğunu ve ödeme koşullarını panelde gör.
          </p>
        </div>
        {session ? (
          <LinkButton href={panelPath as Route} size="lg">
            {selectedPlan ? COPY.memberCta : "E-ticaret panelini aç"}
          </LinkButton>
        ) : (
          <LinkButton href="#eticaret-planlar" size="lg">
            {COPY.choosePlanCta}
          </LinkButton>
        )}
      </section>
    </RoomFrame>
  );
}
