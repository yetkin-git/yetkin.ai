import { redirect } from "next/navigation";
import { CommerceDown } from "@/components/commerce/commerce-down";
import { CommerceFrame } from "@/components/commerce/commerce-frame";
import { EcommerceOsCockpit } from "@/components/commerce/os-cockpit";
import { PageHeader } from "@/components/ui/page-header";
import { readEcommerceLicenseBand } from "@/lib/commerce/os-license-band";
import { loadOsCockpit } from "@/lib/commerce/os-load";
import { parseCommercePlanUnit } from "@/lib/commerce/plan-offer";
import { commerceLicenseActivateHref, parseOsTab, readPoolPrefill } from "@/lib/commerce/os-rules";
import { parseBridgeKaynak } from "@/lib/kernel/contextual-bridge-params";
import { requirePageSession } from "@/lib/kernel/auth/session";

export default async function EcommerceOsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePageSession();
  const params = await searchParams;
  const rawStore = params.magaza;
  const rawPlan = params.plan;
  const loaded = await loadOsCockpit(session.id, Array.isArray(rawStore) ? rawStore[0] : rawStore);
  if (loaded.kind !== "ok") {
    return (
      <CommerceFrame>
        <CommerceDown />
      </CommerceFrame>
    );
  }

  const requestedPlan = parseCommercePlanUnit(Array.isArray(rawPlan) ? rawPlan[0] : rawPlan);
  if (requestedPlan) {
    redirect(commerceLicenseActivateHref(loaded.view.selectedStoreId, requestedPlan));
  }

  const license = await readEcommerceLicenseBand(
    session.id,
    loaded.view.stores,
    requestedPlan,
  );
  const rawTab = params.sekme;
  const prefill = readPoolPrefill({
    get: (name) => {
      const value = params[name];
      return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
    },
  });

  return (
    <CommerceFrame>
      <PageHeader
        compact
        eyebrow="Yetkin Commerce"
        title="E-Ticaret"
        description="Operasyon paneli — stok, kanal, sipariş ve kargo. Ürün CRUD mağazamda."
      />
      <EcommerceOsCockpit
        initialTab={parseOsTab(Array.isArray(rawTab) ? rawTab[0] : rawTab)}
        prefill={prefill}
        view={loaded.view}
        license={license}
        bridgeCameFrom={parseBridgeKaynak(
          Array.isArray(params.kaynak) ? params.kaynak[0] : params.kaynak,
        )}
      />
    </CommerceFrame>
  );
}
