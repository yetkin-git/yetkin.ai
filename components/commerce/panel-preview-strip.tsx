import Link from "next/link";
import type { Route } from "next";
import { ProductProofFigure } from "@/components/public/product-proof";
import { cn } from "@/components/ui/cn";
import { productProofById } from "@/lib/copy/product-proof";
import { workflowModule } from "@/lib/rehber/workflows";

const COMMERCE_WORKFLOW = workflowModule("ecommerce");

export function CommercePanelPreviewStrip({ compact = false }: { compact?: boolean }) {
  const steps = COMMERCE_WORKFLOW?.steps.slice(0, 4) ?? [];
  if (steps.length === 0) {
    return null;
  }
  return (
    <section
      className={cn(
        "rounded-[var(--radius-card)] border border-[var(--border)] bg-white/75",
        compact ? "p-4" : "p-5 sm:p-6",
      )}
      data-commerce-panel-preview=""
      data-commerce-panel-preview-compact={compact ? "1" : "0"}
      aria-labelledby={compact ? "commerce-panel-preview-compact-heading" : "commerce-panel-preview-heading"}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--safir-deep)]">
            Panelden 4 adım önizleme
          </p>
          <h2
            id={compact ? "commerce-panel-preview-compact-heading" : "commerce-panel-preview-heading"}
            className="mt-1 text-lg font-semibold text-[var(--foreground)]"
          >
            Kurulumda göreceğin gerçek akış
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Bu şerit örnek ekran akışını gösterir; canlı mağaza verisi içermez.
          </p>
        </div>
        <Link
          href={"/rehber?modul=ecommerce" as Route}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--safir-deep)] underline-offset-4 hover:underline"
        >
          Akışı rehberde incele
        </Link>
      </div>
      <ol className={cn("mt-4 grid gap-3", compact ? "md:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-2 xl:grid-cols-4")}>
        {steps.map((step) => (
          <li
            key={step.order}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/55 p-4"
            data-commerce-panel-preview-step={step.order}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--safir)] text-xs font-bold text-white">
                {step.order}
              </span>
              <span className="text-xs font-medium text-[var(--muted)]">{step.duration}</span>
            </div>
            <h3 className="mt-3 text-sm font-semibold leading-5 text-[var(--foreground)]">{step.title}</h3>
            <p className={cn("mt-2 text-xs leading-5 text-[var(--muted)]", compact ? "line-clamp-5" : "")}>{step.samplePreview}</p>
          </li>
        ))}
      </ol>
      {compact ? null : (
        <div className="mt-5 max-w-3xl" data-commerce-panel-proof="">
          <ProductProofFigure item={productProofById("commerce")} />
        </div>
      )}
    </section>
  );
}
