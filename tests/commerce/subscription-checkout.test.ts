import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/commerce/stores/[storeId]/subscription/route";
import { readRefreshedCommerceOffer } from "@/lib/commerce/subscription-checkout-contract";
import { commerceLicenseMerchantOid } from "@/lib/commerce/subscription";
import { CHECKOUT_BILLING_PAYLOAD } from "@/lib/kernel/identity/billing-info";
import { CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD } from "@/lib/kernel/legal/checkout-consent";
import type { HttpIdempotencyRecord, HttpIdempotencyStore } from "@/lib/kernel/http/idempotency";

const mocks = vi.hoisted(() => ({
  findOrder: vi.fn(),
  createOrder: vi.fn(),
  findTrial: vi.fn(),
  reserveTrial: vi.fn(),
  deleteTrial: vi.fn(),
  findSubscription: vi.fn(),
  saveSubscription: vi.fn(),
  findStore: vi.fn(),
  findActiveEntry: vi.fn(),
  readBilling: vi.fn(),
  assertIp: vi.fn(),
  beginCheckout: vi.fn(),
  failOrder: vi.fn(),
  fulfillOrder: vi.fn(),
  idempotencyStore: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    user: { findUnique: async () => ({ id: "owner" }) },
    paymentOrder: { findUnique: mocks.findOrder, create: mocks.createOrder },
    commerceSubscription: { findUnique: mocks.findSubscription },
    commerceTrialConsumption: {
      findUnique: mocks.findTrial,
      create: mocks.reserveTrial,
      deleteMany: mocks.deleteTrial,
    },
  }),
}));
vi.mock("@/lib/kernel/auth/session", () => ({ requireSession: async () => ({ id: "owner", email: "owner@example.test" }) }));
vi.mock("@/lib/kernel/auth/require-provisioned-citizen", () => ({
  requireProvisionedCitizen: async (user: { id: string; email: string }) => user,
}));
vi.mock("@/lib/kernel/security/http-rate-limit", () => ({
  HTTP_RATE_LIMITS: { checkoutUser: "checkout" },
  applyHttpRateLimit: async () => ({ allowed: true }),
}));
vi.mock("@/lib/kernel/http/prisma-idempotency-store", () => ({ createPrismaHttpIdempotencyStore: mocks.idempotencyStore }));
vi.mock("@/lib/commerce/prisma-repository", () => ({
  createPrismaCommerceRepository: () => ({ findStoreForOwner: mocks.findStore }),
}));
vi.mock("@/lib/commerce/subscription-prisma", () => ({
  createPrismaCommerceSubscriptionStore: () => ({ findByStoreId: mocks.findSubscription, save: mocks.saveSubscription }),
}));
vi.mock("@/lib/kernel/pricing/prisma-catalog-store", () => ({
  createPrismaPriceCatalogStore: () => ({ findActiveEntry: mocks.findActiveEntry }),
}));
vi.mock("@/lib/kernel/identity/billing-info-write", () => ({ readBillingInfo: mocks.readBilling }));
vi.mock("@/lib/kernel/identity/prisma-billing-info-store", () => ({ createPrismaBillingInfoStore: vi.fn() }));
vi.mock("@/lib/kernel/payments/paytr/checkout", () => ({
  assertPaytrLiveUserIp: mocks.assertIp,
  resolvePaytrCheckoutUserIp: () => "203.0.113.10",
  resolvePaytrMerchantAppOrigin: () => "https://example.test",
  buildPaytrMerchantBrowserReturnUrl: () => "https://example.test/kasa/donus",
}));
vi.mock("@/lib/kernel/payments/paytr/adapter", () => ({ paytrPaymentProvider: { beginCheckout: mocks.beginCheckout } }));
vi.mock("@/lib/kernel/payments/prisma-order-store", () => ({ createPrismaPaymentOrderStore: vi.fn() }));
vi.mock("@/lib/kernel/payments/clearing", () => ({ failPaymentOrder: mocks.failOrder }));
vi.mock("@/lib/commerce/paytr-license-bridge", () => ({
  COMMERCE_LICENSE_ORDER_PURPOSE: "commerce-license:monthly",
  isCommerceLicenseOrder: (purpose: string) => purpose.startsWith("commerce-license:"),
  fulfillCommerceLicenseFromClearedOrder: mocks.fulfillOrder,
}));

const STORE_ID = "aaaa0000-0000-4000-8000-000000000001";
const PRICE = 149_000;
const PLAN_PRICE = { starter: PRICE, growth: 349_000, scale: 749_000 } as const;
const INTRO_PRICE = { starter: 14_900, growth: 34_900, scale: 374_500 } as const;
const CONSUMED = { id: "old-checkout", consumedAt: new Date(), sealedAt: new Date() };
const TRIAL_REQUEST = {
  ...CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD,
  planCode: "starter",
  expectedTrial: true,
  expectedInitialAmountMinor: INTRO_PRICE.starter,
  expectedRenewalAmountMinor: PRICE,
};
const PAID_REQUEST = { ...TRIAL_REQUEST, expectedTrial: false, expectedInitialAmountMinor: PRICE };

function request(body: unknown, key = randomUUID()) {
  return POST(new Request(`https://example.test/api/commerce/stores/${STORE_ID}/subscription`, {
    method: "POST",
    headers: { "content-type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ storeId: STORE_ID }) });
}

function assertNoPayment() {
  expect(mocks.createOrder).not.toHaveBeenCalled();
  expect(mocks.saveSubscription).not.toHaveBeenCalled();
  expect(mocks.beginCheckout).not.toHaveBeenCalled();
  expect(mocks.reserveTrial).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findOrder.mockResolvedValue(null);
  mocks.createOrder.mockImplementation(async ({ data }) => ({ id: "order-id", ...data }));
  mocks.findTrial.mockResolvedValue(null);
  mocks.reserveTrial.mockImplementation(async ({ data }) => ({ id: data.id, consumedAt: new Date() }));
  mocks.deleteTrial.mockResolvedValue({ count: 1 });
  mocks.findSubscription.mockResolvedValue(null);
  mocks.findStore.mockResolvedValue({ id: STORE_ID, ownerUserId: "owner" });
  mocks.findActiveEntry.mockImplementation(async (_moduleKey: string, unitKey: string) => ({
    isActive: true,
    unitType: "MINOR",
    currencyCode: "TRY",
    amountMinor: PLAN_PRICE[unitKey as keyof typeof PLAN_PRICE] ?? PRICE,
  }));
  mocks.readBilling.mockResolvedValue(CHECKOUT_BILLING_PAYLOAD);
  mocks.beginCheckout.mockResolvedValue({ ok: true, token: "checkout-test-token" });
  const slots = new Map<string, HttpIdempotencyRecord>();
  const store: HttpIdempotencyStore = {
    async begin(input) {
      const current = slots.get(input.key);
      if (current) {
        if (input.requestHash !== current.requestHash) return { kind: "conflict" };
        return current.status === "started" ? { kind: "in_progress" } : { kind: "replay", record: current };
      }
      slots.set(input.key, { ...input, status: "started", statusCode: 0, body: {}, createdAt: new Date() });
      return { kind: "created" };
    },
    async complete({ key, statusCode, body }) {
      const current = slots.get(key)!;
      slots.set(key, { ...current, status: "completed", statusCode, body });
    },
    async abandon({ key }) {
      slots.delete(key);
    },
  };
  mocks.idempotencyStore.mockReturnValue(store);
});

describe("Commerce checkout confirmed offer", () => {
  it.each(["expectedInitialAmountMinor", "expectedTrial", "expectedRenewalAmountMinor"] as const)(
    "rejects checkout without %s",
    async (field) => {
      const body: Partial<typeof TRIAL_REQUEST> = { ...TRIAL_REQUEST };
      delete body[field];
      expect((await request(body)).status).toBe(422);
      assertNoPayment();
      expect(mocks.idempotencyStore).not.toHaveBeenCalled();
    },
  );

  it("returns a paid offer when the trial was consumed; paid checkout requires another request", async () => {
    mocks.findTrial.mockResolvedValue(CONSUMED);
    const key = randomUUID();
    const stale = await request(TRIAL_REQUEST, key);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ apiVersion: "1", ok: false, data: null });
    expect(readRefreshedCommerceOffer(stale.headers)).toEqual({
      planCode: "starter", trial: false, initialAmountMinor: PRICE, renewalAmountMinor: PRICE, blockedReason: "consumed",
    });
    assertNoPayment();
    expect((await request(TRIAL_REQUEST, key)).status).toBe(409);
    assertNoPayment();

    expect((await request(PAID_REQUEST)).status).toBe(200);
    expect(mocks.createOrder).toHaveBeenCalledWith({ data: expect.objectContaining({ amountMinor: PRICE }) });
    expect(mocks.beginCheckout).toHaveBeenCalledWith(expect.objectContaining({ paymentAmountMinor: PRICE, storeCard: false }));
    expect(mocks.reserveTrial).not.toHaveBeenCalled();
  });

  it("blocks a new checkout when the catalog row is closed", async () => {
    mocks.findTrial.mockResolvedValue(CONSUMED);
    mocks.findActiveEntry.mockResolvedValue(null);
    const response = await request(PAID_REQUEST);
    expect(response.status).toBe(409);
    expect(readRefreshedCommerceOffer(response.headers)).toMatchObject({
      trial: false,
      initialAmountMinor: PRICE,
      renewalAmountMinor: PRICE,
      blockedReason: "catalog_closed",
    });
    assertNoPayment();
  });

  it("rejects a stale initial paid price", async () => {
    mocks.findTrial.mockResolvedValue(CONSUMED);
    const stale = await request({ ...PAID_REQUEST, expectedInitialAmountMinor: PRICE - 100 });
    expect(stale.status).toBe(409);
    expect(readRefreshedCommerceOffer(stale.headers)).toMatchObject({ trial: false, initialAmountMinor: PRICE });
    assertNoPayment();
  });

  it("checks the trial flag independently even when the introductory amount is correct", async () => {
    const stale = await request({ ...TRIAL_REQUEST, expectedTrial: false });
    expect(stale.status).toBe(409);
    expect(readRefreshedCommerceOffer(stale.headers)).toMatchObject({
      trial: true,
      initialAmountMinor: INTRO_PRICE.starter,
      renewalAmountMinor: PRICE,
    });
    assertNoPayment();
  });

  it("rejects a stale renewal price even when the introductory amount did not change", async () => {
    const stale = await request({ ...TRIAL_REQUEST, expectedRenewalAmountMinor: PRICE - 100 });
    expect(stale.status).toBe(409);
    expect(readRefreshedCommerceOffer(stale.headers)).toMatchObject({
      trial: true, initialAmountMinor: INTRO_PRICE.starter, renewalAmountMinor: PRICE,
    });
    assertNoPayment();
    expect(mocks.deleteTrial).not.toHaveBeenCalled();
  });

  it("reports a trial consumed between offer read and reservation", async () => {
    mocks.findTrial.mockResolvedValueOnce(null).mockResolvedValue(CONSUMED);
    const stale = await request(TRIAL_REQUEST);
    expect(stale.status).toBe(409);
    expect(readRefreshedCommerceOffer(stale.headers)).toMatchObject({ trial: false, blockedReason: "consumed" });
    assertNoPayment();
  });

  it("does not present a held trial as a paid checkout", async () => {
    mocks.findTrial.mockResolvedValue({ ...CONSUMED, sealedAt: null });
    const stale = await request(TRIAL_REQUEST);
    expect(stale.status).toBe(409);
    expect(readRefreshedCommerceOffer(stale.headers)).toMatchObject({ blockedReason: "held" });
    assertNoPayment();
  });

  it("does not acquire a trial reservation if checkout validation rejects the IP", async () => {
    mocks.assertIp.mockImplementation(() => { throw new Error("IP rejected"); });
    expect((await request(TRIAL_REQUEST)).status).toBe(400);
    assertNoPayment();
  });

  it("opens a matching trial once, replays the success, and rejects a changed body under the same key", async () => {
    const key = randomUUID();
    const response = await request(TRIAL_REQUEST, key);
    expect(response.status).toBe(200);
    const original = await response.json();
    expect(original.data).toMatchObject({ kind: "iframe", iframeUrl: expect.stringContaining("checkout-test-token") });
    const replay = await request(TRIAL_REQUEST, key);
    expect(replay.status).toBe(200);
    expect((await replay.json()).data).toEqual(original.data);
    expect((await request(PAID_REQUEST, key)).status).toBe(409);
    expect(mocks.reserveTrial).toHaveBeenCalledTimes(1);
    expect(mocks.createOrder).toHaveBeenCalledTimes(1);
    expect(mocks.saveSubscription).toHaveBeenCalledWith(expect.objectContaining({
      listPriceMinor: PRICE, trialPending: true, autoRenewalAccepted: true,
    }));
    expect(mocks.beginCheckout).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      paymentAmountMinor: INTRO_PRICE.starter, storeCard: true,
    }));
    expect(mocks.deleteTrial).not.toHaveBeenCalled();
  });

  it.each(["order", "quote", "provider", "iframe"])("releases the exact lease after a %s failure", async (failure) => {
    if (failure === "order") mocks.createOrder.mockRejectedValue(new Error("write failed"));
    if (failure === "quote") mocks.saveSubscription.mockRejectedValue(new Error("write failed"));
    if (failure === "provider") mocks.beginCheckout.mockRejectedValue(new Error("provider failed"));
    if (failure === "iframe") mocks.beginCheckout.mockResolvedValue({ ok: true, token: "" });
    expect((await request(TRIAL_REQUEST)).status).toBe(503);
    const reserved = mocks.reserveTrial.mock.calls[0]?.[0];
    if (!reserved) throw new Error("reserveTrial was not called");
    const { data } = reserved;
    expect(mocks.deleteTrial).toHaveBeenCalledExactlyOnceWith({
      where: { id: data.id, consumedAt: expect.any(Date), sealedAt: null },
    });
    expect(mocks.failOrder).toHaveBeenCalledTimes(failure === "order" ? 0 : 1);
    if (failure === "order" || failure === "quote") expect(mocks.beginCheckout).not.toHaveBeenCalled();
  });

  it.each(["starter", "growth", "scale"] as const)("sells the correct first-month intro price for %s", async (planCode) => {
    const paidAmount = PLAN_PRICE[planCode];
    const introAmount = INTRO_PRICE[planCode];
    const response = await request({
      ...TRIAL_REQUEST,
      planCode,
      expectedInitialAmountMinor: introAmount,
      expectedRenewalAmountMinor: paidAmount,
    });
    expect(response.status).toBe(200);
    expect(mocks.createOrder).toHaveBeenCalledWith({ data: expect.objectContaining({ amountMinor: introAmount }) });
    expect(mocks.beginCheckout).toHaveBeenCalledWith(expect.objectContaining({
      paymentAmountMinor: introAmount,
      storeCard: true,
    }));
    expect(mocks.reserveTrial).toHaveBeenCalledTimes(1);
    expect(mocks.saveSubscription).toHaveBeenCalledWith(expect.objectContaining({
      listPriceMinor: paidAmount,
      trialPending: true,
    }));
  });

  it("derives the intro amount from the live catalog base instead of a hard-coded price", async () => {
    mocks.findActiveEntry.mockImplementation(async (_moduleKey: string, unitKey: string) => ({
      isActive: true,
      unitType: "MINOR",
      currencyCode: "TRY",
      amountMinor: unitKey === "growth" ? 350_001 : PLAN_PRICE[unitKey as keyof typeof PLAN_PRICE] ?? PRICE,
    }));

    const response = await request({
      ...TRIAL_REQUEST,
      planCode: "growth",
      expectedInitialAmountMinor: 35_000,
      expectedRenewalAmountMinor: 350_001,
    });
    expect(response.status).toBe(200);
    expect(mocks.createOrder).toHaveBeenCalledWith({ data: expect.objectContaining({ amountMinor: 35_000 }) });
    expect(mocks.beginCheckout).toHaveBeenCalledWith(expect.objectContaining({ paymentAmountMinor: 35_000 }));
  });

  it.each(["starter", "growth", "scale"] as const)("uses the full list price for %s when the intro right was consumed", async (planCode) => {
    const paidAmount = PLAN_PRICE[planCode];
    mocks.findTrial.mockResolvedValue(CONSUMED);
    const stale = await request({
      ...TRIAL_REQUEST,
      planCode,
      expectedInitialAmountMinor: INTRO_PRICE[planCode],
      expectedRenewalAmountMinor: paidAmount,
    });
    expect(stale.status).toBe(409);
    expect(readRefreshedCommerceOffer(stale.headers)).toEqual({
      planCode,
      trial: false,
      initialAmountMinor: paidAmount,
      renewalAmountMinor: paidAmount,
      blockedReason: "consumed",
    });
    assertNoPayment();

    const paid = await request({
      ...PAID_REQUEST,
      planCode,
      expectedInitialAmountMinor: paidAmount,
      expectedRenewalAmountMinor: paidAmount,
    });
    expect(paid.status).toBe(200);
    expect(mocks.createOrder).toHaveBeenCalledWith({ data: expect.objectContaining({ amountMinor: paidAmount }) });
    expect(mocks.beginCheckout).toHaveBeenCalledWith(expect.objectContaining({
      paymentAmountMinor: paidAmount,
      storeCard: false,
    }));
    expect(mocks.reserveTrial).not.toHaveBeenCalled();
  });

  it("does not reopen PayTR if the same key already produced a paid order", async () => {
    mocks.findOrder.mockResolvedValue({ userId: "owner", purpose: "commerce-license:starter", status: "PAID", amountMinor: PRICE });
    expect((await request(PAID_REQUEST)).status).toBe(409);
    assertNoPayment();
  });

  it("does not act on a concurrently created order or keep its own unused reservation", async () => {
    mocks.createOrder.mockRejectedValue({ code: "P2002" });
    expect((await request(TRIAL_REQUEST)).status).toBe(409);
    expect(mocks.deleteTrial).toHaveBeenCalledTimes(1);
    expect(mocks.failOrder).not.toHaveBeenCalled();
    expect(mocks.saveSubscription).not.toHaveBeenCalled();
    expect(mocks.beginCheckout).not.toHaveBeenCalled();
  });

  it("does not release a prior checkout's lease if retrying its iframe fails", async () => {
    const key = randomUUID();
    mocks.findOrder.mockResolvedValue({
      userId: "owner", purpose: "commerce-license:starter", status: "PENDING",
      amountMinor: INTRO_PRICE.starter, autoRenewalConsentAt: new Date(),
    });
    mocks.findTrial.mockResolvedValue({
      id: commerceLicenseMerchantOid(STORE_ID, key), consumedAt: new Date(), sealedAt: null,
    });
    mocks.beginCheckout.mockResolvedValue({ ok: false });

    expect((await request(TRIAL_REQUEST, key)).status).toBe(503);
    expect(mocks.beginCheckout).toHaveBeenCalledTimes(1);
    expect(mocks.createOrder).not.toHaveBeenCalled();
    expect(mocks.reserveTrial).not.toHaveBeenCalled();
    expect(mocks.deleteTrial).not.toHaveBeenCalled();
    expect(mocks.failOrder).not.toHaveBeenCalled();
  });
});
