"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckoutBillingFields } from "@/components/legal/checkout-billing-fields";
import { useCheckoutBilling } from "@/components/legal/use-checkout-billing";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { readCitizenEnvelope } from "@/lib/kernel/http/citizen-json";
import { listMissingCheckoutBillingFieldLabels } from "@/lib/kernel/identity/billing-info";
import { PROFILE_BILLING_PATH, PROFILE_BILLING_SECTION_ID } from "@/lib/kernel/identity/types";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

export function ProfileBillingForm({
  profileFullName = null,
  profilePhone = null,
}: {
  profileFullName?: string | null;
  profilePhone?: string | null;
}) {
  const copy = SEN_VOICE.profil.billing;
  const { form, setForm, hadSaved, hydrated, payload } = useCheckoutBilling({
    fullName: profileFullName,
    phone: profilePhone,
  });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const missing = listMissingCheckoutBillingFieldLabels(form);

  useEffect(() => {
    if (window.location.hash !== `#${PROFILE_BILLING_SECTION_ID}`) {
      return;
    }
    const node = document.getElementById(PROFILE_BILLING_SECTION_ID);
    if (!node) {
      return;
    }
    const focusSection = () => {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    const frame = window.requestAnimationFrame(focusSection);
    const later = window.setTimeout(focusSection, 350);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(later);
    };
  }, [hydrated]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    const billingPayload = payload();
    if (!billingPayload.ok) {
      setError(billingPayload.error);
      setPending(false);
      return;
    }
    const response = await fetch(
      PROFILE_BILLING_PATH,
      withRailApiVersion({
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(billingPayload.billing),
      }),
    );
    const envelope = await readCitizenEnvelope(response);
    setPending(false);
    if (!envelope.ok) {
      setError(envelope.error ?? copy.saveFail);
      return;
    }
    setMessage(copy.saved);
  }

  return (
    <div className="scroll-mt-24" id={PROFILE_BILLING_SECTION_ID}>
      <Card title={copy.title} eyebrow={copy.eyebrow} bodyClassName="text-[var(--foreground)]">
        {hydrated ? (
          missing.length > 0 ? (
            <div
              className="mb-4 rounded-2xl border border-[color-mix(in_srgb,var(--rose)_28%,var(--border))] bg-[color-mix(in_srgb,var(--rose)_8%,var(--surface))] px-3 py-2.5"
              role="status"
              data-billing-missing-guide=""
            >
              <p className="text-sm font-medium text-[var(--foreground)]">
                {copy.missingLead} {missing.join(", ")}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">{copy.missingCta}</p>
            </div>
          ) : (
            <p
              className="mb-4 rounded-2xl border border-[color-mix(in_srgb,var(--safir)_28%,var(--border))] bg-[color-mix(in_srgb,var(--safir)_8%,var(--surface))] px-3 py-2.5 text-sm text-[var(--foreground)]"
              role="status"
              data-billing-ready-guide=""
            >
              {copy.readyHint}
            </p>
          )
        ) : null}
        <p className="mb-4 border-l-4 border-blue-500 pl-3 text-sm text-[var(--muted)]">{copy.intro}</p>
        <form onSubmit={onSubmit} className="space-y-3">
          <CheckoutBillingFields value={form} onChange={setForm} hadSaved={hadSaved} />
          {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
          {message ? (
            <p className="text-sm text-[var(--safir)]" role="status">
              {message}
            </p>
          ) : null}
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? copy.pending : copy.save}
          </Button>
        </form>
      </Card>
    </div>
  );
}
