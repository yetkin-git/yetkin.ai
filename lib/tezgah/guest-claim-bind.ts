import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import {
  normalizeBillingInput,
  type CheckoutBillingFormState,
  type CheckoutBillingInfo,
} from "@/lib/kernel/identity/billing-info";
import { appendLedgerEntry } from "@/lib/kernel/ledger/engine";
import { bindLedgerStore } from "@/lib/kernel/ledger/prisma-store";
import { toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { ledgerCreditLineForOrder } from "@/lib/kernel/payments/order-purpose";
import { logEvent } from "@/lib/kernel/observability/log";
import { isGuestProOrder } from "@/lib/tezgah/guest-claim";
import { fulfillTezgahProInTransaction } from "@/lib/tezgah/paid-lane";

export type BindGuestOrderInput = {
  merchantOid: string;
  claimToken: string;
  userId: string;
  verifiedEmail: string;
  now?: Date;
};

export type BindGuestOrderResult =
  | { ok: true; walletCredited: true; proActivated: true; amountMinor: number }
  | { ok: false; reason: "order_missing" | "wrong_owner" | "not_cleared" | "delivery_failed" };

function readBilling(json: string | null): CheckoutBillingInfo | null {
  if (!json?.trim()) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const normalized = normalizeBillingInput(parsed as CheckoutBillingFormState);
    return normalized.ok ? normalized.billing : null;
  } catch {
    return null;
  }
}

/** Supabase Auth is verified by the caller. All commercial writes commit together. */
export async function bindGuestOrderToUser(
  input: BindGuestOrderInput,
): Promise<BindGuestOrderResult> {
  const prisma = getPrisma();
  let guestBillingJson: string | null = null;
  let result: BindGuestOrderResult;
  try {
    result = await prisma.$transaction(async (tx): Promise<BindGuestOrderResult> => {
      // Same lock as clearing. Re-read all claim predicates after acquiring it.
      const locks = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM payment_orders WHERE merchant_oid = ${input.merchantOid} FOR UPDATE
      `;
      if (!locks[0]) return { ok: false, reason: "order_missing" };
      const order = await tx.paymentOrder.findUnique({ where: { id: locks[0].id } });
      const now = input.now ?? new Date();
      if (!order || !isGuestProOrder(order) || order.claimToken !== input.claimToken ||
          !order.claimTokenExpiresAt || order.claimTokenExpiresAt <= now ||
          (order.claimTokenUsedAt && !order.userId)) {
        return { ok: false, reason: "order_missing" };
      }
      if (order.status !== "CLEARED") return { ok: false, reason: "not_cleared" };
      if ((order.userId && order.userId !== input.userId) ||
          order.guestEmail.trim().toLowerCase() !== input.verifiedEmail) {
        return { ok: false, reason: "wrong_owner" };
      }
      if (order.claimDeliveredAt) {
        if (!order.userId) return { ok: false, reason: "wrong_owner" };
        return { ok: true, walletCredited: true, proActivated: true, amountMinor: order.amountMinor };
      }

      const amountMinor = toPositiveAmountMinor(order.amountMinor);
      const ledger = bindLedgerStore(tx);
      await ledger.lockWallet(input.userId, "TRY");
      const line = ledgerCreditLineForOrder(order);
      const credit = await ledger.findByIdempotencyKey(line.idempotencyKey);
      if (credit && (
        credit.userId !== input.userId || credit.amountMinor !== amountMinor ||
        credit.direction !== "CREDIT" || credit.currencyCode !== "TRY" || credit.purpose !== line.purpose
      )) {
        throw new Error("Misafir siparişin defter kaydı eşleşmiyor.");
      }
      if (!credit) {
        await appendLedgerEntry(ledger, {
          ...line,
          userId: input.userId,
          currencyCode: "TRY",
          amountMinor,
          direction: "CREDIT",
        });
      }
      // The captured amount was verified at clearing; later catalog changes cannot block delivery.
      await fulfillTezgahProInTransaction(tx, {
        userId: input.userId, merchantOid: order.merchantOid, amountMinor, now,
      });
      await tx.paymentOrder.update({
        where: { id: order.id },
        data: {
          userId: input.userId,
          claimTokenUsedAt: order.claimTokenUsedAt ?? now,
          claimDeliveredAt: now,
          updatedAt: now,
        },
      });
      guestBillingJson = order.guestBillingJson;
      return { ok: true, walletCredited: true, proActivated: true, amountMinor };
    });
  } catch (error) {
    logEvent({
      level: "error",
      event: "tezgah.guest.claim_delivery_failed",
      userId: input.userId,
      merchantOid: input.merchantOid,
      applied: false,
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return { ok: false, reason: "delivery_failed" };
  }
  if (!result.ok) return result;

  // Optional profile copy, not part of product delivery; the order keeps its billing snapshot.
  const billing = readBilling(guestBillingJson);
  if (billing) {
    try {
      await prisma.userBillingInfo.upsert({
        where: { userId: input.userId },
        create: {
          userId: input.userId,
          invoiceType: billing.invoiceType === "corporate" ? "CORPORATE" : "INDIVIDUAL",
          fullName: billing.invoiceType === "individual" ? billing.fullName : null,
          tckn: billing.invoiceType === "individual" ? billing.tckn : null,
          companyTitle: billing.invoiceType === "corporate" ? billing.companyTitle : null,
          taxOffice: billing.invoiceType === "corporate" ? billing.taxOffice : null,
          vkn: billing.invoiceType === "corporate" ? billing.vkn : null,
          phone: billing.phone,
          address: billing.address,
          updatedAt: input.now ?? new Date(),
        },
        update: {},
      });
    } catch {
      logEvent({
        level: "warn",
        event: "tezgah.guest.claim_billing_skipped",
        userId: input.userId,
        merchantOid: input.merchantOid,
        applied: true,
        reason: "billing_upsert",
      });
    }
  }

  return result;
}
