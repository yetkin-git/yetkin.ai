import { WalletTopUpForm } from "@/components/kernel/wallet-top-up-form";
import { CuzdanReturnSignal } from "@/components/kernel/cuzdan-return-signal";
import { LedgerHistory } from "@/components/kernel/ledger-history";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { IconCoin, IconLock, IconWallet } from "@/components/ui/icons";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { StatGrid } from "@/components/ui/stat-grid";
import { buttonClassName } from "@/components/ui/button";
import { requirePageSession } from "@/lib/kernel/auth/session";
import { loadIdentityBoard } from "@/lib/kernel/identity/load";
import { PROFILE_BILLING_SURFACE_HREF } from "@/lib/kernel/identity/types";
import { WALLET_LEDGER_TAKE } from "@/lib/kernel/ledger/display";
import { loadWalletBoard } from "@/lib/kernel/ledger/load";
import {
  loadWalletRecentOrders,
  type WalletOrderBadge,
} from "@/lib/kernel/ledger/wallet-orders";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { formatMinor } from "@/lib/kernel/money/format";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { isPaytrMockCheckoutAllowed, isPaytrSandboxEnabled } from "@/lib/kernel/payments/paytr/checkout";
import { isWalletTopUpPurpose } from "@/lib/kernel/payments/order-purpose";
import { purchaseItemIdForPurpose } from "@/lib/kernel/telemetry/purchase-item";
import { deskForPurpose, loadVerifiedPurchase } from "@/lib/kernel/payments/verified-purchase";
import { isPaymentsPortConfigured } from "@/lib/kernel/payments/port";
import Link from "next/link";
import type { Route } from "next";

function firstQuery(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function orderBadgeTone(badge: WalletOrderBadge): "emerald" | "amber" | "rose" {
  if (badge === "completed") {
    return "emerald";
  }
  if (badge === "refunded") {
    return "rose";
  }
  return "amber";
}

function orderBadgeLabel(
  badge: WalletOrderBadge,
  copy: (typeof SEN_VOICE)["cuzdan"],
): string {
  if (badge === "completed") {
    return copy.orderBadgeCompleted;
  }
  if (badge === "refunded") {
    return copy.orderBadgeRefunded;
  }
  return copy.orderBadgePending;
}

export default async function WalletPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePageSession();
  const query = await searchParams;
  // PayTR tarayıcı dönüşü `merchant_oid` taşır; `sonuc` eklemez.
  // Başarı kartı ve GA4 `purchase` yalnız sunucuda PAID/CLEARED emirle basılır.
  const masa = firstQuery(query.masa);
  const merchantOid = firstQuery(query.merchant_oid);
  // P0-3: `sonuc=fail` başarısız ödemedir; poll başlatılmaz, doğrulama sorgusu atlanır.
  const failed = firstQuery(query.sonuc) === "fail";
  const settled = merchantOid && !failed
    ? await loadVerifiedPurchase({ userId: session.id, merchantOid })
    : null;
  const purchase = settled
    ? {
        merchantOid: settled.merchantOid,
        // `masa` ürün bağlamıdır; yoksa ödeme emrinin niyetinden türetilir.
        desk: masa ?? deskForPurpose(settled.purpose),
        itemId: purchaseItemIdForPurpose(settled.purpose, deskForPurpose(settled.purpose)),
        amountMinor: settled.amountMinor,
        currencyCode: settled.currencyCode,
        creditsWallet: isWalletTopUpPurpose(settled.purpose),
      }
    : null;
  // P2: webhook henüz PENDING iken boş ekran yerine durum bandı + kısa poll.
  const pendingMerchantOid = merchantOid && !failed && !purchase ? merchantOid : null;
  const [board, identity, recentOrders] = await Promise.all([
    loadWalletBoard(session.id),
    loadIdentityBoard(session.id),
    loadWalletRecentOrders(session.id),
  ]);
  const copy = SEN_VOICE.cuzdan;
  const liveBalance =
    board == null
      ? null
      : formatMinor(board.wallet?.amountMinor ?? 0, board.wallet?.currencyCode ?? SETTLEMENT_CURRENCY);

  return (
    <RoomFrame>
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
      <div className="mt-3">
        <Link
          href={PROFILE_BILLING_SURFACE_HREF as Route}
          className={buttonClassName("outline", "sm")}
        >
          {copy.billingHrefLabel}
        </Link>
      </div>
      <CuzdanReturnSignal purchase={purchase} pendingMerchantOid={pendingMerchantOid} failed={failed} />
      <StatGrid
        columns={3}
        items={[
          {
            label: copy.balanceLabel,
            value: liveBalance ?? copy.balanceGuestValue,
            hint: liveBalance ? copy.balanceHintLive : copy.balanceHintGuest,
            icon: <IconWallet />,
          },
          {
            label: copy.historyLabel,
            value: board ? String(board.entries.length) : copy.historyGuestValue,
            hint: board?.hasMore ? copy.historyHintLive(WALLET_LEDGER_TAKE) : copy.historyHintGuest,
            icon: <IconLock />,
          },
          {
            label: copy.currencyLabel,
            value: copy.currencyValue,
            hint: copy.currencyHint,
            icon: <IconCoin />,
          },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card variant="featured" title={copy.topUpTitle}>
          <WalletTopUpForm
            enabled
            paymentsReady={isPaymentsPortConfigured() || isPaytrMockCheckoutAllowed()}
            sandbox={isPaytrSandboxEnabled()}
            profileFullName={identity?.user?.displayName ?? null}
          />
        </Card>
        {/* P0-04: cüzdan iade düğmesi yok — bakiye platform içi kredidir; kural metni her zaman görünür. */}
        <Card variant="ink" title={copy.refundTitle} bodyClassName="text-white/70">
          <p>{copy.refundBody}</p>
        </Card>
        <Card variant="ink" title={copy.closedLoopTitle} bodyClassName="text-white/70">
          {copy.closedLoopBody}
        </Card>
      </div>
      <Card variant="featured" title={copy.ordersTitle}>
        {recentOrders === null ? (
          <p className="text-sm text-[var(--muted)]">{copy.ordersUnavailable}</p>
        ) : recentOrders.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">{copy.ordersEmpty}</p>
        ) : (
          <ul className="space-y-3">
            {recentOrders.map((row) => (
              <li
                key={row.merchantOid}
                className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3 last:border-0 last:pb-0"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold">{row.purposeLabel}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {row.createdAtLabel} · {row.merchantOid}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <p className="text-sm font-semibold">{row.amountLabel}</p>
                  <Badge tone={orderBadgeTone(row.badge)}>
                    {orderBadgeLabel(row.badge, copy)}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {board === null ? (
        <div className="space-y-3">
          <Badge tone="amber">{copy.unboundBadge}</Badge>
          <p className="text-sm text-[var(--muted)]">{copy.unboundBody}</p>
        </div>
      ) : (
        <LedgerHistory entries={board.entries} hasMore={board.hasMore} />
      )}
    </RoomFrame>
  );
}
