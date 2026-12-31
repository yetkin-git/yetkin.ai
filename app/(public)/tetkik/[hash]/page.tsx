import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Route } from "next";
import { FreeToolResultBeacon } from "@/components/public/free-tool-result-beacon";
import { LeadCaptureInline } from "@/components/public/lead-capture-inline";
import { IconArrow } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import { PublicHero } from "@/components/ui/public-hero";
import { pageMetadata } from "@/lib/copy/seo";
import { TRIAL_HEADLINE } from "@/lib/pricing/trial-copy";
import { scoreTone } from "@/lib/tezgah/tetkik/analysis";
import { loadPublicTetkikReport, parsePublicTetkikId, publicTetkikPath } from "@/lib/tezgah/tetkik/public-report";
import type { TetkikTechSeoSignal } from "@/lib/tezgah/tetkik/types";

const TECH_SEO_STATUS_LABEL: Record<TetkikTechSeoSignal["status"], string> = {
  found: "Var",
  missing: "Yok",
  unchecked: "Ölçülemedi",
};

const SCORE_BADGE: Record<"good" | "warn" | "bad", string> = {
  good: "inline-flex rounded-2xl bg-emerald-50 px-4 py-2 text-2xl font-semibold text-emerald-700 ring-1 ring-emerald-200",
  warn: "inline-flex rounded-2xl bg-amber-50 px-4 py-2 text-2xl font-semibold text-amber-700 ring-1 ring-amber-200",
  bad: "inline-flex rounded-2xl bg-rose-50 px-4 py-2 text-2xl font-semibold text-rose-700 ring-1 ring-rose-200",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ hash: string }>;
}): Promise<Metadata> {
  const { hash } = await params;
  const id = parsePublicTetkikId(hash);
  const report = id ? await loadPublicTetkikReport(id) : null;
  const path = id ? publicTetkikPath(id) : "/tetkik";
  return pageMetadata({
    title: report ? `${report.score}/100 web site analizi` : "Web Site Analizi raporu",
    description: report?.disclaimer ?? "Paylaşılabilir web site analizi. Skor kodda hesaplanır.",
    path,
    robots: { index: false, follow: true },
  });
}

export default async function TetkikReportPage({
  params,
}: {
  params: Promise<{ hash: string }>;
}) {
  const { hash } = await params;
  const report = await loadPublicTetkikReport(hash);
  if (!report) {
    notFound();
  }
  const tone = scoreTone(report.score);
  const passedCheckCount = report.checks.filter((check) => check.earned >= check.weight).length;
  return (
    <div className="mx-auto w-full max-w-3xl px-6 pb-16 pt-10">
      <FreeToolResultBeacon tool="tetkik" />
      <PublicHero
        eyebrow="Paylaşılabilir Web Site Analizi"
        title={`${report.score} / ${report.maxScore}`}
        description={report.disclaimer}
      >
        <p className={SCORE_BADGE[tone]}>
          {report.score}
          <span className="ml-1 text-base font-medium opacity-70">/ {report.maxScore}</span>
        </p>
      </PublicHero>
      <p className="mt-4 break-all text-sm text-[var(--safir-deep)]">{report.url}</p>
      {report.pageTitle ? <p className="mt-2 text-sm text-[var(--muted)]">Sayfa başlığı: {report.pageTitle}</p> : null}
      <p className="mt-2 text-sm text-[var(--muted)]">
        İlk bayt {report.ttfbMs} ms · HTML {report.htmlBytes} bayt
      </p>
      <ol className="mt-8 space-y-4">
        {report.checks.map((check) => (
          <li
            key={check.id}
            className={
              check.earned >= check.weight
                ? "rounded-2xl border border-emerald-200/80 border-l-4 border-l-emerald-500 bg-white p-4 shadow-sm"
                : "rounded-2xl border border-amber-200/80 border-l-4 border-l-amber-500 bg-white p-4 shadow-sm"
            }
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold">{check.label}</h2>
              <p className="text-sm text-[var(--muted)]">
                {check.earned}/{check.weight}
              </p>
            </div>
            {check.detail ? <p className="mt-1 text-sm text-[var(--muted)]">{check.detail}</p> : null}
            {check.opportunity ? <p className="mt-2 text-sm leading-6">{check.opportunity}</p> : null}
          </li>
        ))}
      </ol>
      {report.techSeo && report.techSeo.length > 0 ? (
        <section className="mt-8" data-tetkik-public-tech-seo="">
          <h2 className="mb-3 text-base font-semibold">Teknik SEO sinyalleri</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {report.techSeo.map((row) => (
              <li
                key={row.id}
                className="rounded-2xl border border-[var(--border)] bg-white p-4"
                data-tetkik-tech-seo-signal={row.id}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{row.label}</h3>
                  <span className="text-xs font-semibold text-[var(--muted)]">{TECH_SEO_STATUS_LABEL[row.status]}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{row.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="mt-8 rounded-2xl border border-[var(--border)] p-5">
        <h2 className="text-lg font-semibold">{report.action.title}</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{report.action.body}</p>
      </section>
      <aside className="mt-8 rounded-2xl bg-slate-950 px-5 py-5 text-white" data-tetkik-commerce-bridge="">
        <h2 className="text-base font-semibold leading-7">Analizdeki açıkları pazaryeri operasyonunla kapat</h2>
        <p className="mt-2 text-sm leading-6 text-slate-200">
          Trendyol, Hepsiburada, Amazon TR ve N11 sipariş ve stoğunu tek panelde yönetmek için E-Ticaret planını seçebilirsin.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <LinkButton
            href={"/e-ticaret#eticaret-planlar" as Route}
            size="lg"
            data-sem-kind="commerce"
            data-sem-surface="tetkik_report"
            data-sem-item="commerce:plan-picker"
            data-sem-intent="choose_plan"
          >
            Planını seç
            <IconArrow className="h-3.5 w-3.5" />
          </LinkButton>
          <p className="basis-full text-sm leading-6 text-slate-200">
            İlk ay tanışma fiyatı hakkın varsa: {TRIAL_HEADLINE}.
          </p>
        </div>
      </aside>
      <div className="mt-8">
        <LeadCaptureInline
          source="tetkik"
          context={{
            score: report.score,
            maxScore: report.maxScore,
            passedCheckCount,
            totalCheckCount: report.checks.length,
            ttfbMs: report.ttfbMs,
            htmlBytes: report.htmlBytes,
            techSeoCount: report.techSeo?.length ?? 0,
          }}
        />
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <LinkButton href={"/tezgah?tool=dukkan" as Route}>
          Bu Sitenin Eksiklerini Yenile — Ücretsiz Vitrin Oluştur
          <IconArrow className="h-3.5 w-3.5" />
        </LinkButton>
        <LinkButton href={"/tezgah?tool=tetkik" as Route} variant="outline">
          Kendi Siteni Ücretsiz Analiz Et
        </LinkButton>
      </div>
    </div>
  );
}
