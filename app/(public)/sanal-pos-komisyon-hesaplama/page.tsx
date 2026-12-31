import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { ContentNextStepBridge } from "@/components/public/content-next-step-bridge";
import { PosFeeAuditForm } from "@/components/commerce/pos-fee-audit-form";
import { PublicHero, TipPanel } from "@/components/ui/public-hero";
import { breadcrumbListJsonLd, jsonLdDocument } from "@/lib/copy/json-ld";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { POS_FEE_FORMULA_LINE } from "@/lib/commerce/pos-fee-audit";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { CALCULATOR_NEXT_STEPS } from "@/lib/copy/content-next-step";

export const metadata: Metadata = pageMetadata({
  ...PAGE_SEO.sanalPosKomisyon,
  robots: { index: true, follow: true },
});

export default function SanalPosKomisyonHesaplamaPage() {
  return (
    <div className="mx-auto w-full max-w-6xl bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.08),transparent_46%)] px-6 pb-16 pt-10">
      <JsonLd
        data={jsonLdDocument([
          breadcrumbListJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "E-Ticaret", path: PAGE_SEO.eTicaret.path },
            { name: "Sanal POS komisyon hesaplama", path: PAGE_SEO.sanalPosKomisyon.path },
          ]),
        ])}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,0.7fr)]">
        <div className="space-y-4">
          <PublicHero
            eyebrow="Ücretsiz araç"
            title="Sanal POS komisyon hesaplama"
            description="Satış tutarı, komisyon oranı, sabit ücret ve taksiti yaz. Net tahsilatı ve efektif maliyeti kayıt olmadan gör."
          />
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <PosFeeAuditForm
              commerceHref="/e-ticaret#eticaret-planlar"
              saveLine={PUBLIC_SEN.eTicaret.profitAuditSave}
            />
          </section>
        </div>
        <TipPanel title="Hesap neye bakar">
          <ul className="grid gap-3">
            <li className="rounded-xl bg-blue-50 px-3 py-2 text-blue-800">
              Yüzde komisyon, brüt satış üzerinden düşer.
            </li>
            <li className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">
              {POS_FEE_FORMULA_LINE}
            </li>
            <li className="rounded-xl bg-amber-50 px-3 py-2 text-amber-800">
              Taksitte ek maliyet tahmini; panelindeki oranı sen yazarsın.
            </li>
          </ul>
        </TipPanel>
      </div>
      <ContentNextStepBridge step={CALCULATOR_NEXT_STEPS.pos} />
    </div>
  );
}
