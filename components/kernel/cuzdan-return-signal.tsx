"use client";

/**
 * `/cuzdan` ödeme dönüşü — GA4 `purchase` dönüşüm sinyali + masaya geçiş.
 *
 * CRO (P0): tüm tarayıcı ödemeleri `/cuzdan`'a düşüyordu ve burada `trackPurchase`
 * **hiç** çağrılmıyordu (tek davranış `router.refresh()`). GA4 `purchase` gerçek
 * ödemelerde tetiklenmediği için reklam ROI'si kör kalıyordu.
 *
 * Sözleşme:
 * - Dönüşüm yalnız **sunucuda doğrulanmış** ödeme emriyle basılır
 *   (`loadVerifiedPurchase`: oturum sahibi + status PAID/CLEARED). `merchant_oid`
 *   yoksa veya emir kapanmadıysa kart basılmaz.
 * - `sessionStorage` + `transaction_id` (merchantOid) ile **idempotent**:
 *   sayfa yenilemede mükerrer `purchase` gitmez.
 * - `masa` ürün bağlamıdır; buton satın alınan masaya tek tıkla geçirir.
 * - P2: `merchant_oid` var ama emir henüz PENDING ise başarı iddia edilmez;
 *   kısa süreli `router.refresh()` yoklaması ile webhook yarışı kapanır.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { trackPurchase } from "@/lib/kernel/telemetry/funnel";
import { buttonClassName } from "@/components/ui/button";
import { markPurchaseEmitted } from "@/components/kernel/kasa-return-panel";

/** Webhook yarışı: 2,5 sn aralık × en fazla ~90 sn (P1-7 — wallet top-up formu ile aynı tavan). */
const PENDING_POLL_MS = 2_500;
const PENDING_POLL_MAX_MS = 90_000;

const RETURN_HREF = {
  tezgah: "/tezgah",
  sitelerim: "/tezgah/sitelerim",
  "e-ticaret": "/panel/e-ticaret",
  hibe: "/panel/hibe",
  junior: "/junior",
  kurumsal: "/kurumsal/ilanlar",
  career: "/career",
  cuzdan: "/cuzdan",
} as const satisfies Record<string, Route>;

const RETURN_LABEL = {
  tezgah: "Tezgâh’a Dön",
  sitelerim: "Sitelerime Dön",
  "e-ticaret": "E-Ticaret Paneline Geç",
  hibe: "Hibe Proje Dosyasına Geç",
  junior: "Junior Derslerine Geç",
  kurumsal: "İlanlar ve Kısa Listeye Geç",
  career: "YetkinCV Kartıma Dön",
  cuzdan: "Cüzdanda Kal",
} as const satisfies Record<keyof typeof RETURN_HREF, string>;

export type CuzdanReturnDesk = keyof typeof RETURN_HREF;

/** `masa` sorgusu → masa. Tanınmayan değer cüzdana düşer (nötr). */
export function cuzdanReturnDesk(raw: string | null | undefined): CuzdanReturnDesk {
  const value = raw?.trim().toLowerCase() ?? "";
  if (value === "e-ticaret" || value === "eticaret" || value === "commerce" || value === "lisans") {
    return "e-ticaret";
  }
  if (value === "hibe" || value === "grant" || value === "dosya") {
    return "hibe";
  }
  if (value === "junior") {
    return "junior";
  }
  if (value === "tezgah") {
    return "tezgah";
  }
  if (value === "sitelerim" || value === "hosted") {
    return "sitelerim";
  }
  if (value === "kurumsal" || value === "ilan") {
    return "kurumsal";
  }
  if (value === "career" || value === "yetkincv" || value === "kariyer") {
    return "career";
  }
  return "cuzdan";
}

export function cuzdanReturnHref(raw: string | null | undefined): Route {
  return RETURN_HREF[cuzdanReturnDesk(raw)];
}

export function cuzdanReturnLabel(raw: string | null | undefined): string {
  return RETURN_LABEL[cuzdanReturnDesk(raw)];
}

export type CuzdanVerifiedPurchase = {
  merchantOid: string;
  desk: string;
  amountMinor: number;
  currencyCode: string;
  /** GA4 ürün/SKU kimliği; masa adı değil. Sunucu ödeme niyetinden üretir. */
  itemId: string;
  /**
   * Cüzdan kredisi yüklemesi mi? Lisans/paket satın alımlarında false —
   * başarı metni bakiye vaadi taşımaz.
   */
  creditsWallet: boolean;
};

export function CuzdanReturnSignal({
  purchase,
  pendingMerchantOid = null,
  failed = false,
}: {
  purchase: CuzdanVerifiedPurchase | null;
  /**
   * URL'de `merchant_oid` var ama sunucu henüz PAID/CLEARED görmedi.
   * Başarı iddia edilmez; yalnız durum bandı + kısa poll.
   */
  pendingMerchantOid?: string | null;
  /**
   * P0-3: `sonuc=fail` — ödeme başarısız/iptal. Poll başlatılmaz;
   * dürüst hata bandı basılır.
   */
  failed?: boolean;
}) {
  const router = useRouter();
  const [emitted, setEmitted] = useState(false);
  const [pendingTimedOut, setPendingTimedOut] = useState(false);

  useEffect(() => {
    if (!purchase) {
      return;
    }
    if (!markPurchaseEmitted(purchase.merchantOid)) {
      setEmitted(true);
      return;
    }
    trackPurchase({
      itemId: purchase.itemId,
      valueMinor: purchase.amountMinor,
      currency: purchase.currencyCode,
      transactionId: purchase.merchantOid,
    });
    setEmitted(true);
  }, [purchase]);

  useEffect(() => {
    if (purchase || failed || !pendingMerchantOid) {
      return;
    }
    setPendingTimedOut(false);
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - started >= PENDING_POLL_MAX_MS) {
        window.clearInterval(timer);
        setPendingTimedOut(true);
        return;
      }
      router.refresh();
    }, PENDING_POLL_MS);
    // İlk yenilemeyi hemen dene — webhook çoğu zaman 1–2 sn içindedir.
    router.refresh();
    return () => {
      window.clearInterval(timer);
    };
  }, [purchase, pendingMerchantOid, failed, router]);

  if (failed) {
    return (
      <div
        className="mt-4 rounded-2xl border border-rose-300 bg-rose-50/70 p-4"
        data-cuzdan-return-fail=""
        role="alert"
        suppressHydrationWarning
      >
        <p className="text-sm font-semibold text-rose-950">
          Ödeme tamamlanamadı veya iptal edildi.
        </p>
        <p className="mt-1 text-sm leading-6 text-rose-950/80">
          Kartından ücret çekildiyse birkaç dakika içinde banka iadesi görünür.
          Yeniden denemek için aşağıdaki yükleme formunu kullanabilirsin.
        </p>
      </div>
    );
  }

  if (purchase) {
    const desk = cuzdanReturnDesk(purchase.desk);
    // Ş3 / B-03 — hibe dönüşünde ödeme anahtarı masaya taşınır: kullanıcı formu baştan
    // doldurmaz, dosya üretimi aynı `commandKey` ile bağlanır.
    const returnHref =
      desk === "hibe"
        ? (`${RETURN_HREF.hibe}?sekme=proje&odeme=${encodeURIComponent(purchase.merchantOid)}` as Route)
        : RETURN_HREF[desk];
    return (
      <div
        className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4"
        data-cuzdan-return-ok=""
        data-cuzdan-return-desk={desk}
        data-cuzdan-return-oid={purchase.merchantOid}
        suppressHydrationWarning
      >
        <p className="text-sm font-semibold text-emerald-900">Ödeme alındı.</p>
        <p className="mt-1 text-sm leading-6 text-emerald-900/80">
          {purchase.creditsWallet
            ? "Bakiyen hesabına işlendi."
            : "Satın aldığın paket hesabına tanımlandı."}
          {emitted ? " Dönüşüm ölçümü kaydedildi." : ""}
        </p>
        <div className="mt-3">
          <Link href={returnHref} className={buttonClassName("primary", "md")}>
            {RETURN_LABEL[desk]}
          </Link>
        </div>
      </div>
    );
  }

  if (!pendingMerchantOid) {
    return null;
  }

  return (
    <div
      className="mt-4 rounded-2xl border border-amber-300 bg-amber-50/70 p-4"
      data-cuzdan-return-pending=""
      data-cuzdan-return-oid={pendingMerchantOid}
      data-cuzdan-return-pending-timeout={pendingTimedOut ? "1" : "0"}
      role="status"
      aria-live="polite"
      suppressHydrationWarning
    >
      <div className="flex items-start gap-3">
        {!pendingTimedOut ? (
          <span
            aria-hidden="true"
            className="mt-0.5 inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-amber-300 border-t-amber-700"
          />
        ) : null}
        <div>
          <p className="text-sm font-semibold text-amber-950">
            {pendingTimedOut
              ? "Ödeme hâlâ işleniyor olabilir."
              : "Ödemen onaylanıyor, hesabına tanımlanıyor…"}
          </p>
          <p className="mt-1 text-sm leading-6 text-amber-950/80">
            {pendingTimedOut
              ? "Banka onayı biraz gecikebilir. Sayfayı yenileyebilir veya birkaç saniye sonra tekrar bakabilirsin. Başarı, banka bildirimi gelmeden burada gösterilmez."
              : "Banka bildirimi birkaç saniye sürebilir. Bu ekran otomatik yenilenir; başarı iddia edilmez."}
          </p>
        </div>
      </div>
    </div>
  );
}
