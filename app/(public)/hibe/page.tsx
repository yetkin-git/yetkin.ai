import type { Metadata, Route } from "next";
import { GrantEligibilityWidget } from "@/components/hibe/grant-eligibility-widget";
import { HibeVitrineContextualBridges } from "@/components/kernel/contextual-bridge-presets";
import { JsonLd } from "@/components/seo/json-ld";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader } from "@/components/ui/page-header";
import { faqPageJsonLd, jsonLdDocument, pricingProductJsonLd } from "@/lib/copy/json-ld";
import { PUBLIC_GRANT_PROGRAM_LIST } from "@/lib/copy/grant-programs";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { buildCitizenLoginHref, buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { getSession } from "@/lib/kernel/auth/session";
import { loadPublicPricingVitrine } from "@/lib/pricing/public-vitrine";
import { parseBridgeKaynak } from "@/lib/kernel/contextual-bridge-params";

export const metadata: Metadata = pageMetadata({
  ...PAGE_SEO.hibe,
  robots: { index: true, follow: true },
});

export const dynamic = "force-dynamic";
const COPY = PUBLIC_SEN.hibe;

const FAQ = [
  {
    question: "Hibe başvurusu nereden yapılır?",
    answer:
      "YetkinHibe açık çağrılarla ön uyumu gösterir. Başvuruyu kurumun kendi sisteminde yaparsın; sonucuna kurum karar verir.",
  },
  {
    question: "Tam proje dosyasının fiyatı nereden gelir?",
    answer:
      "Ön uygunluk taraması ücretsizdir. Tam proje dosyası ayrı bir üründür; satış açıksa tutarı bu sayfada görür, panelde tek seferlik ödeme yaparsın.",
  },
] as const;

/** Kuruş → tam lira metni (`"590.00"`). Tutar yoksa `null`; Offer basılmaz. */
function priceMajorOf(amountMinor: number | null): string | null {
  if (amountMinor == null || !Number.isInteger(amountMinor) || amountMinor <= 0) {
    return null;
  }
  const whole = Math.floor(amountMinor / 100);
  const kurus = amountMinor % 100;
  return `${whole}.${String(kurus).padStart(2, "0")}`;
}

export default async function HibeVitrinePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
} = {}) {
  // P1-2: `?kaynak=` ile gelen kullanıcıya geri dönüş köprüsü basılmaz.
  const query = searchParams ? await searchParams : {};
  const bridgeCameFrom = parseBridgeKaynak(query.kaynak);
  let priceLabel: string | null = null;
  let agencyPriceLabel: string | null = null;
  const productNodes: NonNullable<ReturnType<typeof pricingProductJsonLd>>[] = [];
  const [session, vitrine] = await Promise.all([getSession(), loadPublicPricingVitrine().catch(() => null)]);
  if (vitrine?.grantDossier.honesty === "live") {
    priceLabel = vitrine.grantDossier.priceLabel;
    /**
     * H7: katalogda canlı fiyat varsa `Product`/`Offer` şeması basılır. Tek
     * seferlik dijital teslim olduğu için `monthly` **false** (B5 ile aynı kural).
     * Tutar yoksa şema basılmaz — Google'a "fiyatı var" demek dürüstlük ilkesini bozar.
     */
    const dossierNode = pricingProductJsonLd({
      id: vitrine.grantDossier.id,
      name: vitrine.grantDossier.title,
      description: vitrine.grantDossier.summary,
      priceMajor: priceMajorOf(vitrine.grantDossier.amountMinor),
      path: PAGE_SEO.hibe.path,
      monthly: false,
    });
    if (dossierNode) {
      productNodes.push(dossierNode);
    }
  }
  if (
    vitrine?.grantAgency.honesty === "live" &&
    vitrine.grantAgency.amountMinor != null &&
    vitrine.grantAgency.amountMinor > 0
  ) {
    agencyPriceLabel = vitrine.grantAgency.priceLabel;
    const agencyNode = pricingProductJsonLd({
      id: vitrine.grantAgency.id,
      name: vitrine.grantAgency.title,
      description: vitrine.grantAgency.summary,
      priceMajor: priceMajorOf(vitrine.grantAgency.amountMinor),
      path: PAGE_SEO.hibe.path,
      monthly: false,
    });
    if (agencyNode) {
      productNodes.push(agencyNode);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-8 sm:px-6">
      <JsonLd data={jsonLdDocument([...productNodes, faqPageJsonLd(FAQ)])} />
      <PageHeader
        eyebrow="YetkinHibe"
        title="İşletmen için açık hibe çağrılarını tara"
        description={`${PUBLIC_GRANT_PROGRAM_LIST} çağrılarıyla ön uyumunu hesap açmadan kontrol et. Ön tarama ücretsizdir; nihai kararı ilgili kurum verir.`}
      />
      <GrantEligibilityWidget dossierHref={`#${COPY.dossierSectionId}`} />
      <section id={COPY.dossierSectionId} className="scroll-mt-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-lg font-semibold">Tam proje dosyası</h2>
        <p className="mt-2 text-sm leading-6">
          {priceLabel
            ? `Tam dosya ön taramadan ayrıdır. Tek seferlik ücret: ${priceLabel}. Dosyayı panelde hazırlarsın.`
            : "Tam dosya için şu an bir fiyat gösterilemiyor. Ücretsiz ön taramayı kullanmaya devam edebilirsin."}
        </p>
        {priceLabel ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {session ? (
              <LinkButton href={COPY.dossierPanelHref}>{COPY.memberCta}</LinkButton>
            ) : (
              <>
                <LinkButton href={buildCitizenRegisterHref(COPY.dossierPanelHref) as Route}>{COPY.registerCta}</LinkButton>
                <LinkButton href={buildCitizenLoginHref(COPY.dossierPanelHref) as Route} variant="outline">
                  {COPY.loginCta}
                </LinkButton>
              </>
            )}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2" data-hibe-price-fallback="">
            <LinkButton href="/iletisim" variant="outline">
              Fiyat listesi açıldığında haber ver
            </LinkButton>
          </div>
        )}
      </section>
      {agencyPriceLabel ? (
        <section
          id={COPY.agencySectionId}
          className="scroll-mt-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
          data-hibe-agency-vitrine=""
        >
          <h2 className="text-lg font-semibold">YetkinHibe Ajans / Danışman Paketi</h2>
          <p className="mt-2 text-sm leading-6">
            Danışman ve ajans ekipleri için çoklu müşteri hibe masası. Tek seferlik ücret:{" "}
            {agencyPriceLabel}. Satın alma panelde yapılır.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {session ? (
              <LinkButton href={COPY.agencyPanelHref as Route}>{COPY.agencyMemberCta}</LinkButton>
            ) : (
              <>
                <LinkButton href={buildCitizenRegisterHref(COPY.agencyPanelHref) as Route}>
                  {COPY.agencyRegisterCta}
                </LinkButton>
                <LinkButton href={buildCitizenLoginHref(COPY.agencyPanelHref) as Route} variant="outline">
                  {COPY.agencyLoginCta}
                </LinkButton>
              </>
            )}
          </div>
        </section>
      ) : null}
      {/* P1-2: kamu vitrini → Tezgâh / E-Ticaret. */}
      <HibeVitrineContextualBridges cameFrom={bridgeCameFrom} />
      <section>
        <h2 className="text-lg font-semibold">Sık sorulanlar</h2>
        <dl className="mt-3 space-y-3">
          {FAQ.map((item) => (
            <div key={item.question}>
              <dt className="font-medium">{item.question}</dt>
              <dd className="mt-1 text-sm leading-6 text-[var(--muted)]">{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
