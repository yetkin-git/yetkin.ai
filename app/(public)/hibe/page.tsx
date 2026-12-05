import type { Metadata, Route } from "next";
import { GrantEligibilityWidget } from "@/components/hibe/grant-eligibility-widget";
import { JsonLd } from "@/components/seo/json-ld";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader } from "@/components/ui/page-header";
import { faqPageJsonLd, jsonLdDocument, pricingProductJsonLd } from "@/lib/copy/json-ld";
import { PUBLIC_GRANT_PROGRAM_LIST } from "@/lib/copy/grant-programs";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { loadPublicPricingVitrine } from "@/lib/pricing/public-vitrine";

export const metadata: Metadata = pageMetadata({
  ...PAGE_SEO.hibe,
  robots: { index: true, follow: true },
});

export const dynamic = "force-dynamic";

const FAQ = [
  {
    question: "YetkinHibe resmî başvuru penceresi midir?",
    answer:
      "Başvuruyu kurumun kendi sistemi alır. Biz uygunluk skorunu ve proje dosyasını hazırlarız.",
  },
  {
    question: "Tam proje dosyasının fiyatı nereden gelir?",
    answer:
      "Fiyat ödeme ekranında canlı listeden görünür. Satın alma kokpitte tamamlanır.",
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

export default async function HibeVitrinePage() {
  let priceLabel: string | null = null;
  let productNode = null;
  try {
    const vitrine = await loadPublicPricingVitrine();
    priceLabel = vitrine.grantDossier.priceLabel;
    /**
     * H7: katalogda canlı fiyat varsa `Product`/`Offer` şeması basılır. Tek
     * seferlik dijital teslim olduğu için `monthly` **false** (B5 ile aynı kural).
     * Tutar yoksa şema basılmaz — Google'a "fiyatı var" demek dürüstlük ilkesini bozar.
     */
    productNode = pricingProductJsonLd({
      id: vitrine.grantDossier.id,
      name: vitrine.grantDossier.title,
      description: vitrine.grantDossier.summary,
      priceMajor: priceMajorOf(vitrine.grantDossier.amountMinor),
      path: PAGE_SEO.hibe.path,
      monthly: false,
    });
  } catch {
    priceLabel = null;
    productNode = null;
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-8 sm:px-6">
      <JsonLd data={jsonLdDocument([...(productNode ? [productNode] : []), faqPageJsonLd(FAQ)])} />
      <PageHeader
        eyebrow="YetkinHibe"
        title="Hibe uygunluğunu gör, proje dosyasını hazırla"
        description={`${PUBLIC_GRANT_PROGRAM_LIST} çağrıları firma profiline göre eşleşir. Skor, açık çağrılardan hesaplanır. Uygunluk skorunu ve proje dosyasını hazırlarız.`}
      />
      <GrantEligibilityWidget />
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-lg font-semibold">Tam proje dosyası</h2>
        <p className="mt-2 text-sm leading-6">
          {priceLabel
            ? `Fiyat ${priceLabel}. Ödeme PayTR ile kokpitte açılır.`
            : "Fiyat şu an yüklenemedi. Lütfen tekrar dene."}
        </p>
        <div className="mt-4">
          <LinkButton href={buildCitizenRegisterHref("/panel/hibe") as Route}>Kokpite geç</LinkButton>
        </div>
      </section>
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
