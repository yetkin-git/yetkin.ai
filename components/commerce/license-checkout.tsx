"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { commerceMutate } from "@/components/commerce/api";
import { PaytrCheckoutIframe } from "@/components/kernel/paytr-checkout-iframe";
import { CheckoutBillingFields } from "@/components/legal/checkout-billing-fields";
import { CheckoutConsentFields } from "@/components/legal/checkout-consent-fields";
import { useCheckoutBilling } from "@/components/legal/use-checkout-billing";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/components/ui/cn";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import {
  CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD,
} from "@/lib/kernel/legal/checkout-consent";
import { PROFILE_BILLING_PATH, PROFILE_BILLING_SURFACE_HREF } from "@/lib/kernel/identity/types";
import { CHECKOUT_BILLING_TCKN_COMMERCE_TRIAL_HINT } from "@/lib/kernel/identity/billing-info";
import { digitsOnly, isValidTckn, isValidVkn } from "@/lib/kernel/identity/tckn-vkn";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";
import { readPaytrIframeSrcFromCheckout } from "@/lib/kernel/payments/paytr/iframe-embed";
import { formatMinor } from "@/lib/kernel/money/format";
import { commerceIntroAmountMinor } from "@/lib/commerce/intro-pricing";
import {
  COMMERCE_CHECKOUT_ATTEMPT_HEADER,
  COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE,
  commerceCheckoutExpectation,
  readRefreshedCommerceOffer,
  type CommerceCheckoutOffer,
} from "@/lib/commerce/subscription-checkout-contract";
import {
  TRIAL_BADGE,
  TRIAL_CANCEL_LINE,
  TRIAL_CARD_MICRO,
  TRIAL_HONESTY_LINE,
  TRIAL_TITLE,
  TRIAL_VERIFY_FIELD_LABEL,
  TRIAL_VERIFY_LINE,
  commercePlanCheckoutCta,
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
 *    seçmiş saymaz. Eski davranış plansız açılışta 3.490 TL'ye kilitliyordu (H1).
 * 2. Ekranda yazan tutar ile çekilen tutar aynıdır. İlk ay tanışma hakkı olan
 *    kullanıcıya indirimli ilk ay tutarı ve planın başlatma butonu basılır;
 *    katalog tutarı yalnız yenileme satırıdır.
 * 3. `TRIALING` durumunda "Lisans açık" yazmaz: ilk ay tanışma dönemi ve kalan gün görünür.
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
  const { form, setForm, hadSaved, hydrated, complete, payload } = useCheckoutBilling();
  const [billingSaved, setBillingSaved] = useState(license.billingReady);
  const [billingSaving, setBillingSaving] = useState(false);
  /**
   * Seçili paket. URL'de `?plan=` varsa o, yoksa `null`: kullanıcı seçmeden
   * ödeme başlamaz. Bu state H1 regresyonunun tek kalkanıdır.
   */
  const [selected, setSelected] = useState<"starter" | "growth" | "scale" | null>(planCode ?? null);
  const [consent, setConsent] = useState<{ offerKey: string; distance?: boolean; digital?: boolean; renewal?: boolean } | null>(null);
  const [refreshedOffer, setRefreshedOffer] = useState<CommerceCheckoutOffer | null>(null);
  const attempt = useRef<{ offerKey: string; key: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);
  const [settled, setSettled] = useState("");
  const [cancelNote, setCancelNote] = useState("");
  const planChosen = selected != null;

  const trialing = license.status === "TRIALING" && license.phase === "open";
  const activePaid = license.status === "ACTIVE" && license.phase === "open";
  const displayOptions = planOptions.map((option) => {
    if (refreshedOffer?.planCode !== option.unit) return option;
    const live = refreshedOffer.blockedReason !== "catalog_closed";
    return { ...option, live, amountMinor: live ? refreshedOffer.renewalAmountMinor : null };
  });
  const selectedOption = displayOptions.find((option) => option.unit === selected) ?? null;
  const catalogOpen = selectedOption?.live ?? (amountLabel != null);
  const serverTrialBlockedReason = refreshedOffer && refreshedOffer.blockedReason !== "catalog_closed"
    ? refreshedOffer.blockedReason
    : license.trialBlockedReason;
  const trialBlockedReason = serverTrialBlockedReason;
  const refreshedSelection = refreshedOffer?.planCode === selected ? refreshedOffer : null;
  const renewalAmountMinor = selectedOption?.live ? selectedOption.amountMinor : null;
  const introAmountMinor = selected != null && renewalAmountMinor != null
    ? commerceIntroAmountMinor(selected, renewalAmountMinor)
    : null;
  const trialOffer = selected != null && (refreshedSelection?.trial
    ?? (license.trialEligible && !trialing && !activePaid));
  const introAmountLabel = introAmountMinor == null ? null : formatMinor(introAmountMinor, "TRY");
  const offer = selected != null && renewalAmountMinor != null && !(
    trialBlockedReason === "held" || trialBlockedReason === "no_key" || trialBlockedReason === "unknown"
  ) ? {
    planCode: selected,
    initialAmountMinor: refreshedSelection?.initialAmountMinor ?? (trialOffer && introAmountMinor != null ? introAmountMinor : renewalAmountMinor),
    trial: trialOffer,
    renewalAmountMinor,
    blockedReason: trialBlockedReason,
  } : null;
  const offerKey = JSON.stringify(offer);
  const currentConsent = consent?.offerKey === offerKey ? consent : null;
  function updateConsent(field: "distance" | "digital" | "renewal", accepted: boolean) {
    setConsent((previous) => ({
      ...(previous?.offerKey === offerKey ? previous : null),
      offerKey,
      [field]: accepted,
    }));
  }

  const billingOk = billingSaved || complete;
  const formHasIdentityKey = form.invoiceType === "corporate"
    ? isValidVkn(digitsOnly(form.vkn))
    : isValidTckn(digitsOnly(form.tckn));
  const ready =
    catalogOpen &&
    planChosen &&
    billingOk &&
    offer != null &&
    currentConsent?.distance &&
    currentConsent.digital &&
    currentConsent.renewal &&
    !iframeUrl &&
    !settled &&
    !pending;

  /** Buton metni: deneme → yenileme → ilk lisans. Paket seçilmeden basılmaz. */
  const submitLabel = pending
    ? copy.saving
    : !planChosen
      ? copy.licenseChoosePlanCta
      : trialOffer && selected
        ? commercePlanCheckoutCta(selected)
        : trialing || activePaid || license.phase === "closed"
          ? copy.renew
          : copy.pay;

  async function writeBilling(): Promise<boolean> {
    if (!formHasIdentityKey) {
      setError(COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE);
      return false;
    }
    const billingPayload = payload();
    if (!billingPayload.ok) {
      setError(billingPayload.error);
      return false;
    }
    const response = await fetch(
      PROFILE_BILLING_PATH,
      withRailApiVersion({
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(billingPayload.billing),
      }),
    );
    if (!response.ok) {
      setError("Fatura künyesi kaydedilemedi. Alanları kontrol edip yeniden dene.");
      return false;
    }
    setBillingSaved(true);
    return true;
  }

  async function ensureBillingSaved(): Promise<boolean> {
    return billingSaved ? true : writeBilling();
  }

  async function saveBillingAndRefreshOffer(): Promise<void> {
    setBillingSaving(true);
    setError("");
    try {
      if (await writeBilling()) {
        router.refresh();
      }
    } finally {
      setBillingSaving(false);
    }
  }

  async function pay() {
    if (!ready || !offer) {
      return;
    }
    if (attempt.current?.offerKey !== offerKey) {
      attempt.current = { offerKey, key: crypto.randomUUID() };
    }
    setPending(true);
    setError("");
    setIframeUrl(null);
    setSettled("");
    if (!(await ensureBillingSaved())) {
      setPending(false);
      return;
    }
    const result = await commerceMutate<Record<string, unknown>>(
      `/api/commerce/stores/${storeId}/subscription`,
      "POST",
      {
        ...CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD,
        planCode: offer.planCode,
        ...commerceCheckoutExpectation(offer),
      },
      attempt.current.key,
    );
    setPending(false);
    if (!result.ok) {
      const updated = result.status === 409 && result.headers ? readRefreshedCommerceOffer(result.headers) : null;
      if (updated?.planCode === offer.planCode) {
        setRefreshedOffer(updated);
        setConsent(null);
        attempt.current = null;
      } else if (
        result.headers?.get(COMMERCE_CHECKOUT_ATTEMPT_HEADER) === "closed" ||
        (result.status !== undefined && result.status !== 409 && result.status >= 400 && result.status < 500)
      ) {
        attempt.current = null;
      }
      setError(result.error);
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
          {displayOptions.map((option) => {
            const isSelected = option.unit === selected;
            const amountText = option.live && option.amountMinor != null
              ? formatMinor(option.amountMinor, "TRY")
              : copy.catalogClosed;
            return (
              <li key={option.unit} className="min-w-0">
                <button
                  type="button"
                  disabled={pending || iframeUrl != null}
                  onClick={() => {
                    if (selected === option.unit) return;
                    setSelected(option.unit);
                    setConsent(null);
                    setRefreshedOffer(null);
                    setError("");
                    attempt.current = null;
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
                {introAmountLabel ?? copy.catalogClosed}
              </dd>
            </div>
            <div className="rounded-xl bg-white/80 p-3 ring-1 ring-[var(--border)]">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                {copy.trialRenewalLabel}
              </dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-[var(--foreground)]">
                {renewalAmountMinor != null
                  ? `${formatMinor(renewalAmountMinor, "TRY")} / Ay`
                  : planChosen ? copy.catalogClosed : copy.licenseChoosePlanCta}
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

      {/* Deneme kapalıysa gerekçesi görünür; no_key/held/unknown sessiz tam fiyata düşmez. */}
      {!trialOffer && !trialing && !activePaid ? (
        trialBlockedReason === "no_key" ? (
          <div className="grid gap-2" data-license-trial-blocked="no_key">
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-950">
              {COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE}
            </p>
            {billingOk ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={billingSaving || !complete || !formHasIdentityKey}
                  onClick={() => void saveBillingAndRefreshOffer()}
                  data-license-billing-refresh=""
                >
                  {billingSaving ? copy.saving : copy.billingRefreshOffer}
                </Button>
                <LinkButton href={PROFILE_BILLING_SURFACE_HREF as Route} variant="outline" size="sm">
                  {copy.billingLink}
                </LinkButton>
              </div>
            ) : null}
          </div>
        ) : trialBlockedReason === "consumed" ? (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm leading-6" data-license-trial-blocked="consumed">
            Bu işletme daha önce ilk ay tanışma fiyatını kullandı. Lisans listedeki aylık tutarla açılır.
          </p>
        ) : trialBlockedReason === "held" ? (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm leading-6" data-license-trial-blocked="held">
            Bu vergi kimliği için açık bir ödeme penceresi var. Pencereyi tamamla veya bir saat sonra yeniden dene.
          </p>
        ) : trialBlockedReason === "unknown" ? (
          <p className="text-sm" data-license-trial-blocked="unknown">İlk ay tanışma uygunluğu doğrulanamadı. Teklifi yeniden kontrol et.</p>
        ) : null
      ) : null}

      {expiresLabel ? (
        <p className="text-sm">
          {copy.expires}: {expiresLabel}
        </p>
      ) : null}
      {planChosen ? (
        <p className="text-sm">
          {copy.amount}: {renewalAmountMinor != null ? formatMinor(renewalAmountMinor, "TRY") : copy.catalogClosed}
          {renewalAmountMinor != null ? <span className="ml-1 text-xs text-[var(--muted)]">/ Ay</span> : null}
        </p>
      ) : null}
      {billingOk && trialBlockedReason !== "no_key" ? null : (
        <div className="grid gap-2" data-license-billing-required="">
          <p className="text-sm">
            Fatura künyesini burada tamamla; mağaza lisans sepetin ve seçtiğin paket korunur.
          </p>
          <CheckoutBillingFields
            value={form}
            onChange={setForm}
            hadSaved={hadSaved}
            tcknHint={CHECKOUT_BILLING_TCKN_COMMERCE_TRIAL_HINT}
          />
          {!hydrated ? (
            <p className="text-sm text-[var(--muted)]">Künye yükleniyor…</p>
          ) : null}
          <LinkButton href={PROFILE_BILLING_SURFACE_HREF as Route} variant="outline" size="sm">
            Profilde düzenle
          </LinkButton>
        </div>
      )}
      {offer ? <CheckoutConsentFields
        distanceAccepted={currentConsent?.distance === true}
        digitalAccepted={currentConsent?.digital === true}
        onDistanceChange={(accepted) => updateConsent("distance", accepted)}
        onDigitalChange={(accepted) => updateConsent("digital", accepted)}
        autoRenewal={{
          accepted: currentConsent?.renewal === true,
          onChange: (accepted) => updateConsent("renewal", accepted),
          amountLabel: formatMinor(offer.renewalAmountMinor, "TRY"),
          periodLabel: "aylık",
        }}
      /> : null}
      {error ? <p role="alert" className="text-sm text-[var(--rose)]">{error}</p> : null}
      {settled ? <p className="text-sm text-[var(--emerald)]">{settled}</p> : null}
      {offer ? (
        <div>
          <p data-license-initial-amount="" className="text-sm font-semibold">
            Bugün çekilecek tutar: {formatMinor(offer.initialAmountMinor, "TRY")}
          </p>
          <p data-license-renewal-amount="" className="mt-1 text-sm text-[var(--muted)]">
            2. aydan itibaren yenileme tutarı: {formatMinor(offer.renewalAmountMinor, "TRY")} / ay
          </p>
        </div>
      ) : null}
      {offer?.trial ? (
        <p className="text-xs text-[var(--muted)]">
          İlk ay tanışma tutarı lisansın ilk ay hizmet bedelidir. {TRIAL_CANCEL_LINE}
        </p>
      ) : null}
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
        {trialBlockedReason === "held" || trialBlockedReason === "unknown" || refreshedSelection?.blockedReason === "catalog_closed" ? (
          <Button type="button" variant="outline" onClick={() => window.location.reload()} disabled={pending}>
            Güncel teklifi kontrol et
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
            // P0-2: dönüşte iFrame her durumda kapanır; başarıda sayfa tazelenir,
            // başarısızlıkta teklif sıfırlanıp dürüst hata basılır.
            setIframeUrl(null);
            setConsent(null);
            setRefreshedOffer(null);
            attempt.current = null;
            if (!event.ok) {
              setError("Ödeme tamamlanmadı. Yeniden denemeden önce güncel teklifi incele.");
            }
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
