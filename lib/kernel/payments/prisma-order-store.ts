import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/kernel/db";
import { bindLedgerStore } from "@/lib/kernel/ledger/prisma-store";
import { parseCurrencyCode } from "@/lib/kernel/money/currency";
import {
  PaymentOrderCasError,
  type ClearPaymentOrderPorts,
  type PaymentOrderSnapshot,
  type PaymentOrderStore,
} from "@/lib/kernel/payments/clearing";

export type PaymentOrderWriteDb = Pick<PrismaClient, "paymentOrder" | "$queryRaw">;

type LockedPaymentOrderRow = {
  id: string;
  /** Faz 3 / §4.1: misafir ödemede NULL. */
  user_id: string | null;
  guest_checkout: boolean;
  merchant_oid: string;
  amount_minor: number;
  currency_code: string;
  status: PaymentOrderSnapshot["status"];
  created_at: Date;
  purpose: string;
  consent_version: string | null;
  distance_contract_accepted: boolean | null;
  digital_immediate_performance_accepted: boolean | null;
};

async function selectPaymentOrderForUpdate(
  db: PaymentOrderWriteDb,
  merchantOid: string,
): Promise<LockedPaymentOrderRow | null> {
  const rows = await db.$queryRaw<LockedPaymentOrderRow[]>`
    SELECT id, user_id, guest_email IS NOT NULL AS guest_checkout,
           merchant_oid, amount_minor, currency_code, status, created_at,
           purpose, consent_version, distance_contract_accepted,
           digital_immediate_performance_accepted
    FROM payment_orders
    WHERE merchant_oid = ${merchantOid}
    FOR UPDATE
  `;
  return rows[0] ?? null;
}

function toOrder(row: {
  id: string;
  userId: string | null;
  guestCheckout?: boolean;
  guestEmail?: string | null;
  merchantOid: string;
  amountMinor: number;
  currencyCode: string;
  status: PaymentOrderSnapshot["status"];
  createdAt: Date;
  purpose?: string;
  consentVersion?: string | null;
  distanceContractAccepted?: boolean | null;
  digitalImmediatePerformanceAccepted?: boolean | null;
}): PaymentOrderSnapshot {
  return {
    id: row.id,
    userId: row.userId,
    ...(row.guestCheckout || row.guestEmail ? { guestCheckout: true } : {}),
    merchantOid: row.merchantOid,
    amountMinor: row.amountMinor,
    currencyCode: parseCurrencyCode(row.currencyCode),
    status: row.status,
    createdAt: row.createdAt,
    purpose: row.purpose,
    consentVersion: row.consentVersion ?? null,
    distanceContractAccepted: row.distanceContractAccepted ?? null,
    digitalImmediatePerformanceAccepted: row.digitalImmediatePerformanceAccepted ?? null,
  };
}

export function bindPaymentOrderStore(db: PaymentOrderWriteDb): PaymentOrderStore {
  return {
    async findByMerchantOid(merchantOid) {
      const locked = await selectPaymentOrderForUpdate(db, merchantOid);
      if (!locked) {
        return null;
      }
      return toOrder({
        id: locked.id,
        userId: locked.user_id,
        guestCheckout: locked.guest_checkout,
        merchantOid: locked.merchant_oid,
        amountMinor: locked.amount_minor,
        currencyCode: locked.currency_code,
        status: locked.status,
        createdAt: locked.created_at,
        purpose: locked.purpose,
        consentVersion: locked.consent_version,
        distanceContractAccepted: locked.distance_contract_accepted,
        digitalImmediatePerformanceAccepted: locked.digital_immediate_performance_accepted,
      });
    },
    async markPaid(id, at) {
      const result = await db.paymentOrder.updateMany({
        where: { id, status: { in: ["PENDING", "FAILED"] } },
        data: { status: "PAID", paidAt: at },
      });
      if (result.count !== 1) {
        throw new PaymentOrderCasError("PAID");
      }
      const row = await db.paymentOrder.findUnique({ where: { id } });
      if (!row) {
        throw new Error("Ödeme emri bulunamadı.");
      }
      return toOrder(row);
    },
    async markCleared(id, at) {
      const result = await db.paymentOrder.updateMany({
        where: { id, status: "PAID" },
        data: { status: "CLEARED", clearedAt: at, clearingStatus: "cleared" },
      });
      if (result.count !== 1) {
        throw new PaymentOrderCasError("CLEARED");
      }
      const row = await db.paymentOrder.findUnique({ where: { id } });
      if (!row) {
        throw new Error("Ödeme emri bulunamadı.");
      }
      return toOrder(row);
    },
    async markFailed(id, at) {
      const result = await db.paymentOrder.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "FAILED", updatedAt: at },
      });
      if (result.count !== 1) {
        throw new PaymentOrderCasError("FAILED");
      }
      const row = await db.paymentOrder.findUnique({ where: { id } });
      if (!row) {
        throw new Error("Ödeme emri bulunamadı.");
      }
      return toOrder(row);
    },
    async listUnclearedPaid() {
      const rows = await db.paymentOrder.findMany({ where: { status: "PAID" } });
      return rows.map(toOrder);
    },
  };
}

export function createPrismaPaymentOrderStore(): PaymentOrderStore {
  return bindPaymentOrderStore(getPrisma());
}

export function createPrismaClearingPorts(): ClearPaymentOrderPorts {
  const prisma = getPrisma();
  return {
    ledger: bindLedgerStore(prisma),
    orders: bindPaymentOrderStore(prisma),
    async runClearingAtomic(work) {
      return prisma.$transaction((tx) =>
        work({
          ledger: bindLedgerStore(tx),
          orders: bindPaymentOrderStore(tx),
        }),
      );
    },
  };
}
