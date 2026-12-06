import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { paytrPaymentProvider } from "@/lib/kernel/payments/paytr/adapter";
import type { BeginCheckoutInput } from "@/lib/kernel/payments/provider";

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  cookies: vi.fn(),
  headers: vi.fn(),
  getToken: vi.fn(),
}));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies, headers: mocks.headers }));
vi.mock("@/lib/kernel/payments/paytr/checkout", () => ({ requestPaytrCheckoutToken: mocks.getToken }));

const amount = toPositiveAmountMinor(100);
const input: BeginCheckoutInput = {
  merchantOid: "SHOP12345",
  userIp: "192.0.2.1",
  email: "private@example.test",
  paymentAmountMinor: amount,
  currencyCode: "TRY",
  merchantOkUrl: "https://yetkin.ai/cuzdan?p=private-token",
  merchantFailUrl: "https://yetkin.ai/cuzdan",
  userName: "Kişisel Ad",
  userBasket: [{ name: "Doğrulama", amountMinor: amount, quantity: 1 }],
  analytics: { itemId: "commerce:starter", audience: "member", trial: true },
};
const ready = {
  ok: true,
  token: "private-paytr-token",
  iframeUrl: "https://www.paytr.com/odeme/guvenli/private-paytr-token",
  merchantOid: input.merchantOid,
  sandboxMode: false,
};

function requestContext(consent: string, referer = "https://yetkin.ai/magazam/lisans") {
  const jar: Record<string, string> = {
    yetkin_cookie_consent: consent,
    _ga: "GA1.1.12345.67890",
    _ga_ABCDE123: "GS2.1.s1700000000$o1$g1",
  };
  mocks.cookies.mockResolvedValue({
    get: (name: string) => jar[name] ? { value: jar[name] } : undefined,
  });
  mocks.headers.mockResolvedValue(new Headers({ referer }));
}

describe("Sunucuda begin_checkout", () => {
  const send = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-ABCDE123");
    vi.stubEnv("GA4_CHECKOUT_API_SECRET", "test-only");
    vi.stubGlobal("fetch", send);
    requestContext("analytics");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("canlı PSP oturumundan sonra rızalı, kişisel verisiz bir olay gönderir", async () => {
    mocks.getToken.mockResolvedValue(ready);
    await expect(paytrPaymentProvider.beginCheckout(input)).resolves.toEqual(ready);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    await mocks.after.mock.calls[0]?.[0]();
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe("/mp/collect");
    expect(JSON.parse(String(options.body))).toMatchObject({
      client_id: "12345.67890",
      events: [{
        name: "begin_checkout",
        params: {
          currency: "TRY",
          value: 1,
          transaction_id: "SHOP12345",
          trial: 1,
          session_id: 1700000000,
          items: [{ item_id: "commerce:starter", price: 1 }],
        },
      }],
    });
    expect(String(options.body)).not.toMatch(/private|Kişisel|192\.0\.2\.1|yetkin\.ai/);
  });

  it.each([
    { ok: false, reason: "pay_api_error" },
    { ...ready, mockCheckout: true },
    { ...ready, sandboxMode: true },
  ])("PSP reddinde veya test kasasında olay planlamaz: %j", async (result) => {
    mocks.getToken.mockResolvedValue(result);
    await paytrPaymentProvider.beginCheckout(input);
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it.each([
    ["necessary", "https://yetkin.ai/tezgah"],
    ["analytics", "https://yetkin.ai/claim/private"],
  ])("rıza yokken veya gizli rotadan ağ isteği yapmaz", async (consent, referer) => {
    requestContext(consent, referer);
    mocks.getToken.mockResolvedValue(ready);
    await paytrPaymentProvider.beginCheckout(input);
    await mocks.after.mock.calls[0]?.[0]();
    expect(send).not.toHaveBeenCalled();
  });
});
