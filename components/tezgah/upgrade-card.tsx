"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PaytrCheckoutIframe } from "@/components/kernel/paytr-checkout-iframe";
import { CheckoutBillingFields } from "@/components/legal/checkout-billing-fields";
import { CheckoutConsentFields } from "@/components/legal/checkout-consent-fields";
import { useCheckoutBilling } from "@/components/legal/use-checkout-billing";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import {
  TEZGAH_CATALOG_CLOSED_MESSAGE,
  TEZGAH_CREDIT_PACK_SIZE,
  TEZGAH_MEMBER_PAID_MESSAGE,
  TEZGAH_TETKIK_MEMBER_PAID_MESSAGE,
} from "@/lib/tezgah/catalog";
import { CHECKOUT_LEGAL_CONSENT_PAYLOAD } from "@/lib/kernel/legal/checkout-consent";
import { PROFILE_BILLING_PATH, PROFILE_SURFACE_PATH } from "@/lib/kernel/identity/types";
import { readPaytrIframeSrcFromCheckout } from "@/lib/kernel/payments/paytr/iframe-embed";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

type OfferCard = { open: boolean; priceLabel: string | null };

type Offers = {
  pro: OfferCard;
  creditPack: OfferCard & { credits: number };
  proActive: boolean;
  billingReady: boolean;
};

export function TezgahUpgradeCard({ focusTool }: { focusTool?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tetkikFocus = focusTool === "tetkik";
  const { form, setForm, hadSaved, hydrated, complete, payload } = useCheckoutBilling();
  const [offers, setOffers] = useState<Offers | null>(null);
  const [distanceAccepted, setDistanceAccepted] = useState(false);
  const [digitalAccepted, setDigitalAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);
  const [billingReady, setBillingReady] = useState(false);

  const returnPath = useMemo(() => {
    const query = searchParams.toString();
    const base = pathname || "/tezgah";
    return query ? `${base}?${query}` : base;
  }, [pathname, searchParams]);

  const profileReturnHref = useMemo(() => {
    const next = encodeURIComponent(returnPath);
    return `${PROFILE_SURFACE_PATH}?next=${next}` as const;
  }, [returnPath]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/tezgah/offers", withRailApiVersion({ method: "GET" }))
      .then((response) => response.json())
      .then((body: { ok?: boolean; data?: Offers }) => {
        if (!cancelled && body.ok !== false && body.data) {
          setOffers(body.data);
          setBillingReady(Boolean(body.data.billingReady));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOffers(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (hydrated && (hadSaved || complete)) {
      setBillingReady(true);
    }
  }, [hydrated, hadSaved, complete]);

  const paywall = Boolean(offers?.pro.open || offers?.creditPack.open);
  const billingOk = billingReady || complete;
  const ready = paywall && billingOk && distanceAccepted && digitalAccepted && !pending;

  const headline = tetkikFocus
    ? TEZGAH_TETKIK_MEMBER_PAID_MESSAGE
    : paywall
      ? TEZGAH_MEMBER_PAID_MESSAGE
      : TEZGAH_CATALOG_CLOSED_MESSAGE;

  async function ensureBillingSaved(): Promise<boolean> {
    if (billingReady && hadSaved && complete) {
      return true;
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
    setBillingReady(true);
    return true;
  }

  async function pay(kind: "pro" | "credit-pack") {
    if (!ready) {
      return;
    }
    setPending(true);
    setError("");
    setIframeUrl(null);
    try {
      if (!(await ensureBillingSaved())) {
        return;
      }
      const response = await fetch(
        "/api/tezgah/checkout",
        withRailApiVersion({
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify({ kind, ...CHECKOUT_LEGAL_CONSENT_PAYLOAD }),
        }),
      );
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        data?: Record<string, unknown>;
      } | null;
      if (!response.ok || body?.ok === false || !body?.data) {
        setError(typeof body?.error === "string" ? body.error : "Ödeme penceresi açılmadı.");
        return;
      }
      if (body.data.kind === "settled") {
        setError("");
        window.location.reload();
        return;
      }
      const iframe = readPaytrIframeSrcFromCheckout(body.data);
      if (!iframe) {
        setError("Ödeme penceresi açılmadı.");
        return;
      }
      setIframeUrl(iframe);
    } catch {
      setError("Bağlantı kurulamadı. Yeniden dene.");
    } finally {
      setPending(false);
    }
  }

  const creditLabel = offers?.creditPack.credits ?? TEZGAH_CREDIT_PACK_SIZE;

  return (
    <div className="print:hidden">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          {tetkikFocus
            ? `${creditLabel}'lu üretim kredisi · Pro paket tetkik hakkı vermez`
            : "30 günlük erişim paketi · 500 kredi (otomatik yenileme yok)"}
        </p>
        <h2 className="mt-1 text-lg font-semibold text-[var(--foreground)]">{headline}</h2>
        {tetkikFocus ? (
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Tezgâh Pro web site analizine ek hak açmaz. Yeni analiz için doğrudan {creditLabel}
            &apos;lu Üretim Kredisi Paketi&apos;ni seç.
          </p>
        ) : null}
        {paywall && offers ? (
          <div className="mt-4 grid gap-3">
            {billingOk ? null : (
              <div className="grid gap-2">
                <p className="text-sm text-[var(--muted)]">
                  Fatura künyesini burada tamamla; Tezgâh sepetin ve odaklandığın araç korunur.
                </p>
                {hydrated ? (
                  <CheckoutBillingFields value={form} onChange={setForm} hadSaved={hadSaved} />
                ) : (
                  <p className="text-sm text-[var(--muted)]">Künye yükleniyor…</p>
                )}
                <LinkButton href={profileReturnHref} variant="outline" size="sm">
                  Profilde düzenle (dönüş: Tezgâh)
                </LinkButton>
              </div>
            )}
            <CheckoutConsentFields
              distanceAccepted={distanceAccepted}
              digitalAccepted={digitalAccepted}
              onDistanceChange={setDistanceAccepted}
              onDigitalChange={setDigitalAccepted}
            />
            <div className="flex flex-wrap gap-2">
              {tetkikFocus ? (
                <>
                  {offers.creditPack.open ? (
                    <Button type="button" disabled={!ready} onClick={() => void pay("credit-pack")}>
                      {creditLabel}&apos;lu Üretim Kredisi {offers.creditPack.priceLabel}
                    </Button>
                  ) : null}
                  {offers.pro.open ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!ready}
                      onClick={() => void pay("pro")}
                    >
                      Tezgâh Pro {offers.pro.priceLabel}
                    </Button>
                  ) : null}
                </>
              ) : (
                <>
                  {offers.pro.open ? (
                    <Button type="button" disabled={!ready} onClick={() => void pay("pro")}>
                      Tezgâh Pro {offers.pro.priceLabel}
                    </Button>
                  ) : null}
                  {offers.creditPack.open ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!ready}
                      onClick={() => void pay("credit-pack")}
                    >
                      {creditLabel} kredi {offers.creditPack.priceLabel}
                    </Button>
                  ) : null}
                </>
              )}
            </div>
            {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
            {iframeUrl ? (
              <PaytrCheckoutIframe
                src={iframeUrl}
                title="Tezgâh ödemesi"
                onReturn={(event) => {
                  // P0-2: dönüşte iFrame kapanır; başarısızlıkta dürüst hata basılır.
                  setIframeUrl(null);
                  if (!event.ok) {
                    setError("Ödeme tamamlanamadı veya iptal edildi. Yeniden deneyebilirsin.");
                  }
                  router.refresh();
                }}
              />
            ) : null}
          </div>
        ) : (
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            30 günlük tek seferlik paket • Otomatik yenileme yok. Fiyat satırı listede yok. Satın alma
            kapalı.
          </p>
        )}
      </div>
    </div>
  );
}
