import type { Metadata } from "next";
import Link from "next/link";
import { SampleCertificate } from "@/components/career/sample-certificate";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { PublicHero } from "@/components/ui/public-hero";
import { LegalBackToHome } from "@/components/legal/legal-back-to-home";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { CAREER_SEN } from "@/lib/copy/sen-voice/career";
import { JsonLd } from "@/components/seo/json-ld";
import { LandingFaq } from "@/components/seo/landing-faq";
import { faqPageJsonLd, jsonLdDocument } from "@/lib/copy/json-ld";
import { VIZE_LANDING_FAQ } from "@/lib/copy/sem-keywords";

export const metadata: Metadata = pageMetadata(PAGE_SEO.publicTalent);

/**
 * `/vize` kamu açılış sayfası — Faz 2 CRO.
 *
 * Üç özdeş `/career` butonu yerine: örnek kart önizlemesi, "nasıl doğrularım /
 * nasıl kendi kartımı alırım" akışı ve tek birincil CTA. İkincil yol metin
 * bağlantısıdır; doğrulayan taraf için vitrin keşfi açık kalır.
 */
export default function PublicTalentLandingPage() {
  const copy = CAREER_SEN.publicPage;
  return (
    <main className="relative mx-auto max-w-3xl px-6 pb-20 pt-16">
      <div className="relative space-y-6">
        <LegalBackToHome />
        <PublicHero eyebrow={copy.eyebrow} title={copy.landingTitle} description={copy.landingLead} />
        <JsonLd data={jsonLdDocument([faqPageJsonLd(VIZE_LANDING_FAQ)])} />
        <SampleCertificate />
        <Card>
          <h2 className="text-base font-semibold tracking-tight text-[var(--foreground)]">
            {copy.landingStepsTitle}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{copy.landingStepsLead}</p>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-[var(--foreground)]">
            {copy.landingSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-4 text-sm leading-6 text-[var(--muted)]">{copy.privacy}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <LinkButton href="/career" size="sm">
              {copy.landingPrimaryCta}
            </LinkButton>
            <Link
              href="/career/vitrin"
              className="text-sm font-semibold text-[var(--safir-deep)] hover:underline"
            >
              {copy.vitrineCta}
            </Link>
          </div>
        </Card>
        <LandingFaq heading={copy.faqHeading} items={VIZE_LANDING_FAQ} />
      </div>
    </main>
  );
}
