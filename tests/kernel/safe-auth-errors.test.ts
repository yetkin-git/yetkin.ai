import { describe, expect, it } from "vitest";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import {
  readAuthResponseData,
  readAuthSupportReference,
  readRegisterFailMessage,
  resolveLoginAuthError,
} from "@/lib/kernel/auth/safe-auth-errors";
import { classifySignupAuthError, resolveSignupAuthError } from "@/lib/kernel/auth/signup-errors";

describe("safe auth UX", () => {
  it("uses error codes to select login instructions without displaying SDK text", () => {
    expect(resolveLoginAuthError({ code: "invalid_credentials", message: "arbitrary SDK text" })).toEqual({
      message: AUTH_SEN.login.invalid, needsConfirm: false, reason: "invalid",
    });
    expect(resolveLoginAuthError({ code: "email_not_confirmed" })).toMatchObject({
      message: AUTH_SEN.login.unconfirmed, needsConfirm: true,
    });
    expect(resolveLoginAuthError({ message: "Email not confirmed" }).needsConfirm).toBe(true);
    expect(resolveLoginAuthError({ name: "AuthRetryableFetchError" }).message).toBe(AUTH_SEN.login.timeout);
    expect(resolveLoginAuthError({ name: "TimeoutError" }).message).toBe(AUTH_SEN.login.timeout);
    expect(resolveLoginAuthError({ status: 429 }).message).toBe(AUTH_SEN.retryLater);
    expect(resolveLoginAuthError({ name: "SupabaseBrowserEnvError" }).message).toBe(AUTH_SEN.login.envMissing);
  });

  it("ignores unknown provider codes and refuses raw technical text at the UI boundary", () => {
    const raw = "SDK: missing CSP directive; invalid env key; contact administrator";
    expect(resolveLoginAuthError({ message: raw, code: "unknown_code" })).toEqual({
      message: AUTH_SEN.login.fail, needsConfirm: false, reason: "unknown",
    });
    expect(resolveLoginAuthError({ message: "Email not confirmed", code: "unknown_code" }).needsConfirm).toBe(false);
    expect(readRegisterFailMessage(503, { ok: false, error: raw })).toBe(AUTH_SEN.register.fail);
    expect(readRegisterFailMessage(400, { ok: false, error: AUTH_SEN.register.ageRequired }))
      .toBe(AUTH_SEN.register.ageRequired);
    expect(readRegisterFailMessage(429, { error: raw })).toBe(AUTH_SEN.retryLater);
    expect(JSON.stringify(AUTH_SEN)).not.toMatch(/\b(?:SDK|env|CSP|Supabase|SMTP)\b/i);
  });

  it("classifies delivery for legacy GoTrue and localizes known registration failures", () => {
    expect(classifySignupAuthError({ code: "unexpected_failure", message: "Error sending confirmation email" }))
      .toBe("delivery");
    expect(classifySignupAuthError({ message: "User already registered" })).toBe("duplicate");
    expect(classifySignupAuthError({ code: "weak_password", message: "Leaked password" })).toBe("weak_password");
    expect(resolveSignupAuthError("weak_password")).toEqual({ status: 400, error: AUTH_SEN.register.weakPassword });
    expect(classifySignupAuthError({ message: "unknown secret SDK string" })).toBe("unknown");
    expect(resolveSignupAuthError("unknown")).toEqual({ status: 503, error: AUTH_SEN.register.fail });
  });

  it("only accepts a UUID support reference and parses explicit success envelopes", () => {
    const id = "7410c3e2-25ff-4fb9-8be3-9eb3d72ef807";
    expect(readAuthSupportReference({ requestId: id })).toBe(id);
    expect(readAuthSupportReference({ requestId: "private SDK text" })).toBeNull();
    expect(readAuthResponseData({ ok: true, data: { requested: true } })).toEqual({ requested: true });
    expect(readAuthResponseData({ ok: false, data: { requested: true } })).toBeNull();
    expect(readAuthResponseData({ ok: true, data: null })).toBeNull();
  });
});
