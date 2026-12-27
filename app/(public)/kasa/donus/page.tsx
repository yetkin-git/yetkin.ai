import type { Metadata } from "next";
import { KasaReturnPanel, type KasaReturnState } from "@/components/kernel/kasa-return-panel";
import { purchaseItemIdForPurpose } from "@/lib/kernel/telemetry/purchase-item";
import { pageMetadata } from "@/lib/copy/seo";
import { CUZDAN_SEN } from "@/lib/copy/sen-voice/cuzdan";
import { getSession } from "@/lib/kernel/auth/session";
import { deskForPurpose, loadVerifiedPurchase } from "@/lib/kernel/payments/verified-purchase";

export const metadata: Metadata = pageMetadata({
  title: CUZDAN_SEN.kasaTitle,
  description: CUZDAN_SEN.kasaReturnMetaDescription,
  path: "/kasa/donus",
  robots: { index: false, follow: false },
});

function firstParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * PayTR native (dron) dönüşü — `/kasa/donus?sonuc=ok|fail&merchant_oid=…`.
 *
 * P0-01: `sonuc=ok` tek başına başarı değildir; kullanıcı URL'yi elle yazabilir.
 * Başarı yalnız oturum sahibinin, kapanmış (PAID/CLEARED) bir ödeme emriyle eşleşmesinde
 * gösterilir ve GA4 `purchase` yalnız o durumda basılır. Oturum yoksa (ör. üçüncü taraf
 * iframe çerezi engellenmiş) veya emir henüz kapanmadıysa dönüş "işleniyor" olur:
 * dönüşüm ölçülmez ama şişirilmez.
 */
export default async function DronKasaReturnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const failed = firstParam(query.sonuc) === "fail";
  const merchantOid = firstParam(query.merchant_oid);
  const session = !failed && merchantOid ? await getSession() : null;
  const verified =
    session && merchantOid ? await loadVerifiedPurchase({ userId: session.id, merchantOid }) : null;

  const state: KasaReturnState = failed ? "failed" : verified ? "verified" : "pending";
  // Doğrulanmış emirde masa, emrin niyetinden türetilir (URL'deki `masa` yerine).
  const masa = firstParam(query.masa);
  const desk = verified ? deskForPurpose(verified.purpose) : (masa ?? (state === "pending" ? "cuzdan" : null));
  const heading =
    state === "verified" ? "Ödeme" : state === "pending" ? CUZDAN_SEN.kasaReturnPending : CUZDAN_SEN.kasaTitle;

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
        {CUZDAN_SEN.kasaTitle}
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-[var(--foreground)]" suppressHydrationWarning>
        {heading}
      </h1>
      <KasaReturnPanel
        state={state}
        desk={desk}
        purchase={
          verified
            ? {
                merchantOid: verified.merchantOid,
                valueMinor: verified.amountMinor,
                currency: verified.currencyCode,
                itemId: purchaseItemIdForPurpose(verified.purpose, desk ?? "cuzdan"),
              }
            : null
        }
      />
    </div>
  );
}
