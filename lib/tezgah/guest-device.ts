import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { guestSubjectSalt } from "@/lib/kernel/ai/assistant-guest-actor";
import { resolveRequestIp } from "@/lib/kernel/security/http-rate-limit";
import { guestQuotaSubjectKey } from "@/lib/tezgah/quota";

/** İmzalı, httpOnly misafir cihaz çerezi. Ham IP kota anahtarı değildir. */
export const GUEST_DEVICE_COOKIE = "guest_device_id";

const DEVICE_ID = /^[0-9a-f]{32}$/;
const MAX_AGE_SEC = 60 * 60 * 24 * 400;

/**
 * İmza anahtarı. `guestSubjectSalt()` üretimde env yoksa süreç-içi rastgele
 * tuza düşer (taklit edilemez), geliştirmede sabit tuza (deterministik test).
 */
function deviceKey(): string {
  return guestSubjectSalt();
}

function signDevice(id: string): string {
  const mac = createHmac("sha256", deviceKey()).update(`guest-device:${id}`).digest("base64url");
  return `${id}.${mac}`;
}

function verifyDevice(token: string): string | null {
  const dot = token.indexOf(".");
  if (dot <= 0) {
    return null;
  }
  const id = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  if (!DEVICE_ID.test(id) || mac.length === 0) {
    return null;
  }
  const expected = createHmac("sha256", deviceKey()).update(`guest-device:${id}`).digest("base64url");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return null;
  }
  return id;
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) {
    return null;
  }
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    if (trimmed.slice(0, eq) !== name) {
      continue;
    }
    try {
      return decodeURIComponent(trimmed.slice(eq + 1));
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Çerez geçerliyse aynı cihaz kimliğini döndürür.
 * Yoksa veya imza tutmuyorsa yeni kimlik üretir ve httpOnly çerez yazar.
 */
export async function ensureGuestDeviceId(request: Request): Promise<string> {
  const existing = verifyDevice(readCookie(request.headers.get("cookie"), GUEST_DEVICE_COOKIE) ?? "");
  if (existing) {
    return existing;
  }
  const id = randomBytes(16).toString("hex");
  try {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    jar.set(GUEST_DEVICE_COOKIE, signDevice(id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: MAX_AGE_SEC,
    });
  } catch {
    // Çerez yazılamazsa bu istek yine de taze kimlikle sayılır; sonraki istek yenisini açar.
  }
  return id;
}

export type TezgahSessionInput = {
  id: string;
  email?: string | null;
  emailConfirmedAt?: string | null;
};

export type TezgahActor = {
  userId: string;
  guest: boolean;
  email?: string | null;
  emailConfirmedAt?: string | null;
};

/**
 * Tezgâh aktörü. Üye kendi kimliğindedir; oturumdan e-posta taşınır
 * (`hasTezgahAdminBypass` / `isSuperAdminActor` SSOT).
 * Misafir kotası `guestQuotaSubjectKey(ip, cihaz)` ile sayılır; misafirde bypass kapalıdır.
 */
export async function resolveTezgahActor(
  session: TezgahSessionInput | string | null | undefined,
  request: Request,
): Promise<TezgahActor> {
  if (session && typeof session === "object") {
    const id = session.id?.trim() ?? "";
    if (id.length > 0) {
      return {
        userId: id,
        guest: false,
        email: session.email ?? null,
        emailConfirmedAt: session.emailConfirmedAt ?? null,
      };
    }
  } else {
    const id = typeof session === "string" ? session.trim() : "";
    if (id.length > 0) {
      return { userId: id, guest: false };
    }
  }
  const deviceId = await ensureGuestDeviceId(request);
  return {
    userId: guestQuotaSubjectKey(resolveRequestIp(request), deviceId),
    guest: true,
  };
}
