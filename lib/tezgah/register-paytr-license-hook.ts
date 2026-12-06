import { registerTezgahLicenseHook } from "@/lib/kernel/payments/tezgah-license-hook";
import { logEvent } from "@/lib/kernel/observability/log";
import { classifyPaymentOrderPurpose, PAYMENT_ORDER_PURPOSE } from "@/lib/kernel/payments/order-purpose";
import { fulfillHostedSiteOrder } from "@/lib/tezgah/hosting/subscription";
import { fulfillTezgahOrder, TEZGAH_CREDIT_ORDER_PURPOSE, TEZGAH_PRO_ORDER_PURPOSE } from "@/lib/tezgah/paid-lane";

/**
 * PayTR CLEARED → Tezgâh Pro süresi veya kredi hakkı. Pro bedeli aynı anda cüzdandan düşer.
 *
 * Misafir checkout işlemi sonradan bağlanmış olsa da yalnız claim yolunda teslim edilir.
 */
export function registerPaytrTezgahLicenseHook(): void {
  registerTezgahLicenseHook(async (order) => {
    const kind = classifyPaymentOrderPurpose(order.purpose);
    if (kind === PAYMENT_ORDER_PURPOSE.HOSTED_SITE) {
      // Barındırılan site aboneliği: durum, katman, bitiş ve revizyon hakkı tek işlemde.
      // Yalnız oturumlu sipariş; misafir yayın aboneliği satın alamaz (site sahibi gerekir).
      if (!order.userId || order.guestCheckout) {
        return;
      }
      await fulfillHostedSiteOrder({
        userId: order.userId,
        merchantOid: order.merchantOid,
        purpose: order.purpose ?? "",
        amountMinor: order.amountMinor,
        currencyCode: order.currencyCode,
        status: order.status,
      });
      return;
    }
    if (
      order.purpose !== TEZGAH_PRO_ORDER_PURPOSE &&
      order.purpose !== TEZGAH_CREDIT_ORDER_PURPOSE &&
      kind !== "TEZGAH_PRO" &&
      kind !== "TEZGAH_CREDIT" &&
      kind !== PAYMENT_ORDER_PURPOSE.GRANT_DOSSIER &&
      kind !== PAYMENT_ORDER_PURPOSE.HIBE_AGENCY
    ) {
      return;
    }
    if (!order.userId || order.guestCheckout) {
      return;
    }
    const result = await fulfillTezgahOrder({
      userId: order.userId,
      merchantOid: order.merchantOid,
      purpose: order.purpose ?? "",
      amountMinor: order.amountMinor,
      currencyCode: order.currencyCode,
      status: order.status,
    });
    logEvent({
      level: "info",
      event: "tezgah.license.hook",
      userId: order.userId,
      merchantOid: order.merchantOid,
      orderId: order.id,
      purpose: order.purpose,
      applied: result.applied,
      reason: result.reason,
    });
  });
}
