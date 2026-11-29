/**
 * Destek otonom şalter ve tavanlar.
 * Kaynak env'dir; panel yalnız okur. Kapalıyken L1 otomatik gönderim yok.
 */

import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import {
  SUPPORT_AUTO_REPLY_CONFIDENCE_DEFAULT,
  SUPPORT_LOOP_MARKER,
} from "@/lib/kernel/support/types";
import { extractEmailAddress } from "@/lib/kernel/support/triage";

export const SUPPORT_DAILY_AUTO_REPLY_LIMIT_DEFAULT = 40;
export const SUPPORT_MAIL_FROM_DEFAULT = `Yetkin Destek <${LEGAL_SUPPORT_EMAIL}>` as const;
export const SUPPORT_TRT_OFFSET_MS = 3 * 60 * 60 * 1000;

export const SUPPORT_AI_DISCLAIMER =
  "Bu yanıt Yetkin AI yapay zeka asistanı tarafından hazırlanmıştır; sorununuz çözülmediyse veya bir yöneticiyle görüşmek isterseniz bu e-postayı yanıtlamanız yeterlidir.";

function unwrap(raw: string | undefined): string | null {
  if (raw == null) {
    return null;
  }
  const value = raw.trim();
  return value.length > 0 ? value : null;
}

function readPositiveInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = unwrap(raw);
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

/** `1` / `true` değilse L1 otomatik gönderim kapalı. */
export function isSupportAutoReplyEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = unwrap(env.SUPPORT_AUTO_REPLY_ENABLED);
  if (!raw) {
    return false;
  }
  return raw === "1" || raw.toLowerCase() === "true";
}

export function supportDailyAutoReplyLimit(
  env: Record<string, string | undefined> = process.env,
): number {
  return readPositiveInt(
    env.SUPPORT_DAILY_AUTO_REPLY_LIMIT,
    SUPPORT_DAILY_AUTO_REPLY_LIMIT_DEFAULT,
    1,
    500,
  );
}

/** 0–100 güven eşiği. */
export function supportAutoReplyConfidenceFloor(
  env: Record<string, string | undefined> = process.env,
): number {
  return readPositiveInt(
    env.SUPPORT_AUTO_REPLY_CONFIDENCE,
    SUPPORT_AUTO_REPLY_CONFIDENCE_DEFAULT,
    0,
    100,
  );
}

export function supportMailFrom(
  env: Record<string, string | undefined> = process.env,
): string {
  return unwrap(env.SUPPORT_MAIL_FROM) ?? SUPPORT_MAIL_FROM_DEFAULT;
}

export function supportNotifyEmail(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = unwrap(env.SUPPORT_NOTIFY_EMAIL);
  if (!raw) {
    return null;
  }
  const email = extractEmailAddress(raw);
  return email.includes("@") ? email : null;
}

export function supportInboundWebhookSecret(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  return unwrap(env.SUPPORT_INBOUND_WEBHOOK_SECRET) ?? undefined;
}

/** Türkiye günü başlangıcı (UTC+3 sabit). */
export function supportDayStartUtc(now: Date = new Date()): Date {
  const shifted = new Date(now.getTime() + SUPPORT_TRT_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - SUPPORT_TRT_OFFSET_MS);
}

/** Triyaj L1 kendi adres listesi — SUPPORT/AUTH/NOTICE/OUTREACH From. */
export function supportOwnAddresses(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const candidates = [
    LEGAL_SUPPORT_EMAIL,
    SUPPORT_LOOP_MARKER,
    supportMailFrom(env),
    unwrap(env.AUTH_MAIL_FROM),
    unwrap(env.NOTICE_MAIL_FROM),
    unwrap(env.OUTREACH_FROM_EMAIL),
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of candidates) {
    if (!entry) {
      continue;
    }
    const email = extractEmailAddress(entry);
    if (!email || seen.has(email)) {
      continue;
    }
    seen.add(email);
    out.push(email);
  }
  return out;
}
