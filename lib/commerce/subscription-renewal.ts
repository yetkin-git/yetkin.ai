import "server-only";

import { createHash } from "node:crypto";
import { getPrisma } from "@/lib/kernel/db";
import { logEvent } from "@/lib/kernel/observability/log";
import { getPaytrCheckoutCredentials } from "@/lib/kernel/payments/paytr/checkout";
import {
  inspectPublicIp,
  isLoopbackIpAddress,
  type PublicIpRejectReason,
} from "@/lib/kernel/security/public-ip";
import { chargeStoredPaytrCard, type StoredCardChargeResult } from "@/lib/commerce/paytr-stored-card";
import {
  applyCommerceRenewalResult,
  decideCommerceRenewal,
  type CommerceRenewalRow,
} from "@/lib/commerce/subscription-lifecycle";

function renewalMerchantOid(storeId: string, now: Date): string {
  const digest = createHash("sha256")
    .update(`commerce-renew:${storeId}:${now.toISOString().slice(0, 10)}`)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
  const compact = storeId.replace(/-/g, "").toLowerCase();
  return `RN${compact}${digest}`.slice(0, 64);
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
    if (step.kind === "charge" && outbound.ok) {
      const owner = await prisma.user.findUnique({ where: { id: row.ownerUserId }, select: { email: true } });
      const email = owner?.email?.trim() ?? "";
      if (email) {
        const outcome = await chargeStoredPaytrCard({
          merchantOid: renewalMerchantOid(row.storeId, now),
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
            reason: outcome.reason,
            action: "charge_failed",
            applied: false,
          });
        }
        chargeOk = outcome.ok;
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
