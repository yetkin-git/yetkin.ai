/**
 * Satıcı PayTR merchant istemcisi. Platform PAYTR_* env üçlüsü **kullanılmaz**.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { getPaytrIframeUrl, PAYTR_GET_TOKEN_URL } from "@/lib/kernel/payments/paytr/checkout";
import {
  buildPaytrWebhookClassicToken,
  normalizePaytrPostedHash,
  parsePaytrWebhookUrlEncoded,
  type PaytrWebhookPayload,
} from "@/lib/kernel/payments/paytr/webhook";

export type SellerPaytrCredentials = {
  merchantId: string;
  merchantKey: string;
  merchantSalt: string;
  testMode?: boolean;
};

export type SellerPaytrBasketItem = {
  name: string;
  amountMinor: number;
  quantity: number;
};

export type SellerPaytrTokenInput = {
  credentials: SellerPaytrCredentials;
  merchantOid: string;
  userIp: string;
  email: string;
  paymentAmountMinor: number;
  userName: string;
  userPhone: string;
  userAddress: string;
  merchantOkUrl: string;
  merchantFailUrl: string;
  userBasket: readonly SellerPaytrBasketItem[];
};

export type SellerPaytrTokenResult =
  | { ok: true; token: string; iframeUrl: string; merchantOid: string }
  | { ok: false; message: string };

function encodeBasket(items: readonly SellerPaytrBasketItem[]): string {
  const rows = items.map((item) => [
    item.name.slice(0, 100),
    (item.amountMinor / 100).toFixed(2),
    String(item.quantity),
  ]);
  return Buffer.from(JSON.stringify(rows), "utf8").toString("base64");
}

function buildTokenHash(input: {
  credentials: SellerPaytrCredentials;
  userIp: string;
  merchantOid: string;
  email: string;
  paymentAmount: string;
  userBasket: string;
  noInstallment: string;
  maxInstallment: string;
  currency: string;
  testMode: string;
}): string {
  const hashStr =
    `${input.credentials.merchantId}${input.userIp}${input.merchantOid}` +
    `${input.email}${input.paymentAmount}${input.userBasket}` +
    `${input.noInstallment}${input.maxInstallment}${input.currency}${input.testMode}`;
  return createHmac("sha256", input.credentials.merchantKey)
    .update(hashStr + input.credentials.merchantSalt)
    .digest("base64");
}

function timingSafeHashEqual(expected: string, received: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Satıcı anahtarıyla iframe token. Platform env okunmaz. */
export async function requestSellerPaytrToken(
  input: SellerPaytrTokenInput,
  fetchImpl: typeof fetch = fetch,
): Promise<SellerPaytrTokenResult> {
  if (!Number.isInteger(input.paymentAmountMinor) || input.paymentAmountMinor <= 0) {
    return { ok: false, message: "Ödeme tutarı geçersiz." };
  }
  const paymentAmount = String(toPositiveAmountMinor(input.paymentAmountMinor));
  const userBasket = encodeBasket(input.userBasket);
  const testMode = input.credentials.testMode ? "1" : "0";
  const noInstallment = "1";
  const maxInstallment = "0";
  const currency = "TL";
  const paytrToken = buildTokenHash({
    credentials: input.credentials,
    userIp: input.userIp,
    merchantOid: input.merchantOid,
    email: input.email,
    paymentAmount,
    userBasket,
    noInstallment,
    maxInstallment,
    currency,
    testMode,
  });

  const body = new URLSearchParams({
    merchant_id: input.credentials.merchantId,
    user_ip: input.userIp,
    merchant_oid: input.merchantOid,
    email: input.email,
    payment_amount: paymentAmount,
    paytr_token: paytrToken,
    user_basket: userBasket,
    debug_on: testMode,
    test_mode: testMode,
    no_installment: noInstallment,
    max_installment: maxInstallment,
    currency,
    merchant_ok_url: input.merchantOkUrl,
    merchant_fail_url: input.merchantFailUrl,
    user_name: input.userName.trim().slice(0, 60),
    user_address: input.userAddress.trim().slice(0, 200),
    user_phone: input.userPhone.trim().slice(0, 20),
    timeout_limit: "30",
  });

  let response: Response;
  try {
    response = await fetchImpl(PAYTR_GET_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "PayTR bağlantı hatası.",
    };
  }

  let payload: { status?: string; token?: string; reason?: string };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    return { ok: false, message: "PayTR yanıtı okunamadı." };
  }
  if (payload.status !== "success" || !payload.token) {
    return { ok: false, message: payload.reason?.trim() || "PayTR token alınamadı." };
  }
  return {
    ok: true,
    token: payload.token,
    iframeUrl: getPaytrIframeUrl(payload.token),
    merchantOid: input.merchantOid,
  };
}

/** Satıcı salt + key ile bildirim HMAC. Platform env yok. */
export function verifySellerPaytrWebhookHash(
  payload: PaytrWebhookPayload,
  credentials: Pick<SellerPaytrCredentials, "merchantKey" | "merchantSalt">,
): boolean {
  const received = normalizePaytrPostedHash(payload.hash);
  const hashStr = buildPaytrWebhookClassicToken(payload, credentials.merchantSalt);
  const calculated = createHmac("sha256", credentials.merchantKey)
    .update(hashStr, "utf8")
    .digest("base64");
  return timingSafeHashEqual(calculated, received);
}

export function parseSellerPaytrWebhook(raw: string): PaytrWebhookPayload {
  return parsePaytrWebhookUrlEncoded(raw);
}

export type { PaytrWebhookPayload };
