import type { NextRequest } from "next/server";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { normalizeVerificationEmail } from "@/lib/kernel/auth/register-citizen";
import { isSupabaseConfigured } from "@/lib/kernel/auth/require-session";
import {
  AUTH_RESEND_CONFIRMATION_API_PATH as ROUTE,
  buildSignupEmailRedirectTo,
  resolveAuthOrigin,
} from "@/lib/kernel/auth/redirects";
import { classifySignupAuthError } from "@/lib/kernel/auth/signup-errors";
import {
  createVerificationCookieClient,
  limitVerificationEmail,
  limitVerificationIp,
} from "@/lib/kernel/auth/verification-request";
import { jsonFail, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { logEvent } from "@/lib/kernel/observability/log";
import { z } from "zod";

export const auth = "public" as const;

const bodySchema = z.object({
  email: z.string().min(3).max(320),
  /** Allowlist `next` — yeniden gönderimde de niyet korunur. */
  next: z.string().max(512).optional(),
});

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  try {
    const ipLimit = await limitVerificationIp(request);
    if (ipLimit) return ipLimit;
    if (!isSupabaseConfigured()) {
      return jsonFail(AUTH_SEN.register.mailFailed, 503, requestId, request);
    }
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    const email = parsed.success ? normalizeVerificationEmail(parsed.data.email) : null;
    if (!email) {
      return jsonFail(AUTH_SEN.register.invalidEmail, 400, requestId, request);
    }
    const next = parsed.success ? parsed.data.next : undefined;
    const emailLimit = await limitVerificationEmail(request, email);
    if (emailLimit) return emailLimit;
    const { client, applyCookies } = createVerificationCookieClient(request);
    try {
      const { error } = await client.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: buildSignupEmailRedirectTo(resolveAuthOrigin(request.nextUrl), next),
        },
      });
      if (error) {
        logEvent({
          level: "warn", event: "auth.confirmation.resend", requestId, route: ROUTE,
          reason: classifySignupAuthError(error), status: error.status ?? 503,
        });
      }
    } catch {
      logEvent({
        level: "error", event: "auth.confirmation.resend", requestId, route: ROUTE,
        reason: "unexpected", status: 503,
      });
    }
    // Supabase intentionally accepts unknown and confirmed addresses without sending.
    // A mail-provider failure may also be specific to an existing account; never expose it here.
    const response = jsonOk({ requested: true }, 200, requestId, request);
    applyCookies(response, false);
    return response;
  } catch {
    logEvent({
      level: "error", event: "auth.confirmation.resend", requestId, route: ROUTE,
      reason: "unexpected", status: 503,
    });
    return jsonFail(AUTH_SEN.register.mailFailed, 503, requestId, request);
  }
}
