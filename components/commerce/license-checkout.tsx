"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { commerceMutate } from "@/components/commerce/api";
import { PaytrCheckoutIframe } from "@/components/kernel/paytr-checkout-iframe";
import { CheckoutConsentFields } from "@/components/legal/checkout-consent-fields";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/components/ui/cn";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import {
  CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD,
} from "@/lib/kernel/legal/checkout-consent";
import { readPaytrIframeSrcFromCheckout } from "@/lib/kernel/payments/paytr/iframe-embed";
import { formatMinor } from "@/lib/kernel/money/format";
import { COMMERCE_TRIAL_VERIFY_MINOR } from "@/lib/commerce/subscription-lifecycle";
import {
  TRIAL_BADGE,
  TRIAL_CANCEL_LINE,
  TRIAL_CARD_MICRO,
  TRIAL_HONESTY_LINE,
  TRIAL_TITLE,
  TRIAL_VERIFY_FIELD_LABEL,
  TRIAL_VERIFY_LINE,
} from "@/lib/pricing/trial-copy";
import type { CockpitLicense, CommerceLicensePlanOption } from "@/lib/commerce/cockpit-types";

/** Lisans ekranı paket seçeneği. Tip tek yerde: `lib/commerce/cockpit-types.ts`. */
export type LicensePlanOption = CommerceLicensePlanOption;

/**
 * Lisans ekranı.
 *
 * Dürüstlük kuralları:
 * 1. **Paket seçimi zorunludur.** URL'de `?plan=` yoksa ekran üç paketi
 *    (Başlangıç/Büyüme/Kurumsal) karşılaştırmalı gösterir ve hiçbirini sessizce
 *    seçmiş saymaz. Eski davranış plansız açılışta 3.990 TL'ye kilitliyordu (H1).
 * 2. Ekranda yazan tutar ile çekilen tutar aynıdır. İlk kez deneme hakkı olan
 *    kullanıcıya **1,00 TL kart doğrulama** tutarı ve "30 Gün Ücretsiz Başlat
 *    (1 TL Doğrulama)" butonu basılır; katalog tutarı yalnız yenileme satırıdır.
 * 3. `TRIALING` durumunda "Lisans açık" yazmaz: "Ücretsiz Deneme Aktif — Kalan X Gün".
 */
export function LicenseCheckout({
  storeId,
  license,
  planCode,
  planOptions,
  expiresLabel,
  amountLabel,
}: {
  storeId: string;
  license: CockpitLicense;
  /** URL'den gelen paket. `null` ise seçim yapılmadı — ekran seçtirir. */
  planCode?: "starter" | "growth" | "scale" | null;
  /** Üç kademenin karşılaştırmalı listesi. Tutarlar katalog satırından gelir. */
  planOptions: readonly LicensePlanOption[];
  expiresLabel: string | null;
  amountLabel: string | null;
}) {
  const copy = SEN_VOICE.magazam;
  const router = useRouter();
  /**
   * Seçili paket. URL'de `?plan=` varsa o, yoksa `null`: kullanıcı seçmeden
   * ödeme başlamaz. Bu state H1 regresyonunun tek kalkanıdır.
   */
  const [selected, setSelected] = useState<"starter" | "growth" | "scale" | null>(planCode ?? null);
  const [distanceAccepted, setDistanceAccepted] = useState(false);
  const [digitalAccepted, setDigitalAccepted] = useState(false);
  /** Otomatik yenileme onayı; önceden işaretli gelmez ve paket değişince sıfırlanır (tutar metne bağlıdır). */
  const [autoRenewalAccepted, setAutoRenewalAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);
  const [settled, setSettled] = useState("");
  const [cancelNote, setCancelNote] = useState("");
  const catalogOpen = amountLabel != null;
  const planChosen = selected != null;

  const trialing = license.status === "TRIALING" && license.phase === "open";
  const activePaid = license.status === "ACTIVE" && license.phase === "open";
  const trialOffer = license.trialEligible && !trialing && !activePaid;
  const verifyAmountLabel = formatMinor(COMMERCE_TRIAL_VERIFY_MINOR, "TRY");
  const selectedOption = planOptions.find((option) => option.unit === selected) ?? null;
  /** Lisans yenilemelidir: seçili paketin canlı katalog tutarı, deneme sonrası yenileme tutarıdır. */
  const renewalAmountMinor =
    selectedOption?.live && selectedOption.amountMinor != null ? selectedOption.amountMinor : null;

  const ready =
    catalogOpen &&
    planChosen &&
    license.billingReady &&
    distanceAccepted &&
    digitalAccepted &&
    renewalAmountMinor != null &&
    autoRenewalAccepted &&
    !pending;

  /** Buton metni: deneme → yenileme → ilk lisans. Paket seçilmeden basılmaz. */
  const submitLabel = pending
    ? copy.saving
    : !planChosen
      ? copy.licenseChoosePlanCta
      : trialOffer
        ? copy.trialCta
        : trialing || activePaid || license.phase === "closed"
          ? copy.renew
          : copy.pay;

  async function pay() {
    if (!ready || selected == null) {
      return;
    }
    setPending(true);
    setError("");
    setIframeUrl(null);
    setSettled("");
    const result = await commerceMutate<Record<string, unknown>>(
      `/api/commerce/stores/${storeId}/subscription`,
      "POST",
      {
        ...CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD,
        planCode: selected,
      },
      true,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error === copy.windowFailed ? copy.windowFailed : result.error);
      return;
    }
    if (result.data.kind === "settled") {
      setSettled(copy.settled);
      router.refresh();
      return;
    }
    const iframe = readPaytrIframeSrcFromCheckout(result.data);
    if (!iframe) {
      setError(copy.windowFailed);
      return;
    }
    setIframeUrl(iframe);
  }

  return (
    <div className="grid gap-4">
      {/* Paket seçici — her zaman basılır. Seçim yoksa ödeme başlamaz. */}
      <section data-license-plan-picker="" aria-labelledby="license-plan-picker-heading">
        <h3 id="license-plan-picker-heading" className="text-base font-semibold tracking-tight">
          {copy.licensePlanPickerTitle}
        </h3>
        <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{copy.licensePlanPickerLead}</p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          {planOptions.map((option) => {
            const isSelected = option.unit === selected;
            const amountText = option.live && option.amountMinor != null
              ? formatMinor(option.amountMinor, "TRY")
              : copy.catalogClosed;
            return (
              <li key={option.unit} className="min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelected(option.unit);
                    setAutoRenewalAccepted(false);
                  }}
                  aria-pressed={isSelected}
                  data-license-plan-option={option.unit}
                  className={cn(
                    "flex h-full w-full flex-col rounded-2xl border p-4 text-left transition",
                    isSelected
                      ? "border-[var(--safir)] bg-[color-mix(in_srgb,var(--safir-soft)_60%,white)] ring-2 ring-[var(--safir)]/40"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--safir)]/60",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{option.title}</span>
                    {option.featured ? (
                      <span className="rounded-full bg-[var(--safir)] px-2 py-0.5 text-[10px] font-bold text-white">
                        {copy.licensePlanPopular}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 text-xs leading-5 text-[var(--muted)]">{option.summary}</span>
                  <span className="mt-2 text-lg font-bold tabular-nums">
                    {amountText}
                    {option.live ? <span className="ml-1 text-xs font-medium text-[var(--muted)]">/ Ay</span> : null}
                  </span>
                  <span className="mt-1 text-[11px] font-medium text-[var(--safir-deep)]">
                    {isSelected ? copy.licensePlanSelected : copy.licensePlanSelect}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {!planChosen ? (
          <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-950" data-license-plan-required="">
            {copy.licensePlanRequired}
          </p>
        ) : null}
      </section>

      {/* Deneme teklifi — yalnız hak gerçekten açıkken basılır. */}
      {trialOffer ? (
        <section
          data-license-trial-offer=""
          className="rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-blue-50 p-4"
        >
          <p className="inline-flex items-center rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
            {TRIAL_BADGE}
          </p>
          <h3 className="mt-2 text-base font-semibold tracking-tight text-[var(--foreground)]">
            {TRIAL_TITLE}
          </h3>
          <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{TRIAL_VERIFY_LINE}</p>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-white/80 p-3 ring-1 ring-emerald-200">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                {TRIAL_VERIFY_FIELD_LABEL}
              </dt>
              <dd
                className="mt-1 text-2xl font-bold tabular-nums text-[var(--emerald)]"
                data-license-trial-amount=""
              >
                {verifyAmountLabel}
              </dd>
            </div>
            <div className="rounded-xl bg-white/80 p-3 ring-1 ring-[var(--border)]">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                {copy.trialRenewalLabel}
              </dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-[var(--foreground)]">
                {selectedOption?.live && selectedOption.amountMinor != null
                  ? `${formatMinor(selectedOption.amountMinor, "TRY")} / Ay`
                  : amountLabel
                    ? `${amountLabel} / Ay`
                    : copy.catalogClosed}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-xs font-medium text-[var(--emerald)]">{TRIAL_CANCEL_LINE}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--muted)]">{TRIAL_CARD_MICRO}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--muted)]">{TRIAL_HONESTY_LINE}</p>
        </section>
      ) : null}

      {/* Deneme açık: kalan gün. "Lisans açık" yazmaz. */}
      {trialing ? (
        <section
          data-license-trial-state="active"
          className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4"
        >
          <p className="text-base font-semibold text-emerald-900">
            {license.trialDaysLeft != null && license.trialDaysLeft > 0
              ? copy.trialRemaining(license.trialDaysLeft)
              : copy.trialEnded}
          </p>
          <p className="mt-1 text-xs leading-5 text-emerald-800">
            {copy.trialKeepNote} {license.cancelAtPeriodEnd ? copy.cancelPending : ""}
          </p>
        </section>
      ) : null}

      {/* Deneme kapalıysa gerekçesi görünür; sessiz tam fiyat yok. */}
      {!trialOffer && !trialing && !activePaid ? (
        license.trialBlockedReason === "no_key" ? (
          <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-950" data-license-trial-blocked="no_key">
            {copy.billingMissingTrial}
          </p>
        ) : license.trialBlockedReason === "consumed" ? (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm leading-6" data-license-trial-blocked="consumed">
            Bu vergi kimliğiyle ücretsiz deneme daha önce kullanıldı. Lisans katalogdaki aylık tutarla açılır.
          </p>
        ) : license.trialBlockedReason === "held" ? (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm leading-6" data-license-trial-blocked="held">
            Bu vergi kimliği için açık bir ödeme penceresi var. Pencereyi tamamla veya bir saat sonra yeniden dene.
          </p>
        ) : null
      ) : null}

      {expiresLabel ? (
        <p className="text-sm">
          {copy.expires}: {expiresLabel}
        </p>
      ) : null}
      {catalogOpen || selectedOption != null ? (
        <p className="text-sm">
          {copy.amount}: {selectedOption?.live && selectedOption.amountMinor != null
            ? formatMinor(selectedOption.amountMinor, "TRY")
            : amountLabel ?? copy.catalogClosed}
          <span className="ml-1 text-xs text-[var(--muted)]">/ Ay</span>
        </p>
      ) : (
        <p className="text-sm text-[var(--muted)]">{copy.catalogClosed}</p>
      )}
      {license.billingReady ? null : (
        <div className="grid gap-2">
          <p className="text-sm">{copy.billingMissing}</p>
          <LinkButton href="/profil" variant="outline" size="sm">
            {copy.billingLink}
          </LinkButton>
        </div>
      )}
      <CheckoutConsentFields
        distanceAccepted={distanceAccepted}
        digitalAccepted={digitalAccepted}
        onDistanceChange={setDistanceAccepted}
        onDigitalChange={setDigitalAccepted}
        autoRenewal={
          renewalAmountMinor != null
            ? {
                accepted: autoRenewalAccepted,
                onChange: setAutoRenewalAccepted,
                amountLabel: formatMinor(renewalAmountMinor, "TRY"),
                periodLabel: "aylık",
              }
            : null
        }
      />
      {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
      {settled ? <p className="text-sm text-[var(--emerald)]">{settled}</p> : null}
      <div className="flex flex-wrap gap-2">
        {/*
          Paket seçilmeden buton `disabled` kalır ve bir kere daha seçim ister.
          Kullanıcı seçimi yaptığı anda buton gerçek etikete döner.
        */}
        <Button
          type="button"
          onClick={() => void pay()}
          disabled={!ready}
          data-license-submit=""
          data-license-submit-plan={selected ?? undefined}
        >
          {submitLabel}
        </Button>
        {error ? (
          <Button type="button" variant="outline" onClick={() => void pay()} disabled={!ready}>
            {copy.retry}
          </Button>
        ) : null}
      </div>
      {license.phase === "open" && !license.cancelAtPeriodEnd ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            setPending(true);
            setError("");
            void commerceMutate(`/api/commerce/stores/${storeId}/subscription`, "DELETE").then((result) => {
              setPending(false);
              if (!result.ok) {
                setError(result.error);
                return;
              }
              setCancelNote(copy.cancelDone);
              router.refresh();
            });
          }}
        >
          {copy.cancel}
        </Button>
      ) : null}
      {license.cancelAtPeriodEnd ? <p className="text-sm">{copy.cancelPending}</p> : null}
      {cancelNote ? <p className="text-sm">{cancelNote}</p> : null}
      {iframeUrl ? (
        <PaytrCheckoutIframe
          src={iframeUrl}
          title={copy.iframeTitle}
          onReturn={(event) => {
            if (!event.ok || !event.merchantOid) {
              return;
            }
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
