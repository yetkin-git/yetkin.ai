import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { isPrismaUniqueViolation } from "@/lib/kernel/db-errors";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { logEvent } from "@/lib/kernel/observability/log";
import {
  clearSuccessfulPaymentOrder,
  failPaymentOrder,
  type PaymentOrderSnapshot,
} from "@/lib/kernel/payments/clearing";
import { PAYMENT_ORDER_PURPOSE } from "@/lib/kernel/payments/order-purpose";
import { getPaytrCheckoutCredentials } from "@/lib/kernel/payments/paytr/checkout";
import {
  createPrismaClearingPorts,
  createPrismaPaymentOrderStore,
} from "@/lib/kernel/payments/prisma-order-store";
import {
  inspectPublicIp,
  isLoopbackIpAddress,
  type PublicIpRejectReason,
} from "@/lib/kernel/security/public-ip";
import { createPrismaLedgerStore } from "@/lib/kernel/ledger/prisma-store";
import { createPrismaPriceCatalogStore } from "@/lib/kernel/pricing/prisma-catalog-store";
import { fulfillCommerceLicenseFromClearedOrder } from "@/lib/commerce/paytr-license-bridge";
import { chargeStoredPaytrCard, type StoredCardChargeResult } from "@/lib/commerce/paytr-stored-card";
import { normalizeCommercePlan } from "@/lib/commerce/plan-gates";
import { commerceLicensePurpose, commercePlanUnitForCode } from "@/lib/commerce/plan-offer";
import { createPrismaCommerceRepository } from "@/lib/commerce/prisma-repository";
import { commerceLicenseMerchantOid } from "@/lib/commerce/subscription";
import {
  applyCommerceRenewalResult,
  decideCommerceRenewal,
  type CommerceRenewalRow,
} from "@/lib/commerce/subscription-lifecycle";
import { createPrismaCommerceSubscriptionStore } from "@/lib/commerce/subscription-prisma";

type RenewalPaymentOrderRow = {
  id: string;
  userId: string | null;
  merchantOid: string;
  purpose: string;
  amountMinor: number;
  currencyCode: string;
  status: PaymentOrderSnapshot["status"];
};

function renewalPurpose(planCode: unknown): string {
  return commerceLicensePurpose(commercePlanUnitForCode(normalizeCommercePlan(planCode)));
}

function renewalMerchantOid(storeId: string, now: Date, amountMinor: number, purpose: string): string | null {
  return commerceLicenseMerchantOid(
    storeId,
    `renewal:${now.toISOString().slice(0, 10)}:${amountMinor}:${purpose}`,
  );
}

/** Loopback / unspecified adresler. PayTR hash'i bunlarla tutmaz. */
export function isLoopbackAddress(raw: string): boolean {
  return isLoopbackIpAddress(raw);
}

/** PayTR CAPI hash'i `user_ip` taşır. Yerel veya özel adres gönderirsek hash tutmaz. */
export function readOutboundPublicIp(
  env: NodeJS.ProcessEnv = process.env,
): { ok: true; ip: string } | { ok: false; reason: PublicIpRejectReason } {
  const inspected = inspectPublicIp(env.OUTBOUND_PUBLIC_IP);
  if (inspected.ok) {
    return { ok: true, ip: inspected.ip };
  }
  return { ok: false, reason: inspected.reason };
}

function logOutboundConfigAlarm(outbound: { ok: false; reason: PublicIpRejectReason }): void {
  // Operatör alarmı: bu satır canlıda nöbetçi tarafından görülmelidir.
  console.error(
    JSON.stringify({
      level: "error",
      event: "commerce.subscription.renewal",
      reason: "blocked_config",
      detail:
        outbound.reason === "missing"
          ? "OUTBOUND_PUBLIC_IP eksik; yenileme çekimi yapılmadı."
          : "OUTBOUND_PUBLIC_IP genel adres kapsamı dışında; yenileme çekimi yapılmadı.",
      action: "operator_attention",
    }),
  );
  logEvent({
    level: "error",
    event: "commerce.subscription.renewal",
    reason: "blocked_config",
    action: outbound.reason,
    applied: false,
  });
}

function logPaytrCredentialsAlarm(): void {
  console.error(
    JSON.stringify({
      level: "error",
      event: "commerce.subscription.renewal",
      reason: "paytr_credentials_missing",
      detail: "PAYTR_MERCHANT_ID/KEY/SALT eksik; yenileme çekimi yapılmadı.",
      action: "operator_attention",
    }),
  );
  logEvent({
    level: "error",
    event: "commerce.subscription.renewal",
    reason: "paytr_credentials_missing",
    action: "operator_attention",
    applied: false,
  });
}

function blockedChargeFailureReason(outcome: Extract<StoredCardChargeResult, { ok: false }>): "paytr_credentials_missing" | "card_token_missing" | null {
  if (outcome.reason === "missing_credentials") {
    return "paytr_credentials_missing";
  }
  if (outcome.reason === "missing_tokens") {
    return "card_token_missing";
  }
  return null;
}

function renewalOrderMatches(
  order: RenewalPaymentOrderRow,
  input: { userId: string; purpose: string; amountMinor: number },
): boolean {
  return (
    order.userId === input.userId &&
    order.purpose === input.purpose &&
    order.amountMinor === input.amountMinor &&
    order.currencyCode === SETTLEMENT_CURRENCY
  );
}

async function openRenewalPaymentOrder(input: {
  prisma: ReturnType<typeof getPrisma>;
  userId: string;
  merchantOid: string;
  purpose: string;
  amountMinor: number;
  autoRenewalConsentAt: Date | null;
}): Promise<{ ok: true; order: RenewalPaymentOrderRow; created: boolean } | { ok: false }> {
  const select = {
    id: true,
    userId: true,
    merchantOid: true,
    purpose: true,
    amountMinor: true,
    currencyCode: true,
    status: true,
  } as const;
  let order: RenewalPaymentOrderRow | null = await input.prisma.paymentOrder.findUnique({
    where: { merchantOid: input.merchantOid },
    select,
  });
  let created = false;
  if (!order) {
    try {
      order = await input.prisma.paymentOrder.create({
        data: {
          userId: input.userId,
          provider: "paytr",
          merchantOid: input.merchantOid,
          purpose: input.purpose,
          orderPurpose: PAYMENT_ORDER_PURPOSE.COMMERCE_LICENSE,
          amountMinor: input.amountMinor,
          currencyCode: SETTLEMENT_CURRENCY,
          status: "PENDING",
          autoRenewalAccepted: input.autoRenewalConsentAt != null,
          autoRenewalConsentAt: input.autoRenewalConsentAt,
        },
        select,
      });
      created = true;
    } catch (error) {
      if (!isPrismaUniqueViolation(error)) {
        throw error;
      }
      order = await input.prisma.paymentOrder.findUnique({
        where: { merchantOid: input.merchantOid },
        select,
      });
    }
  }
  if (!order || !renewalOrderMatches(order, input)) {
    return { ok: false };
  }
  return { ok: true, order, created };
}

async function settleSuccessfulRenewalPayment(input: {
  userId: string;
  merchantOid: string;
  amountMinor: number;
  now: Date;
}): Promise<{ ok: true } | { ok: false }> {
  try {
    const cleared = await clearSuccessfulPaymentOrder(createPrismaClearingPorts(), input.merchantOid, input.now, {
      expectedAmountMinor: input.amountMinor,
    });
    const fulfilled = await fulfillCommerceLicenseFromClearedOrder(
      createPrismaCommerceRepository(),
      createPrismaCommerceSubscriptionStore(),
      createPrismaPriceCatalogStore(),
      cleared.order,
      createPrismaLedgerStore(),
      input.now,
      { renewal: true },
    );
    if (!fulfilled.applied && fulfilled.reason !== "already_settled") {
      logEvent({
        level: "error",
        event: "commerce.subscription.renewal",
        userId: input.userId,
        merchantOid: input.merchantOid,
        amountMinor: input.amountMinor,
        reason: `fulfillment_${fulfilled.reason}`,
        action: "operator_attention",
        applied: false,
      });
      return { ok: false };
    }
    return { ok: true };
  } catch (error) {
    logEvent({
      level: "error",
      event: "commerce.subscription.renewal",
      userId: input.userId,
      merchantOid: input.merchantOid,
      amountMinor: input.amountMinor,
      reason: "settlement_exception",
      errorName: error instanceof Error ? error.name : "Error",
      action: "operator_attention",
      applied: false,
    });
    return { ok: false };
  }
}

async function markRenewalPaymentOrderFailed(input: {
  userId: string;
  merchantOid: string;
  now: Date;
}): Promise<PaymentOrderSnapshot | null> {
  try {
    const failed = await failPaymentOrder(createPrismaPaymentOrderStore(), input.merchantOid, input.now);
    return failed.order;
  } catch (error) {
    logEvent({
      level: "error",
      event: "commerce.subscription.renewal",
      userId: input.userId,
      merchantOid: input.merchantOid,
      reason: "payment_order_fail_write_failed",
      errorName: error instanceof Error ? error.name : "Error",
      applied: false,
    });
    return null;
  }
}

/**
 * Süresi dolan deneme ve ücretli lisansları tarar.
 *
 * P0.5 — **fail-closed**: `OUTBOUND_PUBLIC_IP` yoksa veya genel adres değilse
 * çekim **hiç denenmez**. Satır `blocked_config` gerekçesiyle atlanır, abonelik
 * `PAST_DUE`'ya düşürülmez (deneme hakkı yanmaz), operatöre alarm basılır.
 * Eskiden burada `127.0.0.1` ile çekim deneniyor, üç denemede `CANCELED`
 * olunuyordu: ilk ayın sonunda tüm lisanslar sessizce ölüyordu.
 */
export async function runCommerceSubscriptionRenewalScan(now = new Date()): Promise<{
  scanned: number;
  charged: number;
  pastDue: number;
  canceled: number;
  blockedConfig: number;
}> {
  const prisma = getPrisma();
  const outbound = readOutboundPublicIp();
  const paytrCredentials = getPaytrCheckoutCredentials();
  if (!outbound.ok) {
    logOutboundConfigAlarm(outbound);
  }
  if (!paytrCredentials) {
    logPaytrCredentialsAlarm();
  }
  const rows = await prisma.commerceSubscription.findMany({
    where: {
      status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] },
      OR: [
        { currentPeriodEnd: { lte: now } },
        { currentPeriodEnd: null, expiresAt: { lte: now } },
        { currentPeriodEnd: null, trialEndsAt: { lte: now } },
      ],
    },
    select: {
      id: true,
      storeId: true,
      ownerUserId: true,
      status: true,
      listPriceMinor: true,
      expiresAt: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
      autoRenewalAccepted: true,
      autoRenewalConsentAt: true,
      paytrUtoken: true,
      paytrCtoken: true,
      dunningAttempts: true,
      lastDunningAt: true,
      store: { select: { planCode: true } },
    },
    take: 100,
  });
  let charged = 0;
  let pastDue = 0;
  let canceled = 0;
  let blockedConfig = 0;
  for (const row of rows) {
    const view: CommerceRenewalRow = row;
    const step = decideCommerceRenewal(view, now);
    if (step.kind === "skip") {
      continue;
    }
    if ((step.kind === "charge" || step.kind === "past_due") && (!row.paytrUtoken?.trim() || !row.paytrCtoken?.trim())) {
      // Kısmi/eksik CAPI jetonu operatör hatasıdır; aboneyi dunning ile cezalandırma.
      blockedConfig += 1;
      logEvent({
        level: "error",
        event: "commerce.subscription.renewal",
        userId: row.ownerUserId,
        reason: "card_token_missing",
        action: "charge_skipped",
        applied: false,
      });
      continue;
    }
    if (step.kind === "charge" && !paytrCredentials) {
      blockedConfig += 1;
      logEvent({
        level: "error",
        event: "commerce.subscription.renewal",
        userId: row.ownerUserId,
        reason: "paytr_credentials_missing",
        action: "charge_skipped",
        applied: false,
      });
      continue;
    }
    if (step.kind === "charge" && !outbound.ok) {
      // Çekim yolu kapalı: durum yazılmaz, deneme sayacı artmaz, satır iptal edilmez.
      blockedConfig += 1;
      logEvent({
        level: "error",
        event: "commerce.subscription.renewal",
        userId: row.ownerUserId,
        reason: "blocked_config",
        action: "charge_skipped",
        applied: false,
      });
      continue;
    }
    let chargeOk = false;
    let renewalSettled = false;
    let settledMerchantOid: string | undefined;
    if (step.kind === "charge" && outbound.ok) {
      const owner = await prisma.user.findUnique({ where: { id: row.ownerUserId }, select: { email: true } });
      const email = owner?.email?.trim() ?? "";
      if (email) {
        const purpose = renewalPurpose(row.store.planCode);
        const merchantOid = renewalMerchantOid(row.storeId, now, step.amountMinor, purpose);
        if (!merchantOid) {
          blockedConfig += 1;
          logEvent({
            level: "error",
            event: "commerce.subscription.renewal",
            userId: row.ownerUserId,
            reason: "renewal_identity_invalid",
            action: "charge_skipped",
            applied: false,
          });
          continue;
        }
        const settleOrder = async (): Promise<boolean> => {
          const settled = await settleSuccessfulRenewalPayment({
            userId: row.ownerUserId,
            merchantOid,
            amountMinor: step.amountMinor,
            now,
          });
          if (!settled.ok) {
            return false;
          }
          chargeOk = true;
          renewalSettled = true;
          settledMerchantOid = merchantOid;
          return true;
        };
        const opened = await openRenewalPaymentOrder({
          prisma,
          userId: row.ownerUserId,
          merchantOid,
          purpose,
          amountMinor: step.amountMinor,
          autoRenewalConsentAt: row.autoRenewalConsentAt ?? null,
        });
        if (!opened.ok) {
          blockedConfig += 1;
          logEvent({
            level: "error",
            event: "commerce.subscription.renewal",
            userId: row.ownerUserId,
            merchantOid,
            reason: "payment_order_conflict",
            action: "charge_skipped",
            applied: false,
          });
          continue;
        }
        if (opened.order.status === "PAID" || opened.order.status === "CLEARED") {
          if (!(await settleOrder())) {
            continue;
          }
        } else if (opened.order.status === "FAILED") {
          chargeOk = false;
        } else if (!opened.created) {
          logEvent({
            level: "warn",
            event: "commerce.subscription.renewal",
            userId: row.ownerUserId,
            merchantOid,
            reason: "payment_order_pending",
            action: "charge_skipped",
            applied: false,
          });
          continue;
        } else {
          const outcome = await chargeStoredPaytrCard({
            merchantOid,
            email,
            userIp: outbound.ip,
            amountMinor: step.amountMinor,
            utoken: row.paytrUtoken,
            ctoken: row.paytrCtoken,
          });
          if (!outcome.ok) {
            const blockedReason = blockedChargeFailureReason(outcome);
            if (blockedReason) {
              blockedConfig += 1;
              logEvent({
                level: "error",
                event: "commerce.subscription.renewal",
                userId: row.ownerUserId,
                merchantOid,
                reason: blockedReason,
                action: "charge_skipped",
                applied: false,
              });
              continue;
            }
            logEvent({
              level: "warn",
              event: "commerce.subscription.renewal",
              userId: row.ownerUserId,
              merchantOid,
              reason: outcome.reason,
              action: "charge_failed",
              applied: false,
            });
            const failedOrder = await markRenewalPaymentOrderFailed({ userId: row.ownerUserId, merchantOid, now });
            if (!failedOrder) {
              continue;
            }
            if (failedOrder.status === "PAID" || failedOrder.status === "CLEARED") {
              if (!(await settleOrder())) {
                continue;
              }
            } else {
              chargeOk = false;
            }
          } else if (!(await settleOrder())) {
            continue;
          }
        }
      } else {
        // Gerçek hesap e-postası yoksa çekim yapılmaz. Sahte alıcı adresine fatura gitmez.
        logEvent({
          level: "warn",
          event: "commerce.subscription.renewal",
          userId: row.ownerUserId,
          reason: "owner_email_missing",
          applied: false,
        });
      }
    }
    if (renewalSettled) {
      charged += 1;
      logEvent({
        level: "info",
        event: "commerce.subscription.renewal",
        userId: row.ownerUserId,
        merchantOid: settledMerchantOid,
        reason: "ACTIVE",
        applied: true,
        amountMinor: row.listPriceMinor,
      });
      continue;
    }
    const patch = applyCommerceRenewalResult(view, step, chargeOk, now);
    if (!patch) {
      continue;
    }
    await prisma.commerceSubscription.update({
      where: { id: row.id },
      data: patch,
    });
    if (step.kind === "cancel" && step.reason === "auto_renewal_consent_missing") {
      logEvent({
        level: "warn",
        event: "commerce.subscription.renewal",
        userId: row.ownerUserId,
        reason: "auto_renewal_consent_missing",
        action: "period_end_close",
        applied: true,
      });
    }
    if (patch.status === "ACTIVE" && chargeOk) {
      charged += 1;
    } else if (patch.status === "CANCELED") {
      canceled += 1;
    } else if (patch.status === "PAST_DUE") {
      pastDue += 1;
    }
    logEvent({
      level: "info",
      event: "commerce.subscription.renewal",
      userId: row.ownerUserId,
      reason: patch.status,
      applied: chargeOk,
      amountMinor: row.listPriceMinor,
    });
  }
  return { scanned: rows.length, charged, pastDue, canceled, blockedConfig };
}
