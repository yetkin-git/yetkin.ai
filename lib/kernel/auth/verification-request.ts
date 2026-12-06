import "server-only";

import { createHash } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { applyAuthResponseHeaders, type AuthCookieWriteOptions } from "@/lib/kernel/auth/cookie-options";
import { createSupabaseCookieClient } from "@/lib/kernel/auth/supabase-server";
import {
  applyHttpRateLimit,
  consumeHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";

const WINDOW_MS = 10 * 60_000;
const VERIFICATION_IP_LIMIT = { keyPrefix: "auth-verification-ip", limit: 8, windowMs: WINDOW_MS };
const VERIFICATION_EMAIL_LIMIT = { keyPrefix: "auth-verification-email", limit: 3, windowMs: WINDOW_MS };
const VERIFIER_COOKIE = /-code-verifier(?:\.\d+)?$/;

export async function limitVerificationIp(request: NextRequest): Promise<NextResponse | null> {
  const auth = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.authIp);
  if (!auth.allowed) return rateLimitedJsonResponse(auth, request);
  const verification = await applyHttpRateLimit(request, VERIFICATION_IP_LIMIT);
  return verification.allowed ? null : rateLimitedJsonResponse(verification, request);
}

/** Both signup and resend count toward the same recipient limit, regardless of IP. */
export async function limitVerificationEmail(request: NextRequest, email: string): Promise<NextResponse | null> {
  const key = createHash("sha256").update(email).digest("hex");
  const result = await consumeHttpRateLimit(key, VERIFICATION_EMAIL_LIMIT);
  return result.allowed ? null : rateLimitedJsonResponse(result, request);
}

export function createVerificationCookieClient(request: NextRequest) {
  const stagedCookies = new Map<string, { value: string; options: AuthCookieWriteOptions }>();
  const stagedHeaders = new Headers();
  const client = createSupabaseCookieClient({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "",
    anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "",
    requestUrl: request.nextUrl,
    getAll: () => request.cookies.getAll(),
    setCookie(name, value, options) {
      stagedCookies.set(name, { value, options });
    },
    setHeaders: stagedHeaders,
  });
  return {
    client,
    applyCookies(response: NextResponse, session: boolean) {
      // The email callback can exchange a code only with its PKCE verifier.
      // Never publish staged auth/session cookies for a pending or resend response.
      for (const [name, { value, options }] of stagedCookies) {
        if (session || VERIFIER_COOKIE.test(name)) {
          response.cookies.set(name, value, options);
        }
      }
      stagedHeaders.forEach((value, key) => response.headers.set(key, value));
      applyAuthResponseHeaders(response.headers);
    },
  };
}
