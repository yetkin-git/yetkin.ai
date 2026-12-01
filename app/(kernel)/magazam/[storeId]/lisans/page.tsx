import { notFound } from "next/navigation";
import { CommerceDown } from "@/components/commerce/commerce-down";
import { CommerceFrame } from "@/components/commerce/commerce-frame";
import { formatCockpitWhen } from "@/components/commerce/when";
import { LicenseCheckout } from "@/components/commerce/license-checkout";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { loadLicensePlanOptions, loadOwnerLicense, loadOwnerStore } from "@/lib/commerce/cockpit-load";
import { parseCommercePlanUnit } from "@/lib/commerce/plan-offer";
import { requirePageSession } from "@/lib/kernel/auth/session";
import { formatMinor } from "@/lib/kernel/money/format";

export default async function MagazamLicensePage({
  params,
  searchParams,
}: {
  params: Promise<{ storeId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePageSession();
  const { storeId } = await params;
  const query = await searchParams;
  const rawPlan = Array.isArray(query.plan) ? query.plan[0] : query.plan;
  /**
   * H1: `?plan=` yoksa **`null`** kalır. Eski kod burada `growth`'a düşüp
   * kullanıcıyı 3.990 TL'ye kilitliyordu. Artık ekran üç paketi seçtirir.
   */
  const planUnit = parseCommercePlanUnit(rawPlan);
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
  const [license, planOptions] = await Promise.all([
    loadOwnerLicense(session.id, storeId, planUnit),
    loadLicensePlanOptions(),
  ]);
  if (license.kind === "missing") {
    notFound();
  }
  if (license.kind === "down") {
    return (
      <CommerceFrame storeId={store.value.id}>
        <CommerceDown />
      </CommerceFrame>
    );
  }
  const copy = SEN_VOICE.magazam;
  const phase =
    license.value.phase === "open"
      ? license.value.status === "TRIALING"
        ? license.value.trialDaysLeft != null
          ? copy.trialRemaining(license.value.trialDaysLeft)
          : copy.licenseTrial
        : copy.licenseOpen
      : license.value.phase === "pending"
        ? copy.licensePending
        : license.value.phase === "closed"
          ? copy.licenseClosed
          : copy.licenseAbsent;

  return (
    <CommerceFrame storeId={store.value.id}>
      <PageHeader eyebrow={copy.eyebrow} title={copy.licenseTitle} description={copy.licenseDescription} />
      <Card title={phase}>
        <LicenseCheckout
          storeId={store.value.id}
          license={license.value}
          planCode={planUnit}
          planOptions={planOptions}
          expiresLabel={license.value.expiresAt ? formatCockpitWhen(license.value.expiresAt) : null}
          amountLabel={
            license.value.amountMinor == null ? null : formatMinor(license.value.amountMinor, "TRY")
          }
        />
      </Card>
    </CommerceFrame>
  );
}
