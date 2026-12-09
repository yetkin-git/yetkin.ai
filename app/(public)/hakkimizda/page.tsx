import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { IconCheck } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import { PublicHero } from "@/components/ui/public-hero";
import { LegalEntityColophon, LegalHonestyCard, LegalSupportEmailLine } from "@/components/legal/legal-section-articles";
import {
  LEGAL_ABOUT_LEAD,
  LEGAL_ABOUT_STORY,
  LEGAL_ABOUT_TITLE,
  LEGAL_ACTIVITY_SCOPE_BODY,
  LEGAL_ENTITY,
  LEGAL_ENTITY_VKN,
  LEGAL_HONESTY_PRINCIPLES,
} from "@/lib/copy/legal-launch";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";

export const metadata: Metadata = pageMetadata(PAGE_SEO.about);

const ABOUT_HERO_DESCRIPTION =
  "KOBİ’lerin günlük iş yükünü azaltmak ve iş süreçlerini hızlandırmak için kurulduk.";

export default function AboutPage() {
  return (
    <main className="relative mx-auto max-w-3xl px-6 pb-20 pt-16">
      <div className="relative space-y-6">
        <PublicHero
          eyebrow={LEGAL_ABOUT_TITLE}
          title={LEGAL_ABOUT_TITLE}
          description={ABOUT_HERO_DESCRIPTION}
        >
          <LinkButton href="/tezgah" size="lg" variant="success">
            Tezgâhı Ücretsiz Dene
          </LinkButton>
        </PublicHero>
        <LegalHonestyCard />
        <Card title={LEGAL_HONESTY_PRINCIPLES.title} eyebrow="Dürüstlük">
          <p className="text-sm leading-6 text-slate-600">{LEGAL_HONESTY_PRINCIPLES.lead}</p>
          <ul className="mt-3 grid gap-2">
            {LEGAL_HONESTY_PRINCIPLES.items.map((item) => (
              <li key={item} className="flex items-start gap-2 text-base leading-relaxed text-slate-700">
                <IconCheck className="mt-1.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Kurumsal kimlik">
          <p className="text-base leading-relaxed text-slate-700">{LEGAL_ABOUT_LEAD}</p>
        </Card>
        <Card title="Faaliyet konusu">
          <p className="text-base leading-relaxed text-slate-700">{LEGAL_ACTIVITY_SCOPE_BODY}</p>
        </Card>
        <Card title="Platform hikâyesi">
          <div className="space-y-3 text-base leading-relaxed text-slate-700">
            {LEGAL_ABOUT_STORY.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </Card>
        <Card title="Resmi künye">
          <dl className="space-y-3" data-nosnippet="">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                Ticari unvan
              </dt>
              <dd>{LEGAL_ENTITY.tradeName}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                Vergi Dairesi / VKN
              </dt>
              <dd>{LEGAL_ENTITY_VKN}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                MERSİS No
              </dt>
              <dd>{LEGAL_ENTITY.mersis}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Adres</dt>
              <dd>{LEGAL_ENTITY.address}</dd>
            </div>
          </dl>
        </Card>
        <LegalSupportEmailLine />
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/tezgah" variant="success" size="sm">
            Tezgâhı Ücretsiz Dene
          </LinkButton>
          <LinkButton href="/iletisim" variant="outline" size="sm">
            İletişim
          </LinkButton>
          <LinkButton href="/legal" variant="outline" size="sm">
            Yasal metinler
          </LinkButton>
          <LinkButton href="/" variant="outline" size="sm">
            Ana sayfa
          </LinkButton>
        </div>
        <LegalEntityColophon />
      </div>
    </main>
  );
}
