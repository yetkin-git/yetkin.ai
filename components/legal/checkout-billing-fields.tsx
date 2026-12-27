"use client";

import { useId, useState } from "react";
import {
  CHECKOUT_BILLING_COPY,
  checkoutBillingSummaryLine,
  isCheckoutBillingComplete,
  type CheckoutBillingFormState,
} from "@/lib/kernel/identity/billing-info";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function CheckoutBillingFields({
  value,
  onChange,
  hadSaved = false,
  collapsible = false,
  tcknHint,
}: {
  value: CheckoutBillingFormState;
  onChange: (next: CheckoutBillingFormState) => void;
  hadSaved?: boolean;
  /** Kasa: kayıtlı künye varsa formu gizle; profil her zaman açık kalır. */
  collapsible?: boolean;
  tcknHint?: string;
}) {
  const copy = CHECKOUT_BILLING_COPY;
  const typeName = useId();
  const individual = value.invoiceType === "individual";
  const [editing, setEditing] = useState(false);
  const complete = isCheckoutBillingComplete(value);
  const collapsed = collapsible && hadSaved && complete && !editing;

  function patch(partial: Partial<CheckoutBillingFormState>) {
    onChange({ ...value, ...partial });
  }

  if (collapsed) {
    return (
      <div
        className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 px-3 py-2.5"
        data-checkout-billing-collapsed=""
      >
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{copy.legend}</p>
          <p className="mt-0.5 truncate text-sm font-medium text-[var(--foreground)]">
            {checkoutBillingSummaryLine(value)}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--muted)]">{copy.useSaved}</p>
        </div>
        <button
          type="button"
          className="shrink-0 text-xs font-semibold text-[var(--safir-deep)] hover:underline"
          onClick={() => setEditing(true)}
        >
          {copy.change}
        </button>
      </div>
    );
  }

  return (
    <fieldset className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
      <legend className="px-1 text-sm font-semibold text-[var(--foreground)]">{copy.legend}</legend>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={copy.legend}>
        <label
          data-selected={individual ? "true" : "false"}
          className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm font-semibold transition-[border-color,background] data-[selected=true]:border-[var(--safir)] data-[selected=true]:bg-[color-mix(in_srgb,var(--safir)_10%,var(--surface))]"
        >
          <input
            type="radio"
            name={typeName}
            className="accent-[var(--safir)]"
            checked={individual}
            onChange={() => patch({ invoiceType: "individual" })}
          />
          {copy.individual}
        </label>
        <label
          data-selected={!individual ? "true" : "false"}
          className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm font-semibold transition-[border-color,background] data-[selected=true]:border-[var(--safir)] data-[selected=true]:bg-[color-mix(in_srgb,var(--safir)_10%,var(--surface))]"
        >
          <input
            type="radio"
            name={typeName}
            className="accent-[var(--safir)]"
            checked={!individual}
            onChange={() => patch({ invoiceType: "corporate" })}
          />
          {copy.corporate}
        </label>
      </div>
      {hadSaved ? <p className="text-[11px] leading-relaxed text-[var(--muted)]">{copy.savedHint}</p> : null}
      {individual ? null : (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/60 px-3 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
          {copy.corporatePurpose}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {individual ? (
          <Label>
            {copy.fullName}
            <Input
              value={value.fullName}
              onChange={(event) => patch({ fullName: event.target.value })}
              autoComplete="name"
              required
              maxLength={120}
            />
          </Label>
        ) : (
          <Label className="md:col-span-2">
            {copy.companyTitle}
            <Input
              value={value.companyTitle}
              onChange={(event) => patch({ companyTitle: event.target.value })}
              autoComplete="organization"
              required
              maxLength={200}
            />
          </Label>
        )}
        {individual ? null : (
          <Label>
            {copy.taxOffice}
            <Input
              value={value.taxOffice}
              onChange={(event) => patch({ taxOffice: event.target.value })}
              required
              maxLength={120}
            />
          </Label>
        )}
        {individual ? null : (
          <Label>
            {copy.vkn}
            <Input
              value={value.vkn}
              onChange={(event) => patch({ vkn: event.target.value.replace(/\D/g, "").slice(0, 10) })}
              inputMode="numeric"
              autoComplete="off"
              required
              maxLength={10}
              minLength={10}
            />
            <span className="mt-1 block text-[11px] font-normal text-[var(--muted)]">{copy.vknHint}</span>
          </Label>
        )}
        <Label>
          {copy.phone}
          <Input
            type="tel"
            value={value.phone}
            onChange={(event) => patch({ phone: event.target.value.replace(/[^\d+\s]/g, "").slice(0, 16) })}
            autoComplete="tel"
            inputMode="tel"
            required
            maxLength={16}
          />
          <span className="mt-1 block text-[11px] font-normal text-[var(--muted)]">{copy.phoneHint}</span>
        </Label>
        {individual ? (
          <Label>
            {copy.tckn}
            <Input
              value={value.tckn}
              onChange={(event) => patch({ tckn: event.target.value.replace(/\D/g, "").slice(0, 11) })}
              inputMode="numeric"
              autoComplete="off"
              maxLength={11}
              data-checkout-tckn-optional=""
            />
            <span className="mt-1 block text-[11px] font-normal text-[var(--muted)]">{tcknHint ?? copy.tcknHint}</span>
          </Label>
        ) : null}
        <Label className="md:col-span-2">
          {copy.address}
          <Textarea
            className="mt-1"
            value={value.address}
            onChange={(event) => patch({ address: event.target.value })}
            autoComplete="street-address"
            required
            rows={2}
            maxLength={500}
          />
        </Label>
      </div>
    </fieldset>
  );
}
