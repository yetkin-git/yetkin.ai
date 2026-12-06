import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { isRequestId } from "@/lib/kernel/http/request-id";

export type AuthErrorLike = {
  code?: string;
  message?: string;
  name?: string;
  status?: number;
};

/** Classify by SDK code/name first; legacy text may select copy, but is never displayed. */
export function classifyAuthConnectionError(error: AuthErrorLike): "rate_limit" | "timeout" | "unknown" {
  if (error.status === 429 || error.code === "over_request_rate_limit" || error.code === "over_email_send_rate_limit") {
    return "rate_limit";
  }
  if (
    (error.name === "AuthRetryableFetchError" && (!error.status || error.status === 504)) ||
    error.name === "TimeoutError" ||
    error.name === "AbortError" ||
    error.code === "request_timeout" ||
    /^(failed to fetch|fetch failed|load failed|networkerror when attempting to fetch resource\.?)$/i.test(error.message?.trim() ?? "")
  ) {
    return "timeout";
  }
  return "unknown";
}

export function resolveLoginAuthError(error: AuthErrorLike) {
  const copy = AUTH_SEN.login;
  const legacy = !error.code ? error.message?.trim().toLowerCase() : undefined;
  if (error.code === "email_not_confirmed" || legacy === "email not confirmed") {
    return { message: copy.unconfirmed, needsConfirm: true, reason: "unconfirmed" } as const;
  }
  if (error.code === "invalid_credentials" || legacy === "invalid login credentials") {
    return { message: copy.invalid, needsConfirm: false, reason: "invalid" } as const;
  }
  if (error.name === "SupabaseBrowserEnvError") {
    return { message: copy.envMissing, needsConfirm: false, reason: "unavailable" } as const;
  }
  const reason = classifyAuthConnectionError(error);
  const message = reason === "rate_limit" ? AUTH_SEN.retryLater : reason === "timeout" ? copy.timeout : copy.fail;
  return { message, needsConfirm: false, reason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

export function readAuthResponseData(body: unknown): Record<string, unknown> | null {
  return isRecord(body) && body.ok === true && isRecord(body.data) ? body.data : null;
}

export function readAuthSupportReference(body: unknown): string | null {
  const id = isRecord(body) ? body.requestId : null;
  return typeof id === "string" && isRequestId(id) ? id.trim() : null;
}

/** Trust neither SDK text nor unexpected API envelopes at the form boundary. */
export function readRegisterFailMessage(status: number, body: unknown): string {
  if (status === 429) return AUTH_SEN.retryLater;
  const copy = AUTH_SEN.register;
  const message = isRecord(body) ? body.error : null;
  switch (message) {
    case copy.weakPassword:
    case copy.invalidEmail:
    case copy.fullNameInvalid:
    case copy.ageRequired:
    case copy.termsRequired:
    case copy.unavailable:
    case AUTH_SEN.login.timeout:
      return message;
    default:
      return copy.fail;
  }
}
