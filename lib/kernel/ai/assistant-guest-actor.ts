import "server-only";

import { randomBytes } from "node:crypto";
import { sha256Hex } from "@/lib/kernel/crypto/sha256";
import { logEvent } from "@/lib/kernel/observability/log";

/**
 * Misafir özne tuzu — **üretimde zorunlu**.
 *
 * Eski davranış: `GUEST_SUBJECT_SALT` yoksa kaynak kodda sabit duran
 * `"yetkin-guest-subject-v1"` tuzuna düşüyordu. Bu dize herkesin okuyabildiği bir
 * değer olduğu için `guest_device_id` çerezinin HMAC imzası ve kota öznesi taklit
 * edilebiliyordu (TESPIT_RAPORU §3.4/S1): "günde 3 ücretsiz" kalkanı delinebilirdi.
 *
 * Yeni davranış:
 * - Env tuzu varsa ve ≥32 bayt ise o kullanılır (tek doğru kaynak).
 * - Üretimde env yoksa **sabit tuz kullanılmaz**. Süreç ömrü boyunca geçerli
 *   rastgele bir tuz üretilir (süreç içinde tutarlı → kota çalışır; kaynak kodda
 *   yok → taklit edilemez) ve `operator_attention` olarak loglanır.
 *   Sınır: birden çok örnek (instance) arasında tuz ayrışır; bu yüzden env
 *   yayın günü **zorunludur** (`docs/TEDAVI_RAPORU_2.md` operasyon adımı).
 * - Geliştirme/test ortamında sabit tuz korunur (deterministik testler).
 */
export const GUEST_SUBJECT_MIN_SALT_BYTES = 32;
const GUEST_SUBJECT_FALLBACK_SALT = "yetkin-guest-subject-v1";

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** Env tuzu geçerli mi: boş değil ve ≥32 bayt. */
export function guestSubjectSaltConfigured(): boolean {
  const value = process.env.GUEST_SUBJECT_SALT?.trim() ?? "";
  return Buffer.byteLength(value, "utf8") >= GUEST_SUBJECT_MIN_SALT_BYTES;
}

/** Üretimde env tuzu yokken kullanılan süreç-içi rastgele tuz (tembel üretilir). */
let ephemeralSalt: string | null = null;
let warnedMissing = false;

/**
 * Aktif tuz. Her zaman bir dize döner; üretimde env eksikse rastgele
 * (taklit edilemez) tuz üretir ve bir kez uyarı basar.
 */
export function guestSubjectSalt(): string {
  const fromEnv = process.env.GUEST_SUBJECT_SALT?.trim() ?? "";
  if (Buffer.byteLength(fromEnv, "utf8") >= GUEST_SUBJECT_MIN_SALT_BYTES) {
    return fromEnv;
  }
  if (!isProduction()) {
    return GUEST_SUBJECT_FALLBACK_SALT;
  }
  if (ephemeralSalt == null) {
    ephemeralSalt = randomBytes(48).toString("base64");
  }
  if (!warnedMissing) {
    warnedMissing = true;
    logEvent({
      level: "error",
      event: "guest.salt",
      reason: "missing_or_short",
      action: "operator_attention",
    });
  }
  return ephemeralSalt;
}

/** Ham IP yerine tuzlanmış SHA-256. Biçim: `guest:` + 64 hex. */
export function hashGuestSubjectKey(guestIp: string): string {
  const ip = guestIp.trim() || "unknown";
  return `guest:${sha256Hex(`${guestSubjectSalt()}:${ip}`)}`;
}

/**
 * Oturum yoksa veya ölü yenileme jetonu oturumu null bıraktıysa anonim kova.
 * Geçerli üye kimliği kendi kotasında kalır.
 * Misafir kovası ham IP taşımaz.
 */
export function assistantActorId(
  sessionUserId: string | null | undefined,
  guestIp: string,
): { userId: string; guest: boolean } {
  const id = sessionUserId?.trim() ?? "";
  if (id.length > 0) {
    return { userId: id, guest: false };
  }
  return { userId: hashGuestSubjectKey(guestIp), guest: true };
}
