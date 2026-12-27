"use client";

/**
 * `/fiyatlandirma` misafir PayTR dönüşü — iFrame kapanış sinyali + pending yoklaması.
 *
 * P0-1: Sayfa `/fiyatlandirma?odeme=…&sonuc=…&merchant_oid=…` ile açıldığında
 * PayTR iFrame içindeyse üst pencereye `yetkin:paytr-return` postMessage gönderir.
 * Üst pencere (`TezgahGuestCheckoutCard`) iFrame'i kapatır ve sonucu kendi
 * metniyle gösterir; buradaki bantlar yalnız doğrudan (iframe'siz) dönüş içindir.
 *
 * `pending`: `merchant_oid` var ama emir henüz CLEARED değil — başarı iddia
 * edilmez; kısa yoklama ile webhook yarışı kapanır. `failed`/`verified` için
 * yalnız sinyal gönderilir, bant sunucuda basılır.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { emitPaytrIframeReturnIfEmbedded } from "@/lib/kernel/payments/paytr/iframe-embed";
import { markPurchaseEmitted } from "@/components/kernel/kasa-return-panel";
import { trackPurchase } from "@/lib/kernel/telemetry/funnel";
import { TEZGAH_PRO_GA_ITEM_ID } from "@/lib/kernel/telemetry/purchase-item";

const POLL_MS = 2_500;
const POLL_MAX_MS = 90_000;

/** Misafir Tezgâh Pro purchase ölçümü; tarayıcı oturumunda merchant_oid ile tekilleşir. */
export function emitGuestTezgahProPurchaseOnce(input: {
  merchantOid: string;
  amountMinor: number;
  currencyCode: string;
}): boolean {
  if (!markPurchaseEmitted(input.merchantOid)) {
    return false;
  }
  trackPurchase({
    itemId: TEZGAH_PRO_GA_ITEM_ID,
    itemName: "Tezgâh Pro",
    valueMinor: input.amountMinor,
    currency: input.currencyCode,
    transactionId: input.merchantOid,
  });
  return true;
}

export function GuestCheckoutReturnSignal({
  state,
  merchantOid,
  purchase = null,
}: {
  state: "pending" | "verified" | "failed";
  merchantOid: string | null;
  purchase?: { amountMinor: number; currencyCode: string } | null;
}) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);
  const purchaseAmountMinor = purchase?.amountMinor;
  const purchaseCurrencyCode = purchase?.currencyCode;

  useEffect(() => {
    emitPaytrIframeReturnIfEmbedded(state !== "failed");
  }, [state]);

  useEffect(() => {
    if (state !== "verified" || !merchantOid || purchaseAmountMinor == null || !purchaseCurrencyCode) {
      return;
    }
    emitGuestTezgahProPurchaseOnce({
      merchantOid,
      amountMinor: purchaseAmountMinor,
      currencyCode: purchaseCurrencyCode,
    });
  }, [state, merchantOid, purchaseAmountMinor, purchaseCurrencyCode]);

  useEffect(() => {
    if (state !== "pending") {
      return;
    }
    setTimedOut(false);
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - started >= POLL_MAX_MS) {
        window.clearInterval(timer);
        setTimedOut(true);
        return;
      }
      router.refresh();
    }, POLL_MS);
    router.refresh();
    return () => {
      window.clearInterval(timer);
    };
  }, [state, router]);

  if (state !== "pending") {
    return null;
  }

  return (
    <div
      className="mb-6 rounded-[var(--radius-card)] border border-amber-300 bg-amber-50/80 p-4"
      data-pricing-guest-pending={merchantOid ?? ""}
      data-pricing-guest-pending-timeout={timedOut ? "1" : "0"}
      role="status"
      aria-live="polite"
      suppressHydrationWarning
    >
      <p className="text-sm font-semibold leading-6 text-amber-950">
        {timedOut
          ? "Ödeme sonucu henüz doğrulanamadı."
          : "Ödeme sonucu doğrulanıyor…"}
      </p>
      <p className="mt-1 text-sm leading-6 text-amber-950/80">
        {timedOut ? (
          <>
            Banka onayı gecikebilir. Ödemen tamamlandıysa birazdan tekrar bakabilir veya sayfayı
            yenileyebilirsin; aktivasyon e-postası ulaşmazsa spam klasörünü kontrol et ya da{" "}
            <Link href="/iletisim" className="font-semibold underline underline-offset-2">
              destekle iletişime geç
            </Link>
            .
          </>
        ) : (
          "Banka onayı birkaç saniye sürebilir. Ödeme tamamlanırsa 30 günlük Tezgâh Pro aktivasyon bağlantısı e-postana gönderilir."
        )}
      </p>
    </div>
  );
}
