import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { logEvent } from "@/lib/kernel/observability/log";
import { CLAIM_TOKEN_TTL_MS, createClaimToken, isGuestProOrder } from "@/lib/tezgah/guest-claim";
import { deliverGuestClaimMail } from "@/lib/tezgah/guest-claim-mail";

// Outlasts the bounded SMTP attempt. Another worker can recover an abandoned lease.
const LEASE_MS = 60_000;

export type GuestClaimMailResult = "sent" | "already_sent" | "busy" | "retryable" | "ineligible";

export async function retryGuestClaimMail(
  merchantOid: string,
  { authorizedResend = false, now = new Date() }: { authorizedResend?: boolean; now?: Date } = {},
): Promise<GuestClaimMailResult> {
  const { paymentOrder } = getPrisma();
  const order = await paymentOrder.findUnique({
    where: { merchantOid },
    select: {
      id: true, merchantOid: true, guestEmail: true, provider: true, currencyCode: true,
      purpose: true, status: true, userId: true, amountMinor: true, claimToken: true,
      claimTokenExpiresAt: true, claimTokenUsedAt: true, claimDeliveredAt: true,
      claimMailSentAt: true, claimMailLeaseUntil: true,
    },
  });
  if (!order || !isGuestProOrder(order) || order.status !== "CLEARED" || order.claimDeliveredAt ||
      (order.claimTokenUsedAt && (!authorizedResend || !order.userId))) {
    return "ineligible";
  }
  if (order.claimMailSentAt && !authorizedResend) return "already_sent";
  if (order.claimMailLeaseUntil && order.claimMailLeaseUntil > now) return "busy";

  const currentToken = order.claimTokenExpiresAt && order.claimTokenExpiresAt > now
    ? order.claimToken : null;
  const token = currentToken ?? createClaimToken();
  const expiresAt = currentToken ? order.claimTokenExpiresAt : new Date(now.getTime() + CLAIM_TOKEN_TTL_MS);
  const lease = new Date(now.getTime() + LEASE_MS);
  const acquired = await paymentOrder.updateMany({
    where: {
      id: order.id, status: "CLEARED", userId: order.userId, guestEmail: order.guestEmail,
      claimToken: order.claimToken,
      claimTokenUsedAt: order.claimTokenUsedAt, claimDeliveredAt: null,
      claimMailSentAt: order.claimMailSentAt, claimMailLeaseUntil: order.claimMailLeaseUntil,
    },
    data: {
      claimToken: token, claimTokenExpiresAt: expiresAt, claimMailLeaseUntil: lease, claimMailSentAt: null,
    },
  });
  if (acquired.count !== 1) return "busy";

  let sent = false;
  try {
    sent = await deliverGuestClaimMail({
      email: order.guestEmail.trim().toLowerCase(), claimToken: token,
      amountMinor: order.amountMinor, merchantOid,
    }) === "sent";
  } catch (error) {
    logEvent({
      level: "warn", event: "tezgah.guest.claim_mail_failed", merchantOid, orderId: order.id,
      errorName: error instanceof Error ? error.name : "unknown", applied: false,
    });
  }

  // Only the lease holder may record SMTP acceptance or release the retryable attempt.
  const finalized = await paymentOrder.updateMany({
    where: { id: order.id, claimToken: token, claimMailLeaseUntil: lease },
    data: { claimMailLeaseUntil: null, ...(sent ? { claimMailSentAt: new Date() } : {}) },
  });
  if (finalized.count !== 1) return "busy";
  return sent ? "sent" : "retryable";
}
