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
import { useRouter } from "next/navigation";
import { emitPaytrIframeReturnIfEmbedded } from "@/lib/kernel/payments/paytr/iframe-embed";

const POLL_MS = 2_500;
const POLL_MAX_MS = 90_000;

export function GuestCheckoutReturnSignal({
  state,
  merchantOid,
}: {
  state: "pending" | "verified" | "failed";
  merchantOid: string | null;
}) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    emitPaytrIframeReturnIfEmbedded(state !== "failed");
  }, [state]);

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
        {timedOut
          ? "Banka onayı gecikebilir. Ödemen tamamlandıysa aktivasyon bağlantısı e-postana gönderilir; birazdan tekrar bakabilir veya sayfayı yenileyebilirsin."
          : "Banka onayı birkaç saniye sürebilir. Ödeme tamamlanırsa 30 günlük Tezgâh Pro aktivasyon bağlantısı e-postana gönderilir."}
      </p>
    </div>
  );
}
