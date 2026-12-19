import { notFound } from "next/navigation";
import { CommerceDown } from "@/components/commerce/commerce-down";
import { CommerceFrame } from "@/components/commerce/commerce-frame";
import { SetupWizard } from "@/components/commerce/setup-wizard";
import { PageHeader } from "@/components/ui/page-header";
import { MAGAZAM_SEN } from "@/lib/copy/sen-voice/magazam";
import { loadOwnerStore } from "@/lib/commerce/cockpit-load";
import { requirePageSession } from "@/lib/kernel/auth/session";

export default async function MagazamSetupPage({ params }: { params: Promise<{ storeId: string }> }) {
  const session = await requirePageSession();
  const { storeId } = await params;
  const store = await loadOwnerStore(session.id, storeId);
  if (store.kind === "missing") {
    notFound();
  }
  if (store.kind === "down") {
    return (
      <CommerceFrame>
        <CommerceDown />
      </CommerceFrame>
    );
  }
  const copy = MAGAZAM_SEN.setup;
  return (
    <CommerceFrame storeId={store.value.id}>
      <PageHeader eyebrow={MAGAZAM_SEN.eyebrow} title={copy.title} description={copy.description} />
      <SetupWizard storeId={store.value.id} />
    </CommerceFrame>
  );
}
