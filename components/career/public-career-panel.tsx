import type { ReactNode } from "react";
import type { Route } from "next";
import { CareerPathBar } from "@/components/career/career-path-bar";
import { SampleCertificate } from "@/components/career/sample-certificate";
import { YetkinCvStation } from "@/components/career/yetkincv-station";
import { JsonLd } from "@/components/seo/json-ld";
import { LandingFaq } from "@/components/seo/landing-faq";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { faqPageJsonLd, jsonLdDocument } from "@/lib/copy/json-ld";
import { CAREER_LANDING_FAQ } from "@/lib/copy/sem-keywords";
import { SEN_VOICE } from "@/lib/copy/sen-voice";

/** Oturumsuz Kariyer. Kişisel vize defteri ve kimlik burada yok. */
export function PublicCareerPanel({ plan }: { plan?: ReactNode }) {
  const copy = SEN_VOICE.career.publicRoom;

  return (
    <RoomFrame data-public-view="career">
      <JsonLd data={jsonLdDocument([faqPageJsonLd(CAREER_LANDING_FAQ)])} />
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        description={copy.lead}
        actions={
          <div className="flex flex-wrap gap-2">
            <LinkButton href={copy.examHref as Route} size="sm">
              {copy.examCta}
            </LinkButton>
            <LinkButton href="/vize" variant="outline" size="sm">
              {copy.verifyCta}
            </LinkButton>
            <LinkButton href="/login" variant="secondary" size="sm">
              {copy.loginCta}
            </LinkButton>
          </div>
        }
      />
      <p className="text-sm leading-6 text-[var(--foreground)]">{copy.coachNote}</p>
      <CareerPathBar done={[false, false, false, false]} />
      <YetkinCvStation signedIn={false} />
      {plan}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        <SampleCertificate />
        <Card title={copy.stepsTitle}>
          <p className="text-[var(--foreground)]">{copy.stepsLead}</p>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-[var(--foreground)]">
            {copy.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="mt-5">
            <LinkButton href="/vize" size="sm">
              {copy.verifyCta}
            </LinkButton>
          </div>
        </Card>
      </div>
      <LandingFaq heading={SEN_VOICE.career.faqHeading} items={CAREER_LANDING_FAQ} />
    </RoomFrame>
  );
}
