import type { Metadata } from "next";
import { PublicTetkikForm } from "@/components/tezgah/public-tetkik-form";
import { ContentNextStepBridge } from "@/components/public/content-next-step-bridge";
import { PublicHero, TipPanel } from "@/components/ui/public-hero";
import { TETKIK_FREE_RULE_LINE } from "@/lib/copy/free-quota";
import { TETKIK_PAGE_NEXT_STEP } from "@/lib/copy/content-next-step";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";

export const metadata: Metadata = pageMetadata({
  ...PAGE_SEO.tetkik,
  robots: { index: true, follow: true },
});

export default function TetkikPage() {
  return (
    <div className="mx-auto w-full max-w-6xl bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.08),transparent_46%)] px-6 pb-16 pt-10">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,0.7fr)]">
        <div className="space-y-4">
          <PublicHero
            eyebrow="Web Site Analizi"
            title="Siten kaç puan alıyor?"
            description="Sitenin SEO uyumunu, ikna gücünü ve satışa dönüşüm performansını analiz eder; eksikleri hazır çözümlerle sunar."
          />
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <PublicTetkikForm />
          </section>
        </div>
        <TipPanel title="Karnede ne görürsün">
          <ul className="grid gap-3">
            <li className="rounded-xl bg-blue-50 px-3 py-2 text-blue-800">
              Genel sağlık puanı ve ölçülen SEO / ikna / dönüşüm kontrol listesi
            </li>
            <li className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">
              Öncelikli bulgular ve doğrudan uygulanabilir çözümler
            </li>
            <li className="rounded-xl bg-amber-50 px-3 py-2 text-amber-800">
              {TETKIK_FREE_RULE_LINE}
            </li>
          </ul>
        </TipPanel>
      </div>
      <ContentNextStepBridge step={TETKIK_PAGE_NEXT_STEP} />
    </div>
  );
}
