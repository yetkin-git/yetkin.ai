import { createHmac } from "node:crypto";
import { toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { logEvent } from "@/lib/kernel/observability/log";
import {
  isPaytrCheckoutUserComplete,
  normalizeTrMobilePhone,
} from "@/lib/kernel/identity/billing-info";
import {
  isPaytrMockCheckoutAllowed,
  tryPaytrDevOnlyMockCheckout,
} from "@/lib/kernel/payments/paytr/mock-checkout";
import {
  classifyForwardedIp,
  CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS,
  listForwardedIps,
  parseTrustedProxyHops,
  resolveTrustedForwardedIp,
  UNKNOWN_REQUEST_IP,
  isPrivateOrLoopbackIp,
} from "@/lib/kernel/security/trusted-proxy";
import { getPaytrIframeUrl } from "@/lib/kernel/payments/paytr/iframe-embed";

export {
  buildPaytrMockCheckoutToken,
  isPaytrMockCheckoutAllowed,
  PAYTR_MOCK_TOKEN_PREFIX,
  tryPaytrDevOnlyMockCheckout,
} from "@/lib/kernel/payments/paytr/mock-checkout";

export {
  getPaytrIframeUrl,
  PAYTR_IFRAME_BASE_URL,
} from "@/lib/kernel/payments/paytr/iframe-embed";

/** PayTR panel dönüşü — `https://yetkin.ai/cuzdan` (trailing slash yok). */
const PAYTR_MERCHANT_WALLET_RETURN_PATH = "/cuzdan";

/**
 * Ödeme dönüş masası — ürün bağlamı.
 * `/cuzdan` dönüşünde `?masa=` bu değeri taşır; `/kasa/donus` paneli aynı sicili
 * `kasaReturnDesk` ile okur. Tanınmayan değer tezgâha düşer.
 *
 * SEO/CRO (P0): parametreyi **hiçbir kod üretmiyordu** — tezgâh pro, kredi paketi,
 * e-ticaret lisansı ve junior paketi ödemesi hep `/cuzdan`'a düşüp cüzdan
 * yüzeyinde kalıyordu. `desk` artık get-token dönüş adresine yazılır.
 *
 * **F2.13 — kurumsal ve kariyer masaları.** Bu liste `tezgah|e-ticaret|hibe|junior|
 * cuzdan` ile sınırlıydı. `POST /api/kurumsal/satin-al` `returnDesk: "kurumsal"`,
 * `POST /api/career/yetkincv/purchase` ise `YETKINCV_PUBLICATION_RETURN_DESK = "career"`
 * gönderiyor; ikisi de listede olmadığı için `buildPaytrMerchantBrowserReturnUrl`
 * `?masa=` parametresini **sessizce düşürüyordu**. Sonuç: 2.900 TL'lik kurumsal
 * paketi satın alan işveren ödeme sonrası cüzdan sayfasına düşüyor, "ne satın
 * aldım?" sorusuna cevap bulamıyordu. İki masa eklendi; dönüş paneli de
 * (`kasaReturnDesk` / `KASA_RETURN_HREF`) bu iki masayı kendi yüzeyine indirir.
 */
export const PAYTR_RETURN_DESKS = [
  "tezgah",
  "sitelerim",
  "e-ticaret",
  "hibe",
  "junior",
  "kurumsal",
  "career",
  "cuzdan",
] as const;
export type PaytrReturnDesk = (typeof PAYTR_RETURN_DESKS)[number];

/** Katalog satırı olmayan / tanınmayan masa → cüzdan (nötr dönüş). */
export const PAYTR_DEFAULT_RETURN_DESK: PaytrReturnDesk = "cuzdan";

export function isPaytrReturnDesk(value: string | null | undefined): value is PaytrReturnDesk {
  const normalized = value?.trim().toLowerCase() ?? "";
  return (PAYTR_RETURN_DESKS as readonly string[]).includes(normalized);
}

export const PAYTR_GET_TOKEN_URL = "https://www.paytr.com/odeme/api/get-token";
/** Cüzdan yükleme tek çekim — vade farkı `total_amount` sapmasını kapatır. */
export const PAYTR_IFRAME_NO_INSTALLMENT = "1" as const;
export const PAYTR_IFRAME_MAX_INSTALLMENT = "0" as const;
export const PAYTR_WEBHOOK_PATH = "/api/payments/webhooks/paytr";

export type PaytrCheckoutCredentials = {
  merchantId: string;
  merchantKey: string;
  merchantSalt: string;
  testMode: boolean;
};

export type PaytrUserBasketItem = {
  name: string;
  amountMinor: number;
  quantity: number;
};

export type PaytrCheckoutTokenInput = {
  merchantOid: string;
  userIp: string;
  email: string;
  paymentAmountMinor: number;
  userName?: string;
  userPhone?: string;
  userAddress?: string;
  merchantOkUrl: string;
  merchantFailUrl: string;
  userBasket: PaytrUserBasketItem[];
  paymentType?: "card" | "eft";
  installmentCount?: number;
  currency?: "TL";
  non3d?: "0" | "1";
  timeoutLimitMinutes?: number;
  debugOn?: boolean;
  storeCard?: boolean;
};

export type PaytrCheckoutTokenResult =
  | {
      ok: true;
      token: string;
      iframeUrl: string;
      merchantOid: string;
      sandboxMode: boolean;
      /** Yalnız PAYTR_ALLOW_MOCK_CHECKOUT + kimlik yok + üretim dışı. CREDIT yazmaz. */
      mockCheckout?: boolean;
    }
  | {
      ok: false;
      reason:
        | "missing_credentials"
        | "invalid_amount"
        | "invalid_user"
        | "pay_api_error"
        | "dev_live_locked";
      message: string;
    };

export class PaytrProductionSafetyError extends Error {
  readonly code = "PAYTR_PRODUCTION_SAFETY" as const;
  readonly flag: "PAYTR_SANDBOX" | "PAYTR_ALLOW_MOCK_CHECKOUT";

  constructor(flag: "PAYTR_SANDBOX" | "PAYTR_ALLOW_MOCK_CHECKOUT", context: string) {
    const message =
      flag === "PAYTR_ALLOW_MOCK_CHECKOUT"
        ? `[PAYTR] PAYTR_ALLOW_MOCK_CHECKOUT üretimde yasak — ${context}`
        : `[PAYTR] PAYTR_SANDBOX üretimde yasak — ${context}`;
    super(message);
    this.name = "PaytrProductionSafetyError";
    this.flag = flag;
  }
}

export class PaytrMissingCredentialsError extends Error {
  readonly code = "PAYTR_MISSING_CREDENTIALS" as const;

  constructor(context: string) {
    super(
      `PayTR kimlik bilgileri eksik (${context}): PAYTR_MERCHANT_ID, PAYTR_MERCHANT_KEY ve PAYTR_MERCHANT_SALT zorunludur.`,
    );
    this.name = "PaytrMissingCredentialsError";
  }
}

export function isPaytrProductionSafetyError(
  error: unknown,
): error is PaytrProductionSafetyError {
  return error instanceof PaytrProductionSafetyError;
}

export function isPaytrMissingCredentialsError(
  error: unknown,
): error is PaytrMissingCredentialsError {
  return error instanceof PaytrMissingCredentialsError;
}

const notedProductionLabFlags = new Set<string>();

/**
 * Üretimde laboratuvar bayrağı bir kez yazılır.
 * Aynı süreçte ikinci okuma günlüğü şişirmez; hüküm değişmez.
 */
function notePaytrProductionLabFlag(
  flag: "PAYTR_SANDBOX" | "PAYTR_ALLOW_MOCK_CHECKOUT",
  action: string,
): void {
  if (notedProductionLabFlags.has(flag)) {
    return;
  }
  notedProductionLabFlags.add(flag);
  logEvent({
    level: "error",
    event: "paytr.production_safety",
    reason: flag,
    action,
  });
}

export function assertPaytrProductionSafety(context: string): void {
  if (process.env.NODE_ENV !== "production") {
    return;
  }
  if (isPaytrSandboxFlagSet()) {
    notePaytrProductionLabFlag(
      "PAYTR_SANDBOX",
      `PAYTR_SANDBOX üretimde yasak — bayrak yok sayıldı, tahsilat canlı modda sürer (${context})`,
    );
  }
  if (isPaytrMockCheckoutAllowed()) {
    const error = new PaytrProductionSafetyError("PAYTR_ALLOW_MOCK_CHECKOUT", context);
    notePaytrProductionLabFlag(
      "PAYTR_ALLOW_MOCK_CHECKOUT",
      `PAYTR_ALLOW_MOCK_CHECKOUT üretimde yasak — ${context}`,
    );
    throw error;
  }
}

/**
 * Mağaza üçlüsünün tek okuyucusu. Hash, iade, webhook ve Junior kasa bunu çağırır.
 * Argüman verilmezse süreç ortamı okunur. Üretimde sandbox bayrağı `test_mode` açmaz.
 */
export function getPaytrCheckoutCredentials(
  env: NodeJS.ProcessEnv = process.env,
): PaytrCheckoutCredentials | null {
  const merchantId = env.PAYTR_MERCHANT_ID?.trim() ?? "";
  const merchantKey = env.PAYTR_MERCHANT_KEY?.trim() ?? "";
  const merchantSalt = env.PAYTR_MERCHANT_SALT?.trim() ?? "";
  if (!merchantId || !merchantKey || !merchantSalt) {
    return null;
  }
  if (env.NODE_ENV === "production" && isPaytrSandboxFlagSet(env)) {
    notePaytrProductionLabFlag(
      "PAYTR_SANDBOX",
      "PAYTR_SANDBOX üretimde yasak — bayrak yok sayıldı, test_mode 0 kalır (getPaytrCheckoutCredentials)",
    );
  }
  const testMode = isPaytrSandboxEnabled(env);
  return { merchantId, merchantKey, merchantSalt, testMode };
}

/** Ham bayrak. Üretim bunu yok sayar; günlük `notePaytrProductionLabFlag` yazar. */
export function isPaytrSandboxFlagSet(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const flag = env.PAYTR_SANDBOX?.trim();
  return flag === "1" || flag?.toLowerCase() === "true";
}

/**
 * Laboratuvarda deneme mağazası. Üretimde bayrak dolu olsa da false döner.
 * Fiş, IP kalkanı ve çalışma kipi bu hükmü okur.
 */
export function isPaytrSandboxEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.NODE_ENV === "production") {
    return false;
  }
  return isPaytrSandboxFlagSet(env);
}

/** Fail-closed / sandbox sicili. Mock ve boş üçlü CREDIT yazmaz. */
export type PaytrRuntimeMode = "unconfigured" | "mock" | "sandbox" | "live";

export function readPaytrRuntimeMode(
  env: Record<string, string | undefined> = process.env,
): PaytrRuntimeMode {
  const merchantId = env.PAYTR_MERCHANT_ID?.trim() ?? "";
  const merchantKey = env.PAYTR_MERCHANT_KEY?.trim() ?? "";
  const merchantSalt = env.PAYTR_MERCHANT_SALT?.trim() ?? "";
  const triple = Boolean(merchantId && merchantKey && merchantSalt);
  if (!triple) {
    if (env.NODE_ENV === "production" && isPaytrMockCheckoutAllowed(env)) {
      notePaytrProductionLabFlag(
        "PAYTR_ALLOW_MOCK_CHECKOUT",
        "PAYTR_ALLOW_MOCK_CHECKOUT üretimde yasak — çalışma kipi mock okunmaz (readPaytrRuntimeMode)",
      );
      return "unconfigured";
    }
    return isPaytrMockCheckoutAllowed(env) ? "mock" : "unconfigured";
  }
  if (isPaytrSandboxFlagSet(env)) {
    if (env.NODE_ENV === "production") {
      notePaytrProductionLabFlag(
        "PAYTR_SANDBOX",
        "PAYTR_SANDBOX üretimde yasak — fiş canlıdır, çalışma kipi sandbox kalır, Junior kasası açılmaz (readPaytrRuntimeMode)",
      );
    }
    return "sandbox";
  }
  return "live";
}

/**
 * `next dev` canlı üçlüyle get-token açmasın.
 * Üretim ve vitest (`NODE_ENV=test`) bu kilide girmez.
 * Bilinçli istisna: `PAYTR_ALLOW_LIVE_CHECKOUT_IN_DEV=1`.
 */
export function isPaytrDevLiveCheckoutBlocked(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.NODE_ENV === "production" || env.NODE_ENV === "test") {
    return false;
  }
  if (readPaytrRuntimeMode(env) !== "live") {
    return false;
  }
  const flag = env.PAYTR_ALLOW_LIVE_CHECKOUT_IN_DEV?.trim().toLowerCase();
  return flag !== "1" && flag !== "true";
}

export function paytrDevLiveCheckoutBlockedMessage(): string {
  return "Geliştirme ortamı canlı PayTR tahsilatı açmaz. PAYTR_SANDBOX=1 kullanın veya PAYTR_ALLOW_LIVE_CHECKOUT_IN_DEV=1 ile bilinçli açın.";
}

/** Yalnız sandbox veya canlı üçlü bakiyeye CREDIT doğurabilir (HMAC / valör sonrası). */
export function paytrRuntimeCreditsWallet(
  mode: PaytrRuntimeMode = readPaytrRuntimeMode(),
): boolean {
  return mode === "sandbox" || mode === "live";
}

export function requirePaytrCheckoutCredentials(context: string): PaytrCheckoutCredentials {
  const credentials = getPaytrCheckoutCredentials();
  if (!credentials) {
    throw new PaytrMissingCredentialsError(context);
  }
  return credentials;
}

export function isPaytrLoopbackOrPrivateIp(ip: string): boolean {
  return isPrivateOrLoopbackIp(ip);
}

export function assertPaytrLiveUserIp(userIp: string, context: string): void {
  if (process.env.NODE_ENV !== "production") {
    return;
  }
  if (isPaytrSandboxFlagSet()) {
    notePaytrProductionLabFlag(
      "PAYTR_SANDBOX",
      `PAYTR_SANDBOX üretimde yasak — bayrak yok sayıldı, user_ip kalkanı durur (${context})`,
    );
  }
  const kind = classifyForwardedIp(userIp);
  if (kind !== "public_ipv4" && kind !== "ipv6") {
    throw new Error(`[PAYTR] user_ip üretimde genel IPv4 veya IPv6 olmalıdır (${kind}) — ${context}`);
  }
}

/**
 * Canlı get-token `user_ip` — XFF zincirindeki istemci genel IPv4 veya IPv6.
 * Loopback / boş IP canlı iFrame'i gri bırakır. Sandbox 127.0.0.1 kabul eder.
 */
export function resolvePaytrCheckoutUserIp(
  headers: Headers,
  env: Record<string, string | undefined> = process.env,
): string {
  if (env.NODE_ENV === "production" && isPaytrSandboxFlagSet(env)) {
    notePaytrProductionLabFlag(
      "PAYTR_SANDBOX",
      "PAYTR_SANDBOX üretimde yasak — user_ip canlı kuralıyla seçilir (resolvePaytrCheckoutUserIp)",
    );
  }
  const live = !isPaytrSandboxEnabled(env);
  const configuredHops = parseTrustedProxyHops(env);
  const hops = live
    ? Math.max(configuredHops, CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS)
    : configuredHops;
  const parts = listForwardedIps(headers);
  if (hops > 0 && parts.length > 0) {
    const start = Math.max(0, parts.length - hops);
    for (let i = start; i < parts.length; i++) {
      const ip = parts[i];
      const kind = ip ? classifyForwardedIp(ip) : "unknown";
      if (ip && (kind === "public_ipv4" || kind === "ipv6")) {
        return ip;
      }
    }
  }
  const trusted = resolveTrustedForwardedIp(headers, env);
  if (!live && (trusted === UNKNOWN_REQUEST_IP || classifyForwardedIp(trusted) === "private")) {
    return trusted === UNKNOWN_REQUEST_IP ? "127.0.0.1" : trusted;
  }
  return trusted;
}

/** Panel `https://yetkin.ai/` ile eşleşen köken — sondaki `/` yok. */
export function resolvePaytrMerchantAppOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "";
  if (process.env.NODE_ENV === "production") {
    if (!raw) {
      throw new Error("[PAYTR] NEXT_PUBLIC_APP_URL üretimde zorunludur.");
    }
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error("[PAYTR] NEXT_PUBLIC_APP_URL üretimde geçerli HTTPS köken olmalıdır.");
    }
    if (parsed.protocol !== "https:") {
      throw new Error("[PAYTR] NEXT_PUBLIC_APP_URL üretimde HTTPS olmalıdır.");
    }
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
      throw new Error("[PAYTR] NEXT_PUBLIC_APP_URL üretimde localhost olamaz.");
    }
    return `${parsed.protocol}//${parsed.host}`;
  }
  return (raw || "http://localhost:3000").replace(/\/+$/, "");
}

/** `https://yetkin.ai/cuzdan/` → `https://yetkin.ai/cuzdan` */
export function normalizePaytrMerchantReturnUrl(url: string): string {
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host}${path}${parsed.search}`;
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
}

/**
 * Panel dönüş adresi. `desk` verilirse ürün bağlamı `?masa=` olarak korunur;
 * masa yoksa adres masa parametresi taşımaz (nötr cüzdan dönüşü).
 *
 * `merchantOid` verilirse `merchant_oid=` eklenir: dönüş sayfası bunu sunucuda
 * doğrular (oturum sahibi + PAID/CLEARED) ve `purchase` olayını tekilleştirir.
 *
 * Örnek: `buildPaytrMerchantBrowserReturnUrl("https://yetkin.ai", "e-ticaret")`
 * → `https://yetkin.ai/cuzdan?masa=e-ticaret`
 */
export function buildPaytrMerchantBrowserReturnUrl(
  origin: string,
  desk?: string | null,
  merchantOid?: string | null,
): string {
  const base = origin.trim().replace(/\/+$/, "");
  const url = new URL(`${base}${PAYTR_MERCHANT_WALLET_RETURN_PATH}`);
  const normalized = desk?.trim().toLowerCase() ?? "";
  if (isPaytrReturnDesk(normalized) && normalized !== PAYTR_DEFAULT_RETURN_DESK) {
    url.searchParams.set("masa", normalized);
  }
  const oid = merchantOid?.trim() ?? "";
  if (/^[A-Za-z0-9_-]{6,64}$/u.test(oid)) {
    url.searchParams.set("merchant_oid", oid);
  }
  return normalizePaytrMerchantReturnUrl(url.toString());
}

/**
 * PayTR API sınır katmanı: TRY minor → ondalık string (1300 → "13.00").
 * `.toFixed(2)` yalnızca burada görülür.
 */
export function formatPaytrPaymentAmount(paymentAmountMinor: number): string {
  if (!Number.isInteger(paymentAmountMinor) || paymentAmountMinor <= 0) {
    throw new Error("PayTR payment_amount geçersiz.");
  }
  toPositiveAmountMinor(paymentAmountMinor);
  return (paymentAmountMinor / 100).toFixed(2);
}

export function encodePaytrUserBasket(items: PaytrUserBasketItem[]): string {
  const payload = items.map((item) => [
    item.name.slice(0, 128),
    formatPaytrPaymentAmount(item.amountMinor),
    item.quantity,
  ]);
  return Buffer.from(JSON.stringify(payload)).toString("base64");
}

/** Tek kalem sepet. Birim fiyat kuruş tam sayıdır. Sepet satırında ondalık TL durur. */
export function encodePaytrSingleBasket(name: string, unitPriceMinor: number, quantity = 1): string {
  return encodePaytrUserBasket([{ name, amountMinor: unitPriceMinor, quantity }]);
}

/** Sepet Σ(birim × adet) — kart/vitrin amountMinor ile get-token payment_amount aynı kapıda durur. */
export function paytrUserBasketTotalMinor(items: readonly PaytrUserBasketItem[]): number {
  let total = 0;
  for (const item of items) {
    if (!Number.isInteger(item.amountMinor) || item.amountMinor <= 0) {
      throw new Error("PayTR sepet tutarı geçersiz.");
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error("PayTR sepet adedi geçersiz.");
    }
    total += item.amountMinor * item.quantity;
  }
  if (!Number.isInteger(total) || total <= 0) {
    throw new Error("PayTR sepet toplamı geçersiz.");
  }
  return total;
}

export function paytrBasketMatchesPayment(
  items: readonly PaytrUserBasketItem[],
  paymentAmountMinor: number,
): boolean {
  try {
    return paytrUserBasketTotalMinor(items) === paymentAmountMinor;
  } catch {
    return false;
  }
}

export function buildPaytrIframeUrl(token: string): string {
  return getPaytrIframeUrl(token);
}

/**
 * iFrame get-token HMAC — PayTR resmi sıra:
 * merchant_id + user_ip + merchant_oid + email + payment_amount + user_basket
 * + no_installment + max_installment + currency + test_mode + merchant_salt
 * payment_amount gövdede kuruş tam sayı stringidir; sepet birim fiyatı ondalık TL kalır.
 */
export function buildPaytrTokenHash(params: {
  credentials: PaytrCheckoutCredentials;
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
    `${params.credentials.merchantId}${params.userIp}${params.merchantOid}` +
    `${params.email}${params.paymentAmount}${params.userBasket}` +
    `${params.noInstallment}${params.maxInstallment}${params.currency}${params.testMode}`;
  return createHmac("sha256", params.credentials.merchantKey)
    .update(hashStr + params.credentials.merchantSalt)
    .digest("base64");
}

export async function requestPaytrCheckoutToken(
  input: PaytrCheckoutTokenInput,
  fetchImpl: typeof fetch = fetch,
): Promise<PaytrCheckoutTokenResult> {
  assertPaytrProductionSafety("requestPaytrCheckoutToken");
  assertPaytrLiveUserIp(input.userIp, "requestPaytrCheckoutToken");

  if (!Number.isInteger(input.paymentAmountMinor) || input.paymentAmountMinor <= 0) {
    return {
      ok: false,
      reason: "invalid_amount",
      message: "Ödeme tutarı geçersiz.",
    };
  }

  if (!paytrBasketMatchesPayment(input.userBasket, input.paymentAmountMinor)) {
    return {
      ok: false,
      reason: "invalid_amount",
      message: "PayTR sepet tutarı ödeme tutarı ile eşleşmiyor.",
    };
  }

  const credentials = getPaytrCheckoutCredentials();
  if (credentials && isPaytrDevLiveCheckoutBlocked()) {
    logEvent({
      level: "error",
      event: "paytr.checkout.dev_live_blocked",
      reason: "dev_live_locked",
      merchantOid: input.merchantOid,
    });
    return {
      ok: false,
      reason: "dev_live_locked",
      message: paytrDevLiveCheckoutBlockedMessage(),
    };
  }
  if (!credentials) {
    const mock = tryPaytrDevOnlyMockCheckout(input.merchantOid);
    if (mock) {
      return {
        ok: true,
        token: mock.token,
        iframeUrl: buildPaytrIframeUrl(mock.token),
        merchantOid: mock.merchantOid,
        sandboxMode: mock.sandboxMode,
        mockCheckout: true,
      };
    }
    return {
      ok: false,
      reason: "missing_credentials",
      message: isPaytrMockCheckoutAllowed()
        ? "PayTR kimlik bilgileri tanımlı değil. Mock ödeme yalnızca NODE_ENV !== production iken çalışır."
        : "PayTR kimlik bilgileri tanımlı değil. Yerel mock için PAYTR_ALLOW_MOCK_CHECKOUT=true gerekir.",
    };
  }

  const paymentAmount = String(toPositiveAmountMinor(input.paymentAmountMinor));
  const userBasket = encodePaytrUserBasket(input.userBasket);
  const currency = input.currency ?? "TL";
  const testMode = credentials.testMode ? "1" : "0";
  const noInstallment = PAYTR_IFRAME_NO_INSTALLMENT;
  const maxInstallment = PAYTR_IFRAME_MAX_INSTALLMENT;

  const paytrToken = buildPaytrTokenHash({
    credentials,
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

  if (!isPaytrCheckoutUserComplete(input)) {
    return {
      ok: false,
      reason: "invalid_user",
      message: "Ödeme için ad, açık adres ve geçerli cep telefonu zorunludur.",
    };
  }

  const userName = input.userName!.trim();
  const userAddress = input.userAddress!.trim();
  const userPhone = normalizeTrMobilePhone(input.userPhone);
  if (!userPhone) {
    return {
      ok: false,
      reason: "invalid_user",
      message: "Ödeme için ad, açık adres ve geçerli cep telefonu zorunludur.",
    };
  }

  const merchantOkUrl = normalizePaytrMerchantReturnUrl(input.merchantOkUrl);
  const merchantFailUrl = normalizePaytrMerchantReturnUrl(input.merchantFailUrl);

  const body = new URLSearchParams({
    merchant_id: credentials.merchantId,
    user_ip: input.userIp,
    merchant_oid: input.merchantOid,
    email: input.email,
    payment_amount: paymentAmount,
    paytr_token: paytrToken,
    user_basket: userBasket,
    debug_on: (input.debugOn ?? credentials.testMode) ? "1" : "0",
    test_mode: testMode,
    no_installment: noInstallment,
    max_installment: maxInstallment,
    currency,
    merchant_ok_url: merchantOkUrl,
    merchant_fail_url: merchantFailUrl,
    user_name: userName,
    user_address: userAddress,
    user_phone: userPhone,
    timeout_limit: String(input.timeoutLimitMinutes ?? 30),
  });
  if (input.storeCard) {
    body.set("store_card", "1");
  }

  let response: Response;
  try {
    response = await fetchImpl(PAYTR_GET_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "PayTR bağlantı hatası.";
    return { ok: false, reason: "pay_api_error", message };
  }

  let payload: { status?: string; token?: string; reason?: string };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    return { ok: false, reason: "pay_api_error", message: "PayTR yanıtı okunamadı." };
  }

  if (payload.status !== "success" || !payload.token) {
    return {
      ok: false,
      reason: "pay_api_error",
      message: payload.reason ?? "PayTR token alınamadı.",
    };
  }

  return {
    ok: true,
    token: payload.token,
    iframeUrl: buildPaytrIframeUrl(payload.token),
    merchantOid: input.merchantOid,
    sandboxMode: credentials.testMode,
  };
}
