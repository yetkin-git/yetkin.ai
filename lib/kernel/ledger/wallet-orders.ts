import "server-only";

/**
 * Vatandaş cüzdanı — kendi kart/ödeme siparişlerinin salt-okunur özeti.
 * Defter CREDIT satırı değildir; PaymentOrder durum şerididir.
 */

import { getPrisma } from "@/lib/kernel/db";
import { parseCurrencyCode, SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { formatMinor } from "@/lib/kernel/money/format";
import { ledgerCreditLineForOrder } from "@/lib/kernel/payments/order-purpose";

export const WALLET_ORDERS_TAKE = 20 as const;

export type WalletOrderBadge = "completed" | "pending" | "refunded";

export type WalletOrderRow = {
  merchantOid: string;
  purposeLabel: string;
  amountLabel: string;
  createdAtLabel: string;
  badge: WalletOrderBadge;
};

export async function loadWalletRecentOrders(userId: string): Promise<WalletOrderRow[] | null> {
  try {
    const prisma = getPrisma();
    const orders = await prisma.paymentOrder.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: WALLET_ORDERS_TAKE,
      select: {
        merchantOid: true,
        purpose: true,
        amountMinor: true,
        currencyCode: true,
        status: true,
        createdAt: true,
      },
    });
    if (orders.length === 0) {
      return [];
    }
    const oids = orders.map((row) => row.merchantOid);
    const refunds = await prisma.walletCardRefund.findMany({
      where: {
        userId,
        merchantOid: { in: oids },
        status: "SUCCEEDED",
      },
      select: { merchantOid: true },
    });
    const refunded = new Set(refunds.map((row) => row.merchantOid));
    return orders.map((row) => {
      const badge: WalletOrderBadge = refunded.has(row.merchantOid)
        ? "refunded"
        : row.status === "PENDING"
          ? "pending"
          : row.status === "CLEARED" || row.status === "PAID"
            ? "completed"
            : "pending";
      return {
        merchantOid: row.merchantOid,
        purposeLabel: ledgerCreditLineForOrder({
          purpose: row.purpose,
          merchantOid: row.merchantOid,
        }).label,
        amountLabel: formatMinor(
          row.amountMinor,
          row.currencyCode ? parseCurrencyCode(row.currencyCode) : SETTLEMENT_CURRENCY,
        ),
        createdAtLabel: row.createdAt.toLocaleString("tr-TR", {
          dateStyle: "medium",
          timeStyle: "short",
        }),
        badge,
      };
    });
  } catch {
    return null;
  }
}
