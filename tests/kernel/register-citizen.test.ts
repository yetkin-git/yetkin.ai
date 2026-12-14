import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as register } from "@/app/api/(kernel)/auth/register/route";
import { POST as resend } from "@/app/api/(kernel)/auth/resend-confirmation/route";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import type { SupabaseCookieAdapter } from "@/lib/kernel/auth/supabase-server";
import { resetHttpRateLimitBucketsForTests } from "@/lib/kernel/security/http-rate-limit";
import { startKurumsalJobExam } from "@/lib/sales/kurumsal-screening-load";

const stub = vi.hoisted(() => ({
  configured: vi.fn(),
  createClient: vi.fn<(adapter: SupabaseCookieAdapter) => unknown>(),
  signUp: vi.fn(),
  resend: vi.fn(),
  signIn: vi.fn(),
  upsert: vi.fn(),
  logEvent: vi.fn(),
}));

vi.mock("@/lib/kernel/auth/require-session", async (importOriginal) => ({
  ...await importOriginal<object>(),
  isSupabaseConfigured: stub.configured,
}));
vi.mock("@/lib/kernel/auth/supabase-server", () => ({
  createSupabaseCookieClient: stub.createClient,
}));
vi.mock("@/lib/kernel/auth/provision-citizen-profile", () => ({
  upsertCitizenUserAndWallet: stub.upsert,
}));
vi.mock("@/lib/kernel/observability/log", () => ({ logEvent: stub.logEvent }));
vi.mock("@/lib/kernel/security/rate-limit-runtime", async () => {
  const { createInMemoryRateLimitPort } = await import("@/lib/kernel/security/rate-limit-port");
  return { resolveRateLimitPort: createInMemoryRateLimitPort };
});

const ID = "11111111-1111-4111-8111-111111111111";
const EMAIL = "vision@example.test";
const PASSWORD = "example-test-password";
const signupBody = { email: EMAIL, password: PASSWORD, ageConfirmed: true, termsConfirmed: true };
const signupUser = { id: ID, identities: [{ provider: "email" }] };
const pendingBody = { session: false, pendingVerification: true };
const redirectTo = expect.stringContaining("/auth/callback?next=%2Fdashboard");
const deliveryError = { code: "unexpected_failure", message: "Error sending confirmation email", status: 500 };

function request(path: string, data: unknown) {
  return new NextRequest(`https://yetkin.test/api/auth/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}

function signupResult(user: unknown, session: unknown, error: unknown) {
  return { data: { user, session }, error };
}

beforeEach(() => {
  vi.resetAllMocks();
  resetHttpRateLimitBucketsForTests();
  stub.configured.mockReturnValue(true);
  stub.upsert.mockResolvedValue({ ok: true });
  stub.createClient.mockImplementation(({ setCookie }) => {
    const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
    // Both Supabase methods stage a PKCE verifier. Simulate an unexpected
    // session cookie too, to prove pending/resend responses exclude it.
    setCookie("sb-local-auth-token-code-verifier", "verifier", cookieOptions);
    setCookie("sb-local-auth-token", "session", cookieOptions);
    return { auth: { signUp: stub.signUp, resend: stub.resend, signInWithPassword: stub.signIn } };
  });
});

describe("public signup and confirmation", () => {
  it("passes normalized email and real consent metadata to GoTrue; pending keeps only the verifier", async () => {
    stub.signUp.mockResolvedValue(signupResult(signupUser, null, null));
    const response = await register(request("register", { ...signupBody, email: ` ${EMAIL.toUpperCase()} ` }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, data: pendingBody });
    expect(response.cookies.get("sb-local-auth-token-code-verifier")?.value).toBe("verifier");
    expect(response.cookies.has("sb-local-auth-token")).toBe(false);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(stub.signUp).toHaveBeenCalledWith({
      email: EMAIL,
      password: PASSWORD,
      options: {
        emailRedirectTo: redirectTo,
        data: expect.objectContaining({ display_name: "Vision", is_adult: true, kvkk_confirmed: true }),
      },
    });
    expect(stub.signIn).not.toHaveBeenCalled();
    expect(stub.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ["explicit duplicate", signupResult(null, null, { code: "user_already_exists", status: 422 })],
    ["obfuscated duplicate", signupResult({ ...signupUser, identities: [] }, null, null)],
    ["email delivery failure", signupResult(signupUser, { access_token: "must-not-ship" }, deliveryError)],
    ["email throttle", signupResult(null, null, { code: "over_email_send_rate_limit", status: 429 })],
    ["email hook failure", signupResult(null, null, { code: "hook_cannot_connect", status: 500 })],
  ])("returns the same public pending body for %s", async (_label, result) => {
    stub.signUp.mockResolvedValue(result);
    const response = await register(request("register", signupBody));
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual(pendingBody);
    expect(response.cookies.has("sb-local-auth-token")).toBe(false);
    expect(stub.signIn).not.toHaveBeenCalled();
    expect(stub.upsert).not.toHaveBeenCalled();
    expect(stub.logEvent).not.toHaveBeenCalledWith(expect.objectContaining({ event: "sem.conversion" }));
  });

  it("can resubmit signup after a delivery rollback; resend alone does not recreate the account", async () => {
    // GoTrue sends before commit; a failed first delivery leaves no account.
    // Its resend API returns success even for an unknown address.
    stub.signUp.mockResolvedValueOnce(signupResult(null, null, deliveryError))
      .mockResolvedValueOnce(signupResult(signupUser, null, null));
    stub.resend.mockResolvedValue({ error: null });
    expect((await (await register(request("register", signupBody))).json()).data).toEqual(pendingBody);
    const resendResponse = await resend(request("resend-confirmation", { email: EMAIL }));
    expect((await resendResponse.json()).data).toEqual({ requested: true });
    expect(stub.signUp).toHaveBeenCalledTimes(1);
    expect(stub.resend).toHaveBeenCalledWith({
      type: "signup", email: EMAIL, options: { emailRedirectTo: redirectTo },
    });
    expect((await (await register(request("register", signupBody))).json()).data).toEqual(pendingBody);
    expect(stub.signUp).toHaveBeenCalledTimes(2);
    expect(stub.signIn).not.toHaveBeenCalled();
    expect(stub.upsert).not.toHaveBeenCalled();
  });

  it("carries a safe signup next into emailRedirectTo for register and resend", async () => {
    const intentRedirect = expect.stringContaining("/auth/callback?next=%2Ffiyatlandirma");
    stub.signUp.mockResolvedValue(signupResult(signupUser, null, null));
    stub.resend.mockResolvedValue({ error: null });
    const response = await register(
      request("register", { ...signupBody, next: "/fiyatlandirma" }),
    );
    expect(response.status).toBe(200);
    expect(stub.signUp).toHaveBeenCalledWith({
      email: EMAIL,
      password: PASSWORD,
      options: {
        emailRedirectTo: intentRedirect,
        data: expect.objectContaining({ is_adult: true }),
      },
    });
    await resend(request("resend-confirmation", { email: EMAIL, next: "/fiyatlandirma" }));
    expect(stub.resend).toHaveBeenCalledWith({
      type: "signup",
      email: EMAIL,
      options: { emailRedirectTo: intentRedirect },
    });
    stub.signUp.mockClear();
    await register(request("register", { ...signupBody, next: "https://evil.example" }));
    expect(stub.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ emailRedirectTo: redirectTo }),
      }),
    );
  });

  it("preserves a session returned by an otherwise successful GoTrue signup", async () => {
    stub.signUp.mockResolvedValue(signupResult(signupUser, { access_token: "provider-token" }, null));
    const response = await register(request("register", signupBody));
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ session: true, pendingVerification: false });
    expect(response.cookies.has("sb-local-auth-token")).toBe(true);
    expect(stub.upsert).toHaveBeenCalledWith({ userId: ID, email: EMAIL, displayName: "Vision" });
    expect(stub.signIn).not.toHaveBeenCalled();
  });

  it("rejects malformed or unconsented requests before provider calls", async () => {
    const response = await register(request("register", { ...signupBody, termsConfirmed: false }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe(AUTH_SEN.register.termsRequired);
    expect((await resend(request("resend-confirmation", { email: "broken-address" }))).status).toBe(400);
    expect(stub.createClient).not.toHaveBeenCalled();
  });

  it("never forwards unknown provider messages or codes", async () => {
    const raw = "Database handler failed at SDK_HOST using CSP and private details";
    stub.signUp.mockResolvedValue(signupResult(null, null, { message: raw, code: raw, status: 500 }));
    const response = await register(request("register", signupBody));
    const body = await response.json();
    expect(response.status).toBe(503);
    expect(body.error).toBe(AUTH_SEN.register.fail);
    expect(body.requestId).toBe(response.headers.get("x-request-id"));
    expect(JSON.stringify(stub.logEvent.mock.calls)).not.toContain(raw);
  });

  it.each([null, deliveryError, { code: "user_not_found", status: 404 }])(
    "resend does not disclose delivery or an existing account: %j",
    async (error) => {
      stub.resend.mockResolvedValue({ error });
      const response = await resend(request("resend-confirmation", { email: EMAIL }));
      expect(response.status).toBe(200);
      expect((await response.json()).data).toEqual({ requested: true });
      expect(response.cookies.has("sb-local-auth-token-code-verifier")).toBe(true);
      expect(response.cookies.has("sb-local-auth-token")).toBe(false);
      expect(stub.signUp).not.toHaveBeenCalled();
    },
  );

  it("shares the recipient budget across register and resend, including case variants", async () => {
    stub.signUp.mockResolvedValue(signupResult(signupUser, null, null));
    stub.resend.mockResolvedValue({ error: null });
    expect((await register(request("register", signupBody))).status).toBe(200);
    for (let attempt = 0; attempt < 2; attempt++) {
      expect((await resend(request("resend-confirmation", { email: ` ${EMAIL.toUpperCase()} ` }))).status).toBe(200);
    }
    const held = await register(request("register", signupBody));
    expect(held.status).toBe(429);
    expect(Number(held.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(stub.signUp).toHaveBeenCalledTimes(1);
  });

  it("limits a burst of different addresses per IP", async () => {
    stub.resend.mockResolvedValue({ error: null });
    for (let attempt = 0; attempt < 8; attempt++) {
      expect((await resend(request("resend-confirmation", { email: `${attempt}@example.test` }))).status).toBe(200);
    }
    expect((await register(request("register", signupBody))).status).toBe(429);
    expect(stub.signUp).not.toHaveBeenCalled();
  });

  it("blocks a corporate application without a confirmed email", async () => {
    await expect(startKurumsalJobExam({
      slug: "not-an-open-job",
      userId: ID,
      sessionEmail: EMAIL,
      emailConfirmedAt: null,
      body: {},
    })).rejects.toThrow("Başvurmadan önce e-posta adresini doğrula.");
  });
});
