import type { Metadata } from "next";
import { KurumsalOpsDeck } from "@/components/kurumsal/ops-deck";
import { PageHeader } from "@/components/ui/page-header";
import {
  parseBridgeKaynak,
  parseBridgeKonu,
  parseBridgePozisyon,
  parseBridgeUzmanlik,
} from "@/lib/kernel/contextual-bridge-params";
import { buildCitizenLoginHref } from "@/lib/kernel/auth/redirects";
import { requirePageSession } from "@/lib/kernel/auth/session";
import { pageMetadata } from "@/lib/copy/seo";
import { suggestKurumsalCriteria } from "@/lib/sales/kurumsal-criteria-suggest";
import { loadKurumsalOfferPrices } from "@/lib/sales/kurumsal-offers";
import {
  assertKurumsalScreeningEntitlementStandalone,
  toKurumsalQuotaPanel,
} from "@/lib/sales/kurumsal-screening-entitlement";
import type { KurumsalQuotaPanel, OwnerJobView } from "@/lib/sales/kurumsal-screening";
import { readKurumsalCheckoutBillingSeed } from "@/lib/sales/kurumsal-checkout-billing";
import { kurumsalSkillCatalog, loadOwnerKurumsalBoard } from "@/lib/sales/kurumsal-screening-load";

export const metadata: Metadata = pageMetadata({
  title: "Kurumsal ilanlar ve mülakat kısa listesi",
  description:
    "Şirketin açtığı ilanlar ve ağırlıklı YetkinCV puanına göre dizilen adaylar. CV özeti yalnız ilan sahibine görünür.",
  path: "/kurumsal/ilanlar",
  robots: { index: false, follow: false },
});

export const dynamic = "force-dynamic";

export default async function KurumsalJobsPage({
  searchParams,
}: {
  searchParams: Promise<{
    pozisyon?: string | string[];
    kaynak?: string | string[];
    uzmanlik?: string | string[];
    konu?: string | string[];
  }>;
}) {
  const session = await requirePageSession();
  const query = await searchParams;
  const initialTitle = parseBridgePozisyon(query.pozisyon);
  /**
   * Denetim (443363f4): `kaynak` burada hiç okunmuyordu. E-Ticaret'ten gelen
   * kullanıcıya aynı ekranda "E-Ticaret'e dön" köprüsü basılıyordu. Artık
   * gelinen merkez şeride geçer ve o hedef düşürülür.
   */
  const bridgeCameFrom = parseBridgeKaynak(query.kaynak);
  const initialVertical = parseBridgeUzmanlik(query.uzmanlik);
  const konu = parseBridgeKonu(query.konu);
  const skills = kurumsalSkillCatalog();
  const suggested =
    bridgeCameFrom === "tezgah" && initialVertical
      ? suggestKurumsalCriteria(skills[initialVertical] ?? [], `${initialTitle} ${konu}`)
      : null;
  const prices = await loadKurumsalOfferPrices();
  let jobs: OwnerJobView[] = [];
  let boardUnavailable = false;
  let quota: KurumsalQuotaPanel = { state: "unknown", used: 0, remaining: 0, quota: 0 };
  try {
    jobs = await loadOwnerKurumsalBoard(session.id);
  } catch {
    boardUnavailable = true;
  }
  try {
    quota = toKurumsalQuotaPanel(await assertKurumsalScreeningEntitlementStandalone(session.id));
  } catch {
    quota = { state: "unknown", used: 0, remaining: 0, quota: 0 };
  }
  const { initialBilling, billingHadSaved } = await readKurumsalCheckoutBillingSeed(session.id);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-4 sm:px-6">
      <PageHeader
        compact
        eyebrow="Kurumsal İK"
        title="İlanlar ve kısa liste"
        description="Açtığın ilanların başvuru bağlantısı ve ağırlıklı puana göre mülakat sırası burada durur."
      />
      <a href="/kurumsal" className="inline-flex text-sm font-semibold text-[var(--safir)]">
        Satış vitrinine dön
      </a>
      <KurumsalOpsDeck
        jobs={jobs}
        skills={skills}
        boardUnavailable={boardUnavailable}
        signedIn
        loginHref={buildCitizenLoginHref("/kurumsal/ilanlar")}
        screeningPrice={prices.jobScreening}
        offerHref="/kurumsal#kurumsal-teklif"
        initialTitle={initialTitle}
        bridgeCameFrom={bridgeCameFrom}
        initialVertical={initialVertical}
        initialCriteria={suggested}
        criteriaSuggested={Boolean(suggested && suggested.keys.length >= 3)}
        quota={quota}
        initialBilling={initialBilling}
        billingHadSaved={billingHadSaved}
      />
    </div>
  );
}
