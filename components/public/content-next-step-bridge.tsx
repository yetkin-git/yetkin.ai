import type { Route } from "next";
import Link from "next/link";
import { IconArrow } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import type { ContentNextStep } from "@/lib/copy/content-next-step";
import { commerceStarterPriceAnchorLine, loadPublicPricingVitrine } from "@/lib/pricing/public-vitrine";

/**
 * İçerik/ücretsiz araç gövde sonu köprüsü. Sunucu bileşenidir; istemci
 * bundle'ına girmez. Ticari hedeflerde fiyat çapası canlı katalogdan okunur.
 */
export async function ContentNextStepBridge({ step }: { step: ContentNextStep }) {
  let priceLine: string | null = null;
  if (step.kind === "commerce") {
    const vitrine = await loadPublicPricingVitrine().catch(() => null);
    priceLine = commerceStarterPriceAnchorLine(
      vitrine?.commercePlans.find((plan) => plan.id === "commerce:starter"),
    );
  }

  return (
    <aside
      className="mt-10 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-950 to-blue-950 p-5 text-white shadow-sm"
      data-content-next-step={step.id}
      data-content-next-step-kind={step.kind}
      aria-labelledby={`next-step-${step.id.replace(/[^a-z0-9]+/giu, "-")}`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-200">Sonraki adım</p>
      <h2 id={`next-step-${step.id.replace(/[^a-z0-9]+/giu, "-")}`} className="mt-2 text-lg font-semibold tracking-tight">
        {step.title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200">{step.body}</p>
      {priceLine ? (
        <p className="mt-3 text-sm font-semibold leading-6 text-emerald-200" data-commerce-price-anchor="">
          {priceLine}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <LinkButton href={step.href as Route} prefetch={false} variant="secondary" size="md">
          {step.cta}
          <IconArrow className="h-3.5 w-3.5" />
        </LinkButton>
        {step.secondaryHref && step.secondaryCta ? (
          <Link
            href={step.secondaryHref as Route}
            prefetch={false}
            className="inline-flex min-h-10 items-center text-sm font-semibold text-blue-100 underline-offset-4 hover:underline"
          >
            {step.secondaryCta}
          </Link>
        ) : null}
      </div>
    </aside>
  );
}
