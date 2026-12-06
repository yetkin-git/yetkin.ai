import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/(kernel)/auth/claim-order/route";
import { appendLedgerEntry } from "@/lib/kernel/ledger/engine";
import { toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { clearGuestClaimHook } from "@/lib/kernel/payments/guest-claim-hook";
import { clearTezgahLicenseHook } from "@/lib/kernel/payments/tezgah-license-hook";
import { ledgerCreditLineForOrder } from "@/lib/kernel/payments/order-purpose";
import { settlePaytrWebhookSuccess } from "@/lib/kernel/payments/paytr/webhook-settle";
import { bindGuestOrderToUser } from "@/lib/tezgah/guest-claim-bind";
import { retryGuestClaimMail } from "@/lib/tezgah/guest-claim-delivery";
import { loadClaimOrder } from "@/lib/tezgah/guest-claim";
import { TEZGAH_PRO_PERIOD_MS, tezgahProDebitIdempotencyKey } from "@/lib/tezgah/paid-lane";
import { registerPaytrTezgahGuestClaimHook } from "@/lib/tezgah/register-paytr-guest-claim-hook";
import { registerPaytrTezgahLicenseHook } from "@/lib/tezgah/register-paytr-license-hook";
import { createMemoryLedgerStore, createSerializedUnitOfWork } from "../helpers/memory-money";
import { createMemoryPaymentOrderStore } from "../helpers/memory-payment-orders";

const mocks = vi.hoisted(() => ({
  db: vi.fn(),
  mail: vi.fn(),
  profile: vi.fn(),
  createUser: vi.fn(),
  signIn: vi.fn(),
  rateLimit: vi.fn(),
  logEvent: vi.fn(),
}));
vi.mock("@/lib/kernel/db", () => ({ getPrisma: mocks.db }));
vi.mock("@/lib/kernel/ledger/prisma-store", () => ({
  bindLedgerStore: (tx: { ledger: unknown }) => tx.ledger,
}));
vi.mock("@/lib/kernel/observability/log", () => ({ logEvent: mocks.logEvent }));
vi.mock("@/lib/tezgah/guest-claim-mail", () => ({ deliverGuestClaimMail: mocks.mail }));
vi.mock("@/lib/kernel/auth/provision-citizen-profile", () => ({ upsertCitizenUserAndWallet: mocks.profile }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { admin: { createUser: mocks.createUser } } }),
}));
vi.mock("@/lib/kernel/auth/supabase-server", () => ({
  createSupabaseCookieClient: ({ setCookie }: { setCookie: (name: string, value: string) => void }) => ({
    auth: {
      async signInWithPassword(credentials: unknown) {
        const signedIn = await mocks.signIn(credentials);
        if (signedIn.data.session) setCookie("claim-test-session", "session");
        return signedIn;
      },
    },
  }),
}));
vi.mock("@/lib/kernel/auth/require-session", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/kernel/auth/require-session")>(),
  isSupabaseConfigured: () => true,
}));
vi.mock("@/lib/kernel/security/http-rate-limit", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/kernel/security/http-rate-limit")>(),
  applyHttpRateLimit: mocks.rateLimit,
}));

const email = "guest@example.test";
const token = "A".repeat(43);
const owner = "owner";
const merchantOid = "TZG123";
const amountMinor = 59_000;
const wrongOwner = "other";

function harness(initial: Partial<ReturnType<typeof seedOrder>> = {}) {
  let order = { ...seedOrder(), ...initial };
  let subscription: { expiresAt: Date; status: string; appliedMerchantOids: string } | null = null;
  const ledger = createMemoryLedgerStore([{ userId: owner, amountMinor: 0 }, { userId: wrongOwner, amountMinor: 0 }]);
  const uow = createSerializedUnitOfWork();
  const fail = { ledger: false, pro: false, seal: false };
  const paymentOrder = {
    async findUnique({ where }: { where: Record<string, unknown> }) {
      return matches(where) ? { ...order } : null;
    },
    async update({ where, data }: { where: Record<string, unknown>; data: Partial<typeof order> }) {
      if (!matches(where) || fail.seal) throw new Error("order seal failed");
      order = { ...order, ...data };
      return order;
    },
    async updateMany({ where, data }: { where: Record<string, unknown>; data: Partial<typeof order> }) {
      if (!matches(where)) return { count: 0 };
      order = { ...order, ...data };
      return { count: 1 };
    },
  };
  function matches(where: Record<string, unknown>) {
    return Object.entries(where).every(([key, value]) => {
      const current = order[key as keyof typeof order];
      return current instanceof Date && value instanceof Date
        ? current.getTime() === value.getTime() : current === value;
    });
  }
  const state = {
    capture: () => ({ order, subscription }),
    restore: (snap: { order: typeof order; subscription: typeof subscription }) => {
      order = snap.order;
      subscription = snap.subscription;
    },
  };
  const tx = {
    ledger: {
      ...ledger,
      insertEntry(...args: Parameters<typeof ledger.insertEntry>) {
        if (fail.ledger) throw new Error("ledger failed");
        return ledger.insertEntry(...args);
      },
    },
    paymentOrder,
    $queryRaw: vi.fn(async (_sql: TemplateStringsArray, oid: string) => oid === merchantOid ? [{ id: order.id }] : []),
    tezgahSubscription: {
      async findUnique() { return subscription; },
      async upsert({ create }: { create: NonNullable<typeof subscription> }) {
        if (fail.pro) throw new Error("entitlement failed after debit");
        subscription = create;
      },
    },
  };
  mocks.db.mockReturnValue({
    paymentOrder,
    $transaction: (work: (client: typeof tx) => Promise<unknown>) => uow.run([ledger, state], () => work(tx)),
  });
  return { order: () => order, subscription: () => subscription, ledger, fail };
}

function seedOrder() {
  return {
    id: "guest-order",
    claimToken: token as string | null,
    claimTokenExpiresAt: new Date(Date.now() + 60 * 60_000),
    amountMinor, merchantOid, guestEmail: email, provider: "paytr", currencyCode: "TRY",
    purpose: "tezgah-license:pro", status: "CLEARED" as const,
    userId: null as string | null,
    claimTokenUsedAt: null as Date | null,
    claimDeliveredAt: null as Date | null,
    claimMailSentAt: null as Date | null,
    claimMailLeaseUntil: null as Date | null,
    guestBillingJson: null,
  };
}

function request(attemptToken = token) {
  return new NextRequest("https://example.test/api/auth/claim-order", {
    method: "POST",
    body: JSON.stringify({ token: attemptToken, password: " stays unchanged " }),
  });
}

function credentialsError(code = "invalid_credentials") {
  return { error: { code }, data: { user: null, session: null } };
}

function confirmedUser(id = owner, address = email, emailConfirmedAt: string | null = new Date().toISOString()) {
  const user = { id, email: address, email_confirmed_at: emailConfirmedAt };
  return { error: null, data: { user, session: { user } } };
}

const bindInput = { userId: owner, verifiedEmail: email, merchantOid, claimToken: token };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SUPABASE_SECRET_KEY", "synthetic-only");
  mocks.rateLimit.mockResolvedValue({ allowed: true });
  mocks.profile.mockResolvedValue({ ok: true });
  mocks.signIn.mockResolvedValue(confirmedUser());
  mocks.mail.mockResolvedValue("sent");
});

afterEach(() => {
  clearGuestClaimHook();
  clearTezgahLicenseHook();
  vi.unstubAllEnvs();
});

describe("guest claim local delivery", () => {
  it.each(["ledger", "pro", "seal"] as const)("rolls back on %s failure; the same link completes once", async (stage) => {
    const world = harness();
    world.fail[stage] = true;
    expect(await bindGuestOrderToUser(bindInput)).toEqual({ ok: false, reason: "delivery_failed" });
    expect(world.order()).toMatchObject({ userId: null, claimTokenUsedAt: null, claimDeliveredAt: null });
    expect(world.ledger.listEntries()).toEqual([]);
    expect(world.subscription()).toBeNull();
    expect(await loadClaimOrder(token)).toMatchObject({ ok: true });

    world.fail[stage] = false;
    const results = await Promise.all([bindGuestOrderToUser(bindInput), bindGuestOrderToUser(bindInput)]);
    expect(results).toEqual([
      { ok: true, walletCredited: true, proActivated: true, amountMinor },
      { ok: true, walletCredited: true, proActivated: true, amountMinor },
    ]);
    expect(world.order()).toMatchObject({ userId: owner, claimDeliveredAt: expect.any(Date) });
    expect(world.ledger.listEntries().map((entry) => entry.direction)).toEqual(["CREDIT", "DEBIT"]);
    expect(world.subscription()?.appliedMerchantOids).toBe(JSON.stringify([merchantOid]));
    expect(world.ledger.snapshot(owner).amountMinor).toBe(0);
    expect(await loadClaimOrder(token)).toMatchObject({ ok: false, reason: "used" });
  });

  it("recovers a historically used token with a matching credit and debit but no entitlement", async () => {
    const legacyAt = new Date(Date.now() - 3_600_000);
    const world = harness({ userId: owner, claimTokenUsedAt: legacyAt });
    const money = { userId: owner, currencyCode: "TRY" as const, amountMinor: toPositiveAmountMinor(amountMinor) };
    await appendLedgerEntry(world.ledger, {
      ...money, direction: "CREDIT", ...ledgerCreditLineForOrder(world.order()),
    });
    await appendLedgerEntry(world.ledger, {
      ...money, direction: "DEBIT", label: "Tezgâh Pro", purpose: "tezgah-license",
      idempotencyKey: tezgahProDebitIdempotencyKey(merchantOid),
    });
    expect(await loadClaimOrder(token)).toMatchObject({ ok: true });
    expect(await bindGuestOrderToUser({ ...bindInput, userId: wrongOwner })).toMatchObject({ reason: "wrong_owner" });
    const now = new Date();
    await expect(bindGuestOrderToUser({ ...bindInput, now })).resolves.toMatchObject({ ok: true });
    expect(world.order().claimTokenUsedAt).toEqual(legacyAt);
    expect(world.ledger.listEntries()).toHaveLength(2);
    expect(world.subscription()?.expiresAt.getTime()).toBe(now.getTime() + TEZGAH_PRO_PERIOD_MS);
  });
});

describe("claim-order Auth and response", () => {
  it("creates only through Auth after valid token; a delivery failure retries with the same password and no second create", async () => {
    const world = harness();
    world.fail.pro = true;
    mocks.signIn.mockResolvedValueOnce(credentialsError());
    mocks.createUser.mockResolvedValue({ error: null, data: { user: { id: owner } } });

    const failed = await POST(request());
    expect(failed.status).toBe(503);
    expect(failed.headers.has("set-cookie")).toBe(false);
    expect(mocks.createUser).toHaveBeenCalledWith(expect.objectContaining({
      email, password: " stays unchanged ", email_confirm: true,
    }));
    expect(world.order().userId).toBeNull();

    world.fail.pro = false;
    const retried = await POST(request());
    expect(retried.status).toBe(200);
    expect(retried.headers.get("set-cookie")).toContain("claim-test-session");
    expect(await retried.json()).toMatchObject({
      ok: true, data: { deliveryVerified: true, proActivated: true, walletCredited: true },
    });
    expect(mocks.createUser).toHaveBeenCalledTimes(1);
    expect(world.order().claimDeliveredAt).toBeInstanceOf(Date);
  });

  it.each([
    ["unconfirmed credentials", credentialsError("email_not_confirmed")],
    ["unconfirmed session", confirmedUser(owner, email, null)],
    ["wrong email", confirmedUser(owner, "other@example.test")],
    ["unexpected Auth ID", confirmedUser(wrongOwner)],
  ])("rejects %s on a legacy bound order before any local write", async (_label, result) => {
    const world = harness({ userId: owner });
    mocks.signIn.mockResolvedValue(result);
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(mocks.createUser).not.toHaveBeenCalled();
    expect(mocks.profile).not.toHaveBeenCalled();
    expect(world.ledger.listEntries()).toEqual([]);
  });

  it("rejects invalid proof and does not reset an existing account", async () => {
    const world = harness();
    expect((await POST(request("too-short"))).status).toBe(400);
    expect((await POST(request("B".repeat(43)))).status).toBe(404);
    expect(mocks.signIn).not.toHaveBeenCalled();
    expect(mocks.createUser).not.toHaveBeenCalled();
    mocks.signIn.mockResolvedValue(credentialsError());
    mocks.createUser.mockResolvedValue({ error: { code: "email_exists" } });
    expect((await POST(request())).status).toBe(409);
    expect(mocks.profile).not.toHaveBeenCalled();
    expect(world.order().claimDeliveredAt).toBeNull();
  });
});

describe("PayTR guest mail recovery", () => {
  it("dispatches the real duplicate settling path; retries the same token after mail error and skips once sent", async () => {
    const world = harness({ claimToken: null });
    mocks.mail.mockRejectedValueOnce(new Error("synthetic SMTP failure"));
    registerPaytrTezgahGuestClaimHook();
    registerPaytrTezgahLicenseHook();
    const orders = createMemoryPaymentOrderStore({
      id: world.order().id, userId: null, guestCheckout: true, merchantOid, amountMinor,
      status: "PENDING", currencyCode: "TRY", purpose: world.order().purpose, createdAt: new Date(),
    });
    const anomalies = { findByFingerprint: vi.fn(), insert: vi.fn() };
    const ports = { orders, ledger: world.ledger, anomalies };
    const input = { merchantOid, amountMinor, requestId: "test-request", sourceIp: "192.0.2.1" };
    await expect(settlePaytrWebhookSuccess(ports, input)).resolves.toMatchObject({ ack: true, awaitingClaim: true });
    const offeredToken = world.order().claimToken;
    expect(offeredToken).toMatch(/^[A-Za-z0-9_-]{43}$/u);
    expect(world.order().claimMailSentAt).toBeNull();
    expect(world.order().claimMailLeaseUntil).toBeNull();

    await expect(settlePaytrWebhookSuccess(ports, input)).resolves.toMatchObject({ ack: true, applied: false });
    await settlePaytrWebhookSuccess(ports, input);
    expect(mocks.mail).toHaveBeenCalledTimes(2);
    expect(mocks.mail.mock.calls.map(([payload]) => payload.claimToken)).toEqual([offeredToken, offeredToken]);
    expect(world.order().claimMailSentAt).toBeInstanceOf(Date);
    expect(world.ledger.listEntries()).toEqual([]);
    expect(JSON.stringify(mocks.logEvent.mock.calls)).not.toContain(offeredToken);
  });

  it("recovers an expired lease and permits authorized renewal of a legacy owner's expired link", async () => {
    const now = new Date();
    const world = harness({
      userId: owner, claimTokenUsedAt: new Date(now.getTime() - 10_000),
      claimTokenExpiresAt: new Date(now.getTime() - 1000), claimMailSentAt: now,
      claimMailLeaseUntil: new Date(now.getTime() + 1000),
    });
    const opts = { now, authorizedResend: true };
    expect(await retryGuestClaimMail(merchantOid, opts)).toBe("busy");
    expect(await retryGuestClaimMail(merchantOid)).toBe("ineligible");
    const afterLease = new Date(now.getTime() + 2000);
    const outcomes = await Promise.all([
      retryGuestClaimMail(merchantOid, { ...opts, now: afterLease }),
      retryGuestClaimMail(merchantOid, { ...opts, now: afterLease }),
    ]);
    expect(outcomes.sort()).toEqual(["busy", "sent"]);
    expect(mocks.mail).toHaveBeenCalledTimes(1);
    expect(world.order().claimToken).not.toBe(token);
    expect(world.order().userId).toBe(owner);
    expect(world.order().claimDeliveredAt).toBeNull();
  });
});
