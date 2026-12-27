import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { PublicHero } from "@/components/ui/public-hero";
import { LegalEntityColophon, LegalHonestyCard, LegalSupportEmailLine } from "@/components/legal/legal-section-articles";
import { SupportContactForm } from "@/components/public/support-contact-form";
import {
  LEGAL_ACTIVITY_SCOPE_BODY,
  LEGAL_DATA_CONTROLLER_SUMMARY,
  LEGAL_ENTITY,
  LEGAL_ENTITY_VKN,
  LEGAL_RETENTION_SUMMARY,
  LEGAL_WHATSAPP_HREF,
} from "@/lib/copy/legal-launch";
import { PILOT_CONTACT_MESSAGE, PILOT_CONTACT_SUBJECT } from "@/lib/copy/pilot-program";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { getSession } from "@/lib/kernel/auth/session";
import { loadIdentityBoard } from "@/lib/kernel/identity/load";

export const metadata: Metadata = pageMetadata(PAGE_SEO.contact);

const CONTACT_HERO_DESCRIPTION =
  "Merhaba — buradayız. Destek talebine ve kurumsal başvuruya genelde 1 iş günü içinde dönüş yapılır. Aşağıdaki kanallardan yazman yeterli.";

type ContactSearchParams = {
  konu?: string | string[];
  mesaj?: string | string[];
};

function firstQueryValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function contactPrefill(query: ContactSearchParams): {
  defaultSubject: string;
  defaultMessage: string;
  pilot: boolean;
} {
  const rawSubject = firstQueryValue(query.konu).trim();
  const rawMessage = firstQueryValue(query.mesaj);
  const pilot = rawSubject.toLowerCase() === "pilot";
  const fallbackMessage = pilot ? PILOT_CONTACT_MESSAGE : "";
  return {
    defaultSubject: (pilot ? PILOT_CONTACT_SUBJECT : rawSubject).slice(0, 300),
    defaultMessage: (rawMessage.trim().length > 0 ? rawMessage : fallbackMessage).slice(0, 20000),
    pilot,
  };
}

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<ContactSearchParams>;
}) {
  const [session, query] = await Promise.all([getSession().catch(() => null), searchParams]);
  const { defaultSubject, defaultMessage, pilot } = contactPrefill(query);
  const board = session ? await loadIdentityBoard(session.id).catch(() => null) : null;
  const defaultName = (board?.user?.displayName ?? "").trim().slice(0, 120);
  const defaultEmail = (board?.user?.email ?? session?.email ?? "").trim().slice(0, 320);

  return (
    <div className="relative mx-auto max-w-3xl px-6 pb-20 pt-8">
      <div className="relative space-y-6">
        <PublicHero eyebrow="İletişim" title="İletişim" description={CONTACT_HERO_DESCRIPTION} />
        <SupportContactForm
          defaultName={defaultName}
          defaultEmail={defaultEmail}
          defaultSubject={defaultSubject}
          defaultMessage={defaultMessage}
          showPilotFields={pilot}
        />
        <Card title="Hızlı destek kanalları">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <LegalSupportEmailLine />
            <p className="text-sm text-[var(--foreground)]">
              WhatsApp destek:{" "}
              <a
                href={LEGAL_WHATSAPP_HREF}
                className="inline-flex min-h-11 items-center font-semibold text-[var(--safir-deep)] hover:underline"
                data-sem-kind="whatsapp"
                data-sem-surface="contact_page"
                data-sem-target="support_whatsapp"
              >
                {LEGAL_ENTITY.whatsappDisplay}
              </a>
            </p>
          </div>
        </Card>
        <LegalHonestyCard />
        <Card title="Faaliyet konusu">
          <p className="text-base leading-relaxed text-slate-700">{LEGAL_ACTIVITY_SCOPE_BODY}</p>
        </Card>
        <Card title="Resmi şirket bilgileri">
          <dl className="space-y-3" data-nosnippet="">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                Marka
              </dt>
              <dd>{LEGAL_ENTITY.brandName}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                Ticari unvan
              </dt>
              <dd>{LEGAL_ENTITY.tradeName}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                Vergi Dairesi
              </dt>
              <dd>{LEGAL_ENTITY.taxOffice}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">VKN</dt>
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
        <Card title="Veri sorumlusu">
          <div className="space-y-3 text-sm leading-6 text-[var(--foreground)]">
            <p>{LEGAL_DATA_CONTROLLER_SUMMARY}</p>
            <p>{LEGAL_RETENTION_SUMMARY}</p>
          </div>
        </Card>
        <Card title="Tahsilat">
          <p className="text-sm leading-6 text-[var(--foreground)]">
            Tahsilatın tek kanalı Yetkili Ödeme Kuruluşudur. Havale veya EFT ile tahsilat yapılmaz.
          </p>
        </Card>
        <Card title="Hesap içi kanal">
          <div className="space-y-3">
            <p>
              Oturumlu hesapta bildirim ve kayıtlı e-posta aynı talebi taşır. Ödeme itirazları
              (kart tahsilatı) Yetkili Ödeme Kuruluşunun kendi kanalları ve platform iade
              kurallarıyla birlikte okunur.
            </p>
          </div>
        </Card>
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/hakkimizda" variant="outline" size="sm">
            Hakkımızda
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
    </div>
  );
}
