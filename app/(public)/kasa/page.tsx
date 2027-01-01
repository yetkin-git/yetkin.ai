import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/link-button";
import { pageMetadata } from "@/lib/copy/seo";
import { CUZDAN_SEN } from "@/lib/copy/sen-voice/cuzdan";
import { PaytrCheckoutIframe } from "@/components/kernel/paytr-checkout-iframe";
import { tryGetPaytrIframeUrl } from "@/lib/kernel/payments/paytr/iframe-embed";
import {
  WALLET_CHECKOUT_PASSPORT_INVALID,
  WALLET_CHECKOUT_PASSPORT_QUERY,
  verifyWalletCheckoutPassport,
} from "@/lib/kernel/payments/wallet-checkout-passport";

export const metadata: Metadata = pageMetadata({
  title: CUZDAN_SEN.kasaTitle,
  description: CUZDAN_SEN.kasaLead,
  path: "/kasa",
  robots: { index: false, follow: false },
});

export default async function DronKasaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const raw = query[WALLET_CHECKOUT_PASSPORT_QUERY];
  const token = Array.isArray(raw) ? raw[0] : raw;
  const payload = verifyWalletCheckoutPassport(token);
  const iframe = payload ? tryGetPaytrIframeUrl(payload.tok) : null;

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
        {CUZDAN_SEN.kasaTitle}
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-[var(--foreground)]">{CUZDAN_SEN.topUpTitle}</h1>
      {iframe ? (
        <>
          <p className="mt-2 text-sm text-[var(--muted)]">{CUZDAN_SEN.kasaLead}</p>
          <PaytrCheckoutIframe src={iframe} title={CUZDAN_SEN.topUpTitle} />
        </>
      ) : (
        <div
          className="mt-4 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm"
          data-kasa-recovery-card=""
        >
          <p className="text-sm font-medium text-[var(--foreground)]">{WALLET_CHECKOUT_PASSPORT_INVALID}</p>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{CUZDAN_SEN.kasaInvalidRecovery}</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <LinkButton href="/fiyatlandirma" size="sm">
              {CUZDAN_SEN.kasaInvalidCta}
            </LinkButton>
            <LinkButton href="/e-ticaret#eticaret-planlar" variant="secondary" size="sm">
              {CUZDAN_SEN.kasaInvalidCommerceCta}
            </LinkButton>
            <LinkButton href="/login" variant="outline" size="sm">
              {CUZDAN_SEN.kasaInvalidLoginCta}
            </LinkButton>
          </div>
        </div>
      )}
    </div>
  );
}
