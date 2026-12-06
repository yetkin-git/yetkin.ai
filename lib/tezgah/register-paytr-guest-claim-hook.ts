import { registerGuestClaimHook } from "@/lib/kernel/payments/guest-claim-hook";
import { logEvent } from "@/lib/kernel/observability/log";
import { retryGuestClaimMail } from "@/lib/tezgah/guest-claim-delivery";

/**
 * Faz 3 / §4.1 — misafir CLEARED sipariş → `/claim/[token]` bağlantısı postalanır.
 * PayTR aynı CLEARED bildirimi tekrar ilettiğinde yalnız bekleyen posta denenir.
 */
export function registerPaytrTezgahGuestClaimHook(): void {
  registerGuestClaimHook(async (order) => {
    if ((!order.guestCheckout && order.userId !== null) || order.status !== "CLEARED") {
      return;
    }
    const outcome = await retryGuestClaimMail(order.merchantOid);
    if (outcome === "sent" || outcome === "retryable") {
      logEvent({
        level: outcome === "sent" ? "info" : "warn",
        event: "tezgah.guest.claim_notified",
        merchantOid: order.merchantOid,
        orderId: order.id,
        amountMinor: order.amountMinor,
        applied: outcome === "sent",
        reason: outcome,
      });
    }
  });
}
