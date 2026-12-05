import type { Metadata, Route } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { MarketplaceProfitAuditForm } from "@/components/commerce/marketplace-profit-audit-form";
import { PublicHero, TipPanel } from "@/components/ui/public-hero";
import { breadcrumbListJsonLd, jsonLdDocument } from "@/lib/copy/json-ld";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { CONTRIBUTION_FORMULA_LINE } from "@/lib/commerce/marketplace-profit-audit";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";

export const metadata: Metadata = pageMetadata({
  ...PAGE_SEO.pazaryeriKar,
  robots: { index: true, follow: true },
});

export default function PazaryeriKarHesaplamaPage() {
  const registerHref = buildCitizenRegisterHref("/panel/e-ticaret") as Route;

  return (
    <main className="mx-auto w-full max-w-6xl bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.08),transparent_46%)] px-6 pb-16 pt-10">
      <JsonLd
        data={jsonLdDocument([
          breadcrumbListJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "E-Ticaret", path: PAGE_SEO.eTicaret.path },
            { name: "Pazaryeri kâr hesaplama", path: PAGE_SEO.pazaryeriKar.path },
          ]),
        ])}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,0.7fr)]">
        <div className="space-y-4">
          <PublicHero
            eyebrow="Ücretsiz araç"
            title="Pazaryeri kârını hemen gör"
            description="Satış fiyatı, maliyet, kargo ve komisyonu yaz. Kesintiyi, tahmini katkı kârını ve başabaş fiyatını kayıt olmadan gör."
          />
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <MarketplaceProfitAuditForm
              registerHref={registerHref}
              commerceHref="/e-ticaret"
              saveLine={PUBLIC_SEN.eTicaret.profitAuditSave}
            />
          </section>
        </div>
        <TipPanel title="Hesap neye bakar">
          <ul className="grid gap-3">
            <li className="rounded-xl bg-blue-50 px-3 py-2 text-blue-800">
              Komisyon, KDV dahil satış fiyatından girdiğin yüzde kadar düşer.
            </li>
            <li className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">
              {CONTRIBUTION_FORMULA_LINE}
            </li>
            <li className="rounded-xl bg-amber-50 px-3 py-2 text-amber-800">
              Başabaş, zarar etmemek için gereken en düşük satış fiyatıdır.
            </li>
          </ul>
        </TipPanel>
      </div>
    </main>
  );
}
