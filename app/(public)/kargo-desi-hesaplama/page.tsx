import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { ContentNextStepBridge } from "@/components/public/content-next-step-bridge";
import { DesiShippingAuditForm } from "@/components/commerce/desi-shipping-audit-form";
import { PublicHero, TipPanel } from "@/components/ui/public-hero";
import { breadcrumbListJsonLd, jsonLdDocument } from "@/lib/copy/json-ld";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { DESI_SHIPPING_FORMULA_LINE } from "@/lib/commerce/desi-shipping-audit";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { CALCULATOR_NEXT_STEPS } from "@/lib/copy/content-next-step";

export const metadata: Metadata = pageMetadata({
  ...PAGE_SEO.kargoDesi,
  robots: { index: true, follow: true },
});

export default function KargoDesiHesaplamaPage() {
  return (
    <div className="mx-auto w-full max-w-6xl bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.08),transparent_46%)] px-6 pb-16 pt-10">
      <JsonLd
        data={jsonLdDocument([
          breadcrumbListJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "E-Ticaret", path: PAGE_SEO.eTicaret.path },
            { name: "Kargo desi hesaplama", path: PAGE_SEO.kargoDesi.path },
          ]),
        ])}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,0.7fr)]">
        <div className="space-y-4">
          <PublicHero
            eyebrow="Ücretsiz araç"
            title="Kargo desi hesaplama"
            description="En, boy ve yüksekliği yaz. Desiyi ve sektör baremine göre tahmini kargo maliyetini kayıt olmadan gör."
          />
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <DesiShippingAuditForm
              commerceHref="/e-ticaret#eticaret-planlar"
              saveLine={PUBLIC_SEN.eTicaret.profitAuditSave}
            />
          </section>
        </div>
        <TipPanel title="Hesap neye bakar">
          <ul className="grid gap-3">
            <li className="rounded-xl bg-blue-50 px-3 py-2 text-blue-800">
              Desi; en × boy × yükseklik (cm) ÷ 3000 ile bulunur.
            </li>
            <li className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">
              {DESI_SHIPPING_FORMULA_LINE}
            </li>
            <li className="rounded-xl bg-amber-50 px-3 py-2 text-amber-800">
              Gerçek ağırlık desiden büyükse faturalanan desi ağırlığa çıkar.
            </li>
          </ul>
        </TipPanel>
      </div>
      <ContentNextStepBridge step={CALCULATOR_NEXT_STEPS.cargo} />
    </div>
  );
}
