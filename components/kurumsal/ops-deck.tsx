import { KurumsalRoadmapCards } from "@/components/kurumsal/roadmap-cards";
import { KurumsalScreeningCockpit } from "@/components/kurumsal/screening-cockpit";
import type { KurumsalOfferQuote } from "@/lib/sales/kurumsal-offers";
import type {
  KurumsalJobVerticalId,
  KurumsalQuotaPanel,
  KurumsalSkillCatalog,
  OwnerJobView,
} from "@/lib/sales/kurumsal-screening";
import type { BridgeKaynak } from "@/lib/kernel/contextual-bridge-params";
import type { CheckoutBillingFormState } from "@/lib/kernel/identity/billing-info";

export function KurumsalOpsDeck({
  jobs,
  skills,
  boardUnavailable,
  signedIn,
  loginHref,
  screeningPrice,
  offerHref,
  initialTitle = "",
  bridgeCameFrom = null,
  initialVertical = null,
  initialCriteria = null,
  criteriaSuggested = false,
  quota = null,
  initialBilling,
  billingHadSaved = false,
}: {
  jobs: OwnerJobView[];
  skills: KurumsalSkillCatalog;
  boardUnavailable: boolean;
  signedIn: boolean;
  loginHref: string;
  screeningPrice: KurumsalOfferQuote;
  offerHref: string;
  initialTitle?: string;
  bridgeCameFrom?: BridgeKaynak | null;
  initialVertical?: KurumsalJobVerticalId | null;
  initialCriteria?: { keys: string[]; weights: Record<string, string> } | null;
  criteriaSuggested?: boolean;
  quota?: KurumsalQuotaPanel | null;
  initialBilling?: CheckoutBillingFormState;
  billingHadSaved?: boolean;
}) {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-3" data-kurumsal-ops="center">
      <KurumsalScreeningCockpit
        jobs={jobs}
        skills={skills}
        boardUnavailable={boardUnavailable}
        signedIn={signedIn}
        loginHref={loginHref}
        screeningPrice={screeningPrice}
        initialTitle={initialTitle}
        bridgeCameFrom={bridgeCameFrom}
        initialVertical={initialVertical}
        initialCriteria={initialCriteria}
        criteriaSuggested={criteriaSuggested}
        quota={quota}
        initialBilling={initialBilling}
        billingHadSaved={billingHadSaved}
      />
      <KurumsalRoadmapCards offerHref={offerHref} />
    </div>
  );
}
