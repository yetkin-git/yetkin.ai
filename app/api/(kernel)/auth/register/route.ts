import type { NextRequest } from "next/server";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { upsertCitizenUserAndWallet } from "@/lib/kernel/auth/provision-citizen-profile";
import {
  executeCitizenRegister,
  registerCitizen,
} from "@/lib/kernel/auth/register-citizen";
import {
  createVerificationCookieClient,
  limitVerificationEmail,
  limitVerificationIp,
} from "@/lib/kernel/auth/verification-request";
import { isSupabaseConfigured } from "@/lib/kernel/auth/require-session";
import {
  AUTH_REGISTER_API_PATH,
  resolveAuthOrigin,
} from "@/lib/kernel/auth/redirects";
import { jsonFail, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { DISPLAY_NAME_MAX_LENGTH } from "@/lib/kernel/identity/types";
import { logEvent } from "@/lib/kernel/observability/log";
import { recordAnonymousConversionEvent } from "@/lib/kernel/sem/conversion-counter";
import { z } from "zod";

export const auth = "public" as const;

const bodySchema = z.object({
  email: z.string().min(1).max(320),
  password: z.string().min(1).max(256),
  /** Üç alanlı kayıt: ad soyad istemez. Dolu gelirse doğrulanır. */
  fullName: z.string().max(DISPLAY_NAME_MAX_LENGTH).optional(),
  ageConfirmed: z.boolean(),
  termsConfirmed: z.boolean(),
  /** Allowlist `next` — doğrulama mailinde niyet korunur. */
  next: z.string().max(512).optional(),
});

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  try {
    const ipLimit = await limitVerificationIp(request);
    if (ipLimit) return ipLimit;

    if (!isSupabaseConfigured()) {
      logEvent({
        level: "warn",
        event: "auth.register",
        requestId,
        route: AUTH_REGISTER_API_PATH,
        reason: "unconfigured",
        status: 503,
      });
      return jsonFail(AUTH_SEN.register.unavailable, 503, requestId, request);
    }

    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail(AUTH_SEN.register.fail, 400, requestId, request);
    }

    const origin = resolveAuthOrigin(request.nextUrl);
    const prepared = registerCitizen(parsed.data, origin);
    if (!prepared.ok) {
      return jsonFail(prepared.error, prepared.status, requestId, request);
    }

    const emailLimit = await limitVerificationEmail(request, prepared.email);
    if (emailLimit) return emailLimit;
    const { client: supabase, applyCookies } = createVerificationCookieClient(request);

    const result = await executeCitizenRegister({
      prepared,
      auth: {
        async signUp({ email, password, metadata, emailRedirectTo }) {
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: { data: metadata, emailRedirectTo },
          });
          return {
            user: data.user
              ? { id: data.user.id, identities: data.user.identities }
              : null,
            session: data.session,
            error,
          };
        },
      },
      upsertProfile: upsertCitizenUserAndWallet,
    });

    if (!result.ok) {
      logEvent({
        level: "error",
        event: "auth.register",
        requestId,
        route: AUTH_REGISTER_API_PATH,
        reason: result.reason,
        errorName: result.errorName ?? result.reason,
        status: result.status,
      });
      return jsonFail(result.error, result.status, requestId, request);
    }

    logEvent({
      level: result.outcome === "delivery" ? "warn" : "info",
      event: "auth.register",
      requestId,
      route: AUTH_REGISTER_API_PATH,
      reason: result.outcome,
      action: result.session ? "session" : "verification",
      status: 200,
    });
    if (result.outcome === "accepted") {
      await recordAnonymousConversionEvent({ eventName: "sign_up", surface: "auth" });
      logEvent({
        level: "info",
        event: "sem.conversion",
        action: "register",
        requestId,
        route: AUTH_REGISTER_API_PATH,
        status: 200,
      });
    }

    const response = jsonOk(
      {
        session: result.session,
        pendingVerification: result.pendingVerification,
      },
      200,
      requestId,
      request,
    );
    applyCookies(response, result.session);
    return response;
  } catch {
    logEvent({
      level: "error", event: "auth.register", requestId, route: AUTH_REGISTER_API_PATH,
      reason: "unexpected", status: 503,
    });
    return jsonFail(AUTH_SEN.register.fail, 503, requestId, request);
  }
}
