import "server-only";

import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { writeSuperAdminAudit } from "@/lib/kernel/admin/audit-log";
import { bindSuperAdminAuditWriter } from "@/lib/kernel/admin/prisma-super-admin-audit";
import { getPrisma } from "@/lib/kernel/db";
import { bindLedgerStore } from "@/lib/kernel/ledger/prisma-store";
import type { LedgerStore } from "@/lib/kernel/ledger/types";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { logEvent } from "@/lib/kernel/observability/log";
import { getPaytrCheckoutCredentials } from "@/lib/kernel/payments/paytr/checkout";
import { tezgahCreditsToRevoke } from "@/lib/kernel/payments/wallet-card-refund";
import {
  refundUnusedWalletBalance,
  warnWhenSuperAdminRefundAuditMissed,
  type WalletCardRefundPorts,
  type WalletCardRefundRow,
  type WalletCardRefundStatus,
  type WalletCardRefundStore,
} from "@/lib/kernel/payments/wallet-card-refund";

type RefundDb = {
  id: string;
  merchant_oid: string | null;
  amount_minor: number;
  status: string;
};

function toRow(row: RefundDb): WalletCardRefundRow {
  return {
    id: row.id,
    merchantOid: row.merchant_oid,
    amountMinor: Number(row.amount_minor),
    status: row.status as WalletCardRefundStatus,
  };
}

type RefundSql = Pick<PrismaClient, "$queryRaw" | "$executeRaw">;

export function bindWalletCardRefundStore(db: RefundSql): WalletCardRefundStore {
  return {
    async lockBalanceMinor(userId) {
      const rows = await db.$queryRaw<{ amount_minor: number }[]>`
        SELECT amount_minor
        FROM wallets
        WHERE user_id = ${userId} AND currency_code = ${SETTLEMENT_CURRENCY}
        FOR UPDATE
      `;
      return Number(rows[0]?.amount_minor ?? 0);
    },
    async listClearedOrders(userId) {
      // Karta iade yalnız **kullanılmamış cüzdan yüklemesi** için. Aktif ürün bedeli
      // (Pro, Commerce, YetkinCV yayını, kurumsal paket, Akademi/Junior lisansı) buraya hiç gelmez.
      // Bu filtre `isActivatedProductRefundBlocked` ile aynı listeyi taşımak zorundadır;
      // eksik bir niyet satırı ürünü nakit iadeye açar.
      // Akademi/Junior slug'lı dizgiler `NOT LIKE` ile elenir (`academy-license:%`, `junior-license:%`).
      const rows = await db.$queryRaw<{ merchant_oid: string; amount_minor: number; purpose: string }[]>`
        SELECT merchant_oid, amount_minor, purpose
        FROM payment_orders
        WHERE user_id = ${userId}
          AND status = 'CLEARED'
          AND currency_code = ${SETTLEMENT_CURRENCY}
          AND purpose NOT IN (
            'TEZGAH_PRO',
            'tezgah-license:pro',
            'COMMERCE_LICENSE',
            'commerce-license:monthly',
            'CAREER_PUBLICATION',
            'career-license:yetkincv-publication',
            'KURUMSAL_SCREENING',
            'kurumsal-license:job-screening-pack',
            'ACADEMY_LICENSE',
            'JUNIOR_LICENSE',
            'HOSTED_SITE'
          )
          AND purpose NOT LIKE 'academy-license:%'
          AND purpose NOT LIKE 'junior-license:%'
          AND purpose NOT LIKE 'hosted-site:%'
          AND purpose NOT LIKE 'commerce-license:%'
          AND purpose NOT LIKE 'career-license:yetkincv-publication:%'
          AND (
            order_purpose IS NULL
            OR order_purpose NOT IN (
              'TEZGAH_PRO',
              'COMMERCE_LICENSE',
              'CAREER_PUBLICATION',
              'KURUMSAL_SCREENING',
              'ACADEMY_LICENSE',
              'JUNIOR_LICENSE',
              'HOSTED_SITE'
            )
          )
        ORDER BY cleared_at DESC NULLS LAST, created_at DESC
      `;
      return rows.map((row) => ({
        merchantOid: row.merchant_oid,
        amountMinor: Number(row.amount_minor),
        purpose: row.purpose,
      }));
    },
    async sumReservedByOid(userId) {
      const rows = await db.$queryRaw<{ merchant_oid: string; reserved: number }[]>`
        SELECT merchant_oid, COALESCE(SUM(amount_minor), 0)::int AS reserved
        FROM wallet_card_refunds
        WHERE user_id = ${userId}
          AND merchant_oid IS NOT NULL
          AND status IN ('PENDING', 'ACCEPTED', 'SUCCEEDED')
        GROUP BY merchant_oid
      `;
      const map: Record<string, number> = {};
      for (const row of rows) {
        map[row.merchant_oid] = Number(row.reserved);
      }
      return map;
    },
    async findByIdempotencyKey(idempotencyKey) {
      const rows = await db.$queryRaw<RefundDb[]>`
        SELECT id, merchant_oid, amount_minor, status
        FROM wallet_card_refunds
        WHERE idempotency_key = ${idempotencyKey}
        LIMIT 1
      `;
      const row = rows[0];
      return row ? toRow(row) : null;
    },
    async listOpen(userId) {
      const rows = await db.$queryRaw<RefundDb[]>`
        SELECT id, merchant_oid, amount_minor, status
        FROM wallet_card_refunds
        WHERE user_id = ${userId}
          AND status IN ('PENDING', 'ACCEPTED')
        ORDER BY created_at ASC
      `;
      return rows.map(toRow);
    },
    async insert(input) {
      const id = randomUUID();
      const rows = await db.$queryRaw<RefundDb[]>`
        INSERT INTO wallet_card_refunds (
          id, user_id, merchant_oid, amount_minor, currency_code, status, idempotency_key, detail, created_at
        )
        VALUES (
          ${id},
          ${input.userId},
          ${input.merchantOid},
          ${input.amountMinor},
          ${SETTLEMENT_CURRENCY},
          ${input.status},
          ${input.idempotencyKey},
          ${input.detail ?? null},
          NOW()
        )
        RETURNING id, merchant_oid, amount_minor, status
      `;
      const row = rows[0];
      if (!row) {
        throw new Error("İade kaydı yazılamadı.");
      }
      return toRow(row);
    },
    async mark(id, status, detail, settled) {
      if (settled) {
        await db.$executeRaw`
          UPDATE wallet_card_refunds
          SET status = ${status}, detail = ${detail}, settled_at = NOW()
          WHERE id = ${id}
        `;
        return;
      }
      await db.$executeRaw`
        UPDATE wallet_card_refunds
        SET status = ${status}, detail = ${detail}
        WHERE id = ${id}
      `;
    },
  };
}

async function revokeTezgahCreditsForCardRefund(
  db: RefundSql,
  input: { userId: string; refundedMinor: number },
): Promise<void> {
  const rows = await db.$queryRaw<{ remaining: number; unit_minor: number }[]>`
    SELECT remaining, unit_minor
    FROM tezgah_credit_balances
    WHERE user_id = ${input.userId}
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) {
    return;
  }
  const drop = tezgahCreditsToRevoke({
    remaining: Number(row.remaining),
    unitMinor: Number(row.unit_minor),
    refundedMinor: input.refundedMinor,
  });
  if (drop <= 0) {
    return;
  }
  await db.$executeRaw`
    UPDATE tezgah_credit_balances
    SET remaining = GREATEST(remaining - ${drop}, 0),
        updated_at = NOW()
    WHERE user_id = ${input.userId}
  `;
}

export async function refundUnusedWalletBalanceForUser(userId: string): Promise<
  Awaited<ReturnType<typeof refundUnusedWalletBalance>>
> {
  const prisma = getPrisma();
  const result = await prisma.$transaction(
    async (tx) => {
      const ports: WalletCardRefundPorts = {
        refunds: bindWalletCardRefundStore(tx),
        ledger: bindLedgerStore(tx) as LedgerStore,
        paytrConfigured: getPaytrCheckoutCredentials() != null,
        adjustTezgahCreditBalance: (input) => revokeTezgahCreditsForCardRefund(tx, input),
      };
      return refundUnusedWalletBalance(ports, userId);
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
  try {
    // Self-servis iade idari kayıt değildir. Aktör SUPER_ADMIN_USER_ID değilse
    // writeSuperAdminAudit false döner ve satır açmaz. Vatandaş izi
    // wallet_card_refunds.detail içine (refundedByActor, refundedMinor) yazıldı.
    const written = await writeSuperAdminAudit(bindSuperAdminAuditWriter(prisma), {
      actorUserId: userId,
      action: "manual_refund",
      target: userId,
      detail: `refundedMinor=${result.refundedMinor}`,
    });
    warnWhenSuperAdminRefundAuditMissed(written, {
      userId,
      refundedMinor: result.refundedMinor,
    });
  } catch (error) {
    logEvent({
      level: "warn",
      event: "super_admin_audit.append_failed",
      action: "manual_refund",
      userId,
      amountMinor: result.refundedMinor,
      errorName: error instanceof Error ? error.name : "Error",
    });
  }
  return result;
}
