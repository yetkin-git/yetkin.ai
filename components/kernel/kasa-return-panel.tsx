"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { CUZDAN_SEN } from "@/lib/copy/sen-voice/cuzdan";
import { emitPaytrIframeReturnIfEmbedded } from "@/lib/kernel/payments/paytr/iframe-embed";
import { trackPurchase } from "@/lib/kernel/telemetry/funnel";
import { buttonClassName } from "@/components/ui/button";

const KASA_RETURN_REDIRECT_MS = 3_000;

const KASA_RETURN_HREF = {
  tezgah: "/tezgah",
  sitelerim: "/tezgah/sitelerim",
  "e-ticaret": "/panel/e-ticaret",
  hibe: "/panel/hibe",
  junior: "/junior",
  kurumsal: "/kurumsal/ilanlar",
  career: "/career",
  cuzdan: "/cuzdan",
} as const satisfies Record<string, Route>;

/** Dönüş buton metni — satın alınan masaya tek tıkla geçiş. */
const KASA_RETURN_LABEL = {
  tezgah: "Tezgâh’a Dön",
  sitelerim: "Sitelerime Dön",
  "e-ticaret": "E-Ticaret Paneline Geç",
  hibe: "Hibe Proje Dosyasına Geç",
  junior: "Junior Derslerine Geç",
  kurumsal: "İlanlar ve Kısa Listeye Geç",
  career: "Kariyer Masasına Geç",
  cuzdan: "Cüzdana Dön",
} as const satisfies Record<keyof typeof KASA_RETURN_HREF, string>;

export type KasaReturnDesk = keyof typeof KASA_RETURN_HREF;

/**
 * Dönüş durumu. Yalnız `verified` başarı gösterir ve GA4 `purchase` basar; bu durum
 * sunucuda `loadVerifiedPurchase` ile doğrulanmış ödeme emri gerektirir.
 * `pending`: `sonuc=ok` geldi ama banka onayı henüz doğrulanmadı (ya da oturum/emir
 * yok). Başarı iddia edilmez. `failed`: `sonuc=fail`.
 */
export type KasaReturnState = "verified" | "pending" | "failed";

export type KasaReturnPurchase = {
  merchantOid: string;
  valueMinor: number;
  currency: string;
  /** GA4 ürün/SKU kimliği; masa adı değil. Sunucu ödeme niyetinden üretir. */
  itemId?: string;
};

/**
 * Ödeme dönüşü çalışma masasına iner.
 * Tezgâh Pro ve kredi → tezgâh. Lisans → e-ticaret. Dosya → hibe.
 * Junior paketi → junior. Kurumsal ilan paketi → kurumsal.
 * YetkinCV yayını → career. Cüzdan yüklemesi → cüzdan.
 * Tanınmayan işaret tezgâha düşer. Akademi adresi üretilmez.
 */
export function kasaReturnDesk(raw: string | null | undefined): KasaReturnDesk {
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
  // F2.13 — B2B ilan paketi ve YetkinCV yayını kendi masasına döner.
  if (value === "kurumsal" || value === "ik" || value === "b2b") {
    return "kurumsal";
  }
  if (value === "career" || value === "kariyer" || value === "yetkincv") {
    return "career";
  }
  if (value === "cuzdan") {
    return "cuzdan";
  }
  if (value === "sitelerim" || value === "hosted") {
    return "sitelerim";
  }
  return "tezgah";
}

export function kasaReturnHref(desk: string | null | undefined): Route {
  return KASA_RETURN_HREF[kasaReturnDesk(desk)];
}

export function kasaReturnLabel(desk: string | null | undefined): string {
  return KASA_RETURN_LABEL[kasaReturnDesk(desk)];
}

/**
 * GA4 `purchase` idempotans anahtarı — sayfa yenilemede mükerrer dönüşüm olmaz.
 *
 * `trackPurchase` aynı `transaction_id`'yi GA4 tarafında da tekilleştirir; bu
 * tarayıcı kilidi ayrıca ağ isteğini de keser. Anahtar `sessionStorage`'da tutulur
 * (çerez değil; KVKK/çerez onayı gerektirmez). Depolama kapalıysa (gizli pencere)
 * ölçüm yine bir kez dener — dönüşüm körlüğü depolama hatasına feda edilmez.
 */
export const PURCHASE_EMITTED_KEY = "yetkin:ga4:purchase-emitted";

export function markPurchaseEmitted(merchantOid: string): boolean {
  const key = merchantOid.trim();
  if (!key) {
    return true;
  }
  let storage: Storage | undefined;
  try {
    storage = typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return true;
  }
  if (!storage) {
    return true;
  }
  try {
    const memoryKey = `${PURCHASE_EMITTED_KEY}:${key}`;
    if (storage.getItem(memoryKey)) {
      return false;
    }
    storage.setItem(memoryKey, "1");
    return true;
  } catch {
    return true;
  }
}

/** Eski çağrı adı. Kurs slug'ı masa seçmez; dönüş çalışma masasına iner. */
export function kasaReturnCourseHref(courseSlug: string | null | undefined): Route {
  return kasaReturnHref(courseSlug);
}

/**
 * Ödeme dönüş paneli.
 *
 * - `state="verified"` iken (ve yalnız o zaman) `purchase` dolu gelir: GA4 `purchase`
 *   bir kez basılır (`merchantOid` ile tekilleşir) ve masaya yönlendirilir.
 * - `state="pending"`: başarı iddia edilmez; "işleniyor" gösterilir, dönüşüm basılmaz.
 * - `state="failed"`: başarısızlık metni; dönüşüm basılmaz.
 * - Gömülü (PayTR iframe) akışta üst pencereye yalnız başarısızlıkta `ok=false` gider;
 *   doğrulanmış ve bekleyen dönüşler `ok=true` ile bildirilir. `ok=true` tek başına ödeme
 *   kanıtı değildir: üst pencere başarıyı kendi sunucu yoklamasıyla doğrulamalıdır.
 */
export function KasaReturnPanel({
  state,
  desk = null,
  purchase = null,
}: {
  state: KasaReturnState;
  desk?: string | null;
  purchase?: KasaReturnPurchase | null;
}) {
  const router = useRouter();
  const resolved = kasaReturnDesk(desk);
  const href = kasaReturnHref(desk);
  const label = kasaReturnLabel(desk);
  const [emitted, setEmitted] = useState(false);

  useEffect(() => {
    emitPaytrIframeReturnIfEmbedded(state !== "failed");
  }, [state]);

  useEffect(() => {
    if (state !== "verified" || !purchase) {
      return;
    }
    // Tekilleştirme yalnız GA4 çağrısını engeller; yönlendirme her zaman kurulur
    // (strict-mode çift çalıştırmada yönlendirme kaybolmasın).
    if (markPurchaseEmitted(purchase.merchantOid)) {
      trackPurchase({
        itemId: purchase.itemId ?? resolved,
        valueMinor: purchase.valueMinor,
        currency: purchase.currency,
        transactionId: purchase.merchantOid,
      });
    }
    setEmitted(true);
    const timer = window.setTimeout(() => {
      router.push(href);
    }, KASA_RETURN_REDIRECT_MS);
    return () => window.clearTimeout(timer);
  }, [state, purchase, resolved, href, router]);

  return (
    <div className="mt-6" suppressHydrationWarning>
      {state === "verified" ? (
        <div className="flex flex-col items-center gap-4 text-center" suppressHydrationWarning>
          <span
            aria-hidden="true"
            className="inline-block h-10 w-10 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--safir)]"
          />
          <p className="text-base text-[var(--foreground)]" suppressHydrationWarning>
            {CUZDAN_SEN.kasaReturnVerified}
          </p>
          {emitted ? (
            <p className="text-xs text-[var(--muted)]" data-kasa-purchase-emitted="">
              Ödeme kaydı alındı.
            </p>
          ) : null}
        </div>
      ) : state === "pending" ? (
        <div className="flex flex-col items-center gap-4 text-center" data-kasa-return-pending="" suppressHydrationWarning>
          <span
            aria-hidden="true"
            className="inline-block h-10 w-10 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--safir)]"
          />
          <p className="text-base text-[var(--foreground)]" suppressHydrationWarning>
            {CUZDAN_SEN.kasaReturnPendingBody}
          </p>
        </div>
      ) : (
        <p className="text-sm text-[var(--foreground)]" suppressHydrationWarning>
          {CUZDAN_SEN.kasaReturnFail}
        </p>
      )}
      <Link
        href={href}
        className={buttonClassName("primary", "lg", "mt-6 w-full")}
        data-kasa-return-desk={resolved}
        suppressHydrationWarning
      >
        {state === "failed" ? CUZDAN_SEN.kasaReturnFailCta : label}
      </Link>
    </div>
  );
}
