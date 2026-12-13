/**
 * Satıcı iyzico istemcisi. Platform merchant / PayTR env **kullanılmaz**.
 * Checkout Form initialize + webhook imza (IYZWSv2 HMAC).
 */

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export type SellerIyzicoCredentials = {
  /** iyzico apiKey */
  apiKey: string;
  /** iyzico secretKey */
  secretKey: string;
  /** Konuşma / merchant id (opsiyonel iz) */
  merchantId: string;
  sandbox?: boolean;
};

export type SellerIyzicoBasketItem = {
  id: string;
  name: string;
  category: string;
  itemType: "PHYSICAL" | "VIRTUAL";
  price: string;
};

export type SellerIyzicoCheckoutInput = {
  credentials: SellerIyzicoCredentials;
  conversationId: string;
  price: string;
  paidPrice: string;
  basketId: string;
  callbackUrl: string;
  buyer: {
    id: string;
    name: string;
    surname: string;
    email: string;
    gsmNumber: string;
    identityNumber: string;
    registrationAddress: string;
    city: string;
    country: string;
    ip: string;
  };
  shippingAddress: {
    contactName: string;
    city: string;
    country: string;
    address: string;
  };
  billingAddress: {
    contactName: string;
    city: string;
    country: string;
    address: string;
  };
  basketItems: readonly SellerIyzicoBasketItem[];
};

export type SellerIyzicoCheckoutResult =
  | { ok: true; token: string; paymentPageUrl: string; conversationId: string }
  | { ok: false; message: string };

function apiBase(sandbox: boolean | undefined): string {
  return sandbox ? "https://sandbox-api.iyzipay.com" : "https://api.iyzipay.com";
}

/**
 * iyzico IYZWSv2 imza: HMAC-SHA256(secret, randomKey + requestPayload).
 * Authorization: IYZWSv2 apiKey:base64(randomKey:signature)
 */
export function buildIyzicoAuthHeader(
  apiKey: string,
  secretKey: string,
  requestPayload: string,
  randomKey: string = randomUUID().replace(/-/g, ""),
): string {
  const dataToSign = randomKey + requestPayload;
  const signature = createHmac("sha256", secretKey).update(dataToSign, "utf8").digest("hex");
  const authorization = Buffer.from(`${randomKey}:${signature}`, "utf8").toString("base64");
  return `IYZWSv2 ${apiKey}:${authorization}`;
}

function timingSafeTextEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Satıcı secret ile webhook token doğrulama (HMAC hex veya düz secret eşlemesi). */
export function verifySellerIyzicoWebhook(input: {
  secretKey: string;
  rawBody: string;
  signatureHeader: string;
  token?: string;
}): boolean {
  const presented = input.signatureHeader.trim();
  if (!presented && !input.token) {
    return false;
  }
  if (presented) {
    const expected = createHmac("sha256", input.secretKey).update(input.rawBody, "utf8").digest("hex");
    if (timingSafeTextEqual(expected, presented.toLowerCase())) {
      return true;
    }
    if (timingSafeTextEqual(input.secretKey, presented)) {
      return true;
    }
  }
  if (input.token) {
    const tokenSig = createHmac("sha256", input.secretKey).update(input.token, "utf8").digest("hex");
    if (presented && timingSafeTextEqual(tokenSig, presented.toLowerCase())) {
      return true;
    }
  }
  return false;
}

export async function requestSellerIyzicoCheckout(
  input: SellerIyzicoCheckoutInput,
  fetchImpl: typeof fetch = fetch,
): Promise<SellerIyzicoCheckoutResult> {
  const payload = {
    locale: "tr",
    conversationId: input.conversationId,
    price: input.price,
    paidPrice: input.paidPrice,
    currency: "TRY",
    basketId: input.basketId,
    paymentGroup: "PRODUCT",
    callbackUrl: input.callbackUrl,
    enabledInstallments: [1],
    buyer: input.buyer,
    shippingAddress: input.shippingAddress,
    billingAddress: input.billingAddress,
    basketItems: input.basketItems,
  };
  const body = JSON.stringify(payload);
  const auth = buildIyzicoAuthHeader(input.credentials.apiKey, input.credentials.secretKey, body);
  const url = `${apiBase(input.credentials.sandbox)}/payment/iyzipos/checkoutform/initialize/auth/ecom`;

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: auth,
      },
      body,
    });
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "iyzico bağlantı hatası.",
    };
  }

  let parsed: {
    status?: string;
    errorMessage?: string;
    token?: string;
    paymentPageUrl?: string;
  };
  try {
    parsed = (await response.json()) as typeof parsed;
  } catch {
    return { ok: false, message: "iyzico yanıtı okunamadı." };
  }
  if (parsed.status !== "success" || !parsed.token || !parsed.paymentPageUrl) {
    return { ok: false, message: parsed.errorMessage?.trim() || "iyzico form başlatılamadı." };
  }
  return {
    ok: true,
    token: parsed.token,
    paymentPageUrl: parsed.paymentPageUrl,
    conversationId: input.conversationId,
  };
}

/** Kuruş → iyzico ondalık TL string (float yok; 2 hane). */
export function minorToIyzicoPrice(amountMinor: number): string {
  if (!Number.isInteger(amountMinor) || amountMinor < 0) {
    throw new Error("iyzico tutarı geçersiz.");
  }
  const lira = Math.trunc(amountMinor / 100);
  const kurus = Math.abs(amountMinor % 100);
  return `${lira}.${String(kurus).padStart(2, "0")}`;
}
