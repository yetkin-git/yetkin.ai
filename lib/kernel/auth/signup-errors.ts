import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { classifyAuthConnectionError, type AuthErrorLike } from "@/lib/kernel/auth/safe-auth-errors";

type SignupIssue = "duplicate" | "delivery" | "email_throttle" | "weak_password" |
  "invalid_email" | "unavailable" | "rate_limit" | "timeout" | "database" | "unknown";

/** Unrecognized provider text is never used as copy or as a log label. */
export function classifySignupAuthError(error: AuthErrorLike): SignupIssue {
  switch (error.code) {
    case "user_already_exists":
    case "email_exists":
      return "duplicate";
    case "error_sending_email":
    case "email_address_not_authorized":
    case "hook_timeout":
    case "hook_timeout_after_retry":
    case "hook_payload_invalid_content_type":
    case "hook_payload_over_size_limit":
    case "hook_cannot_connect":
      return "delivery";
    case "over_email_send_rate_limit":
      return "email_throttle";
    case "weak_password":
      return "weak_password";
    case "email_address_invalid":
      return "invalid_email";
    case "signup_disabled":
    case "email_provider_disabled":
      return "unavailable";
  }
  // GoTrue versions use unexpected_failure for confirmation delivery errors.
  switch (error.message?.trim().toLowerCase()) {
    case "user already registered":
      return "duplicate";
    case "error sending confirmation email":
    case "error sending email":
    case "error_sending_email":
      return "delivery";
    case "database error saving new user":
    case "database error creating user":
      return "database";
  }
  if (error.name === "AuthWeakPasswordError") {
    return "weak_password";
  }
  return classifyAuthConnectionError(error);
}

export function resolveSignupAuthError(issue: Exclude<SignupIssue, "duplicate" | "delivery" | "email_throttle">) {
  switch (issue) {
    case "weak_password": return { status: 400, error: AUTH_SEN.register.weakPassword } as const;
    case "invalid_email": return { status: 400, error: AUTH_SEN.register.invalidEmail } as const;
    case "rate_limit": return { status: 429, error: AUTH_SEN.retryLater } as const;
    case "timeout": return { status: 503, error: AUTH_SEN.login.timeout } as const;
    case "unavailable": return { status: 503, error: AUTH_SEN.register.unavailable } as const;
    default: return { status: 503, error: AUTH_SEN.register.fail } as const;
  }
}
