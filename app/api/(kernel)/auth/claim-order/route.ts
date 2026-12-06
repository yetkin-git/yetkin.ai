import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import type { AuthCookieWriteOptions } from "@/lib/kernel/auth/cookie-options";
import { upsertCitizenUserAndWallet } from "@/lib/kernel/auth/provision-citizen-profile";
import { CITIZEN_PASSWORD_MIN_LENGTH } from "@/lib/kernel/auth/password";
import { isSupabaseConfigured } from "@/lib/kernel/auth/require-session";
import { createSupabaseCookieClient } from "@/lib/kernel/auth/supabase-server";
import { buildSignupAuthMetadata, deriveSignupDisplayName } from "@/lib/kernel/auth/signup-metadata";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { logEvent } from "@/lib/kernel/observability/log";
import { bindGuestOrderToUser } from "@/lib/tezgah/guest-claim-bind";
import { isClaimTokenShaped, loadClaimOrder } from "@/lib/tezgah/guest-claim";

export const auth = "public" as const;

type PendingAuthCookie = {
  name: string;
  value: string;
  options: AuthCookieWriteOptions;
};

function rememberAuthCookie(jar: PendingAuthCookie[], cookie: PendingAuthCookie) {
  const index = jar.findIndex((item) => item.name === cookie.name);
  if (index >= 0) {
    jar[index] = cookie;
    return;
  }
  jar.push(cookie);
}

function readField(body: unknown, key: string): string {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "";
  }
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  try {
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.claimOrderIp);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    if (!isSupabaseConfigured()) {
      return jsonFail("Kimlik bağlantısı kapalı.", 503, requestId, request);
    }
    const body: unknown = await request.json().catch(() => null);
    const token = readField(body, "token").trim();
    const password = readField(body, "password");
    if (!isClaimTokenShaped(token)) {
      return jsonFail("Bu bağlantı geçerli değil.", 400, requestId, request);
    }
    if (password.length < CITIZEN_PASSWORD_MIN_LENGTH || password.length > 256) {
      return jsonFail(
        `Şifre en az ${CITIZEN_PASSWORD_MIN_LENGTH} karakter olmalı.`,
        400,
        requestId,
        request,
      );
    }
    const claim = await loadClaimOrder(token, new Date(), true);
    if (!claim.ok) {
      return jsonFail(claim.message, claim.reason === "unknown" ? 404 : 409, requestId, request);
    }
    const order = claim.order;
    const email = order.guestEmail.trim().toLowerCase();
    const metadata = buildSignupAuthMetadata(deriveSignupDisplayName(email), true, true);
    if (!metadata) {
      return jsonFail("Hesap açılamadı. Destek ile iletişime geç.", 503, requestId, request);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
    const pendingCookies: PendingAuthCookie[] = [];
    const pendingHeaders = new Headers();
    const supabase = createSupabaseCookieClient({
      url,
      anon,
      requestUrl: request.nextUrl,
      getAll() {
        return request.cookies.getAll();
      },
      setCookie(name, value, options) {
        rememberAuthCookie(pendingCookies, { name, value, options });
      },
      setHeaders: pendingHeaders,
    });

    // A prior attempt may have created Auth but not committed delivery. Prove control
    // of that account with its password; a claim link never resets an existing account.
    let signedIn = await supabase.auth.signInWithPassword({ email, password });
    let createdUserId: string | undefined;
    if (signedIn.error?.code === "invalid_credentials" && !order.userId && !order.claimTokenUsedAt) {
      const serviceKey = process.env.SUPABASE_SECRET_KEY?.trim() ||
        process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      if (!serviceKey) {
        return jsonFail("Hesap şu an açılamadı. Bir süre sonra tekrar dene.", 503, requestId, request);
      }
      const admin = createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
      });
      // The unexpired, unredeemed claim token was sent only to this paid order's email.
      // It is email proof for a NEW account, not a bypass for a failed signup mail.
      const created = await admin.auth.admin.createUser({
        email,
        password,
        user_metadata: metadata,
        email_confirm: true,
      });
      if (!created.error) {
        createdUserId = created.data.user?.id;
      } else if (created.error.code !== "email_exists" && created.error.code !== "user_already_exists") {
        logEvent({
          level: "error",
          event: "tezgah.guest.claim_signup_failed",
          requestId,
          merchantOid: order.merchantOid,
          orderId: order.id,
          errorName: created.error.name,
          applied: false,
        });
        return jsonFail("Hesap açılamadı. Bir süre sonra tekrar dene.", 503, requestId, request);
      }
      signedIn = await supabase.auth.signInWithPassword({ email, password });
    }
    if (signedIn.error && (
      signedIn.error.code !== "invalid_credentials" && signedIn.error.code !== "email_not_confirmed"
    )) {
      return jsonFail("Giriş şu an yapılamadı. Bir süre sonra tekrar dene.", 503, requestId, request);
    }
    const user = signedIn.data.user;
    if (signedIn.error || !signedIn.data.session || !user?.email_confirmed_at ||
        user.email?.trim().toLowerCase() !== email || signedIn.data.session.user.id !== user.id ||
        (order.userId && order.userId !== user.id) || (createdUserId && createdUserId !== user.id)) {
      return jsonFail(
        "Siparişi bağlamak için bu e-postanın doğrulanmış hesabına ait şifreyi kullan. Hesabın varsa şifreni sıfırlayabilirsin.",
        409, requestId, request,
      );
    }
    const userId = user.id;
    const profile = await upsertCitizenUserAndWallet({
      userId,
      email,
      displayName: metadata.display_name || null,
    });
    if (!profile.ok) {
      logEvent({
        level: "error",
        event: "tezgah.guest.claim_profile_failed",
        requestId,
        userId,
        merchantOid: order.merchantOid,
        orderId: order.id,
        errorName: profile.errorName,
        applied: false,
      });
      return jsonFail("Hesabın şu an açılamadı. Bir süre sonra tekrar dene.", 503, requestId, request);
    }

    const bound = await bindGuestOrderToUser({
      merchantOid: order.merchantOid,
      claimToken: token,
      userId,
      verifiedEmail: email,
    });
    if (!bound.ok) {
      logEvent({
        level: "error",
        event: "tezgah.guest.claim_bind_failed",
        requestId,
        userId,
        merchantOid: order.merchantOid,
        orderId: order.id,
        reason: bound.reason,
        applied: false,
      });
      return jsonFail(
        bound.reason === "delivery_failed"
          ? "Ödemen kayıtlı; erişim açılamadı. Aynı bağlantı ve şifreyle biraz sonra yeniden dene."
          : "Bu bağlantıyla sipariş bağlanamadı. Destek ile iletişime geç.",
        bound.reason === "delivery_failed" ? 503 : 409,
        requestId,
        request,
      );
    }

    logEvent({
      level: "info",
      event: "tezgah.guest.claim_completed",
      requestId,
      userId,
      merchantOid: order.merchantOid,
      orderId: order.id,
      amountMinor: bound.amountMinor,
      applied: true,
    });

    const response = jsonOk(
      {
        deliveryVerified: true,
        proActivated: bound.proActivated,
        walletCredited: bound.walletCredited,
        next: "/tezgah",
      },
      200,
      requestId,
      request,
    );
    if (response.ok) {
      response.headers.set("Cache-Control", "no-store");
      for (const cookie of pendingCookies) {
        response.cookies.set(cookie.name, cookie.value, cookie.options);
      }
      pendingHeaders.forEach((value, key) => {
        response.headers.set(key, value);
      });
    }
    return response;
  } catch (error) {
    return jsonFromUnknown(error, 500, requestId, request);
  }
}
