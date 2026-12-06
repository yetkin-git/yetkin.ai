import type { AmountMinor } from "@/lib/kernel/money/amount-minor";
import type { CurrencyCode } from "@/lib/kernel/money/currency";
import type { CheckoutAnalyticsItem } from "@/lib/kernel/telemetry/checkout-analytics-item";

/** PSP rolü — satıcı adı adaptör klasöründedir (`payments/paytr`). */
export type PaymentProviderId = "merchant";

export type CheckoutBasketItem = {
  name: string;
  amountMinor: AmountMinor;
  quantity: number;
};

export type BeginCheckoutInput = {
  merchantOid: string;
  userIp: string;
  email: string;
  paymentAmountMinor: number;
  currencyCode: CurrencyCode;
  merchantOkUrl: string;
  merchantFailUrl: string;
  userBasket: CheckoutBasketItem[];
  userName?: string;
  userPhone?: string;
  userAddress?: string;
  /** Sunucunun belirlediği ürün/niyet; ödeme sağlayıcısına aktarılmaz. */
  analytics?: CheckoutAnalyticsItem;
  /** PayTR kart saklama. Hash'e girmez; yalnız deneme doğrulamasında açılır. */
  storeCard?: boolean;
};

export type BeginCheckoutResult =
  | {
      ok: true;
      token: string;
      iframeUrl: string;
      merchantOid: string;
      sandboxMode: boolean;
      mockCheckout?: boolean;
    }
  | {
      ok: false;
      reason:
        | "missing_credentials"
        | "invalid_amount"
        | "unsupported_currency"
        | "invalid_user"
        | "pay_api_error"
        | "dev_live_locked";
      message: string;
    };

export type WebhookVerification =
  | { ok: true; merchantOid: string; status: string; amountMinor: AmountMinor }
  | { ok: false; reason: "invalid_signature" | "invalid_payload" | "missing_credentials" };

/**
 * PSP portu — rol `merchant`. Gün 0 somut adaptör `payments/paytr`.
 * İkinci sağlayıcı ancak gerçek adaptör + ayrı merchantOid evreni ile gelir.
 */
export type PaymentProvider = {
  readonly id: PaymentProviderId;
  beginCheckout(input: BeginCheckoutInput): Promise<BeginCheckoutResult>;
  verifyWebhook(payload: unknown): WebhookVerification;
};
