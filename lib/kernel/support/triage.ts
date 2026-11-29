/**
 * Saf destek triyajı — ağ / DB yok.
 * Beş katmanlı döngü koruması + deterministik eskalasyon filtreleri.
 */

import { createHash } from "node:crypto";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import {
  SUPPORT_LOOP_COOLDOWN_MS,
  SUPPORT_LOOP_MARKER,
  SUPPORT_TEXT_BODY_MAX,
  type SupportEscalationReason,
  type SupportInboundHeaders,
  type SupportTriageInput,
  type SupportTriageResult,
} from "@/lib/kernel/support/types";

const SYSTEM_SENDER_RE =
  /^(?:mailer-daemon|postmaster|no-?reply|do-?not-?reply|bounce(?:[+-].*)?|notifications?|automated|newsletter)@/iu;

const SYSTEM_DOMAIN_RE =
  /@(?:linkedin\.com|vercel\.com|github\.com|facebookmail\.com|meta\.com|stripe\.com|resend\.com)$/iu;

const HUMAN_REQUEST_RE =
  /\b(?:insan|yönetici|yetkili|müdür|temsilci|gerçek\s+kişi|avukat)\b/iu;

const SENSITIVE_RE =
  /\b(?:KVKK|m\.?\s*11|verilerimi\s+sil|iade|cayma|şikâyet|şikayet|hakem\s+heyeti|mahkeme|fatura\s+itirazı|kart\s+iptali|ters\s+ibraz)\b/iu;

function clipBody(text: string): string {
  return text.replace(/\u0000/g, "").slice(0, SUPPORT_TEXT_BODY_MAX);
}

/** Normalize gövde — boşluk/küçük harf; fingerprint için. */
export function normalizeSupportBody(text: string): string {
  return clipBody(text)
    .normalize("NFKC")
    .toLocaleLowerCase("tr-TR")
    .replace(/\s+/gu, " ")
    .trim();
}

export function fingerprintSupportBody(text: string): string {
  return createHash("sha256").update(normalizeSupportBody(text), "utf8").digest("hex");
}

export function normalizeSupportEmail(email: string): string {
  return email.trim().toLowerCase().slice(0, 320);
}

export function extractEmailAddress(raw: string): string {
  const trimmed = raw.trim();
  const angle = trimmed.match(/<([^>]+)>/);
  const candidate = (angle?.[1] ?? trimmed).trim();
  return normalizeSupportEmail(candidate.replace(/^mailto:/i, ""));
}

function headerValue(headers: SupportInboundHeaders | undefined, key: keyof SupportInboundHeaders): string {
  const raw = headers?.[key];
  return typeof raw === "string" ? raw.trim() : "";
}

function isOwnAddress(email: string, own: readonly string[]): boolean {
  const normalized = normalizeSupportEmail(email);
  if (!normalized) {
    return false;
  }
  for (const entry of own) {
    if (extractEmailAddress(entry) === normalized) {
      return true;
    }
  }
  return false;
}

/**
 * L1–L5 döngü koruması. İlk eşleşen katman kazanır.
 */
export function detectSupportLoop(input: {
  fromEmail: string;
  headers?: SupportInboundHeaders;
  ownAddresses?: readonly string[];
  nowMs?: number;
  lastOutboundAtMs?: number | null;
}): { ignored: true; reason: SupportEscalationReason; detail: string } | { ignored: false } {
  const from = extractEmailAddress(input.fromEmail);
  const own = [
    LEGAL_SUPPORT_EMAIL,
    ...(input.ownAddresses ?? []),
  ];

  // L1 — gönderen kimliği
  if (!from || SYSTEM_SENDER_RE.test(from) || isOwnAddress(from, own)) {
    return { ignored: true, reason: "loop", detail: "system_or_own_sender" };
  }

  // L2 — sistem bildirim alan adları
  if (SYSTEM_DOMAIN_RE.test(from)) {
    return { ignored: true, reason: "loop", detail: "system_domain" };
  }

  const headers = input.headers;
  const autoSubmitted = headerValue(headers, "autoSubmitted").toLowerCase();
  const precedence = headerValue(headers, "precedence").toLowerCase();
  const listId = headerValue(headers, "listId");
  const listUnsubscribe = headerValue(headers, "listUnsubscribe");
  const contentType = headerValue(headers, "contentType").toLowerCase();
  const xLoop = headerValue(headers, "xLoop").toLowerCase();
  const returnPath = headerValue(headers, "returnPath");
  const headerFrom = headerValue(headers, "from");

  // L3 — RFC 3834 / liste / bounce
  if (autoSubmitted && autoSubmitted !== "no") {
    return { ignored: true, reason: "loop", detail: "auto_submitted" };
  }
  if (precedence === "bulk" || precedence === "list" || precedence === "junk") {
    return { ignored: true, reason: "loop", detail: "precedence" };
  }
  if (listId || listUnsubscribe) {
    return { ignored: true, reason: "loop", detail: "list_headers" };
  }
  if (
    contentType.includes("multipart/report") &&
    contentType.includes("report-type=delivery-status")
  ) {
    return { ignored: true, reason: "loop", detail: "delivery_status" };
  }
  if (headers && "from" in headers && !headerFrom) {
    return { ignored: true, reason: "loop", detail: "empty_from" };
  }
  if (headers && "returnPath" in headers && (returnPath === "" || returnPath === "<>")) {
    return { ignored: true, reason: "loop", detail: "empty_return_path" };
  }

  // L4 — kendi X-Loop izimiz
  if (xLoop === SUPPORT_LOOP_MARKER.toLowerCase() || xLoop.includes(SUPPORT_LOOP_MARKER)) {
    return { ignored: true, reason: "loop", detail: "x_loop" };
  }

  // L5 — 60 sn hız limiti (son giden yanıttan sonra)
  const now = input.nowMs ?? Date.now();
  const lastOut = input.lastOutboundAtMs ?? null;
  if (typeof lastOut === "number" && lastOut > 0 && now - lastOut < SUPPORT_LOOP_COOLDOWN_MS) {
    return { ignored: true, reason: "loop_suspect", detail: "cooldown_60s" };
  }

  return { ignored: false };
}

export function matchHumanRequest(text: string): boolean {
  return HUMAN_REQUEST_RE.test(text);
}

export function matchSensitiveRequest(text: string): boolean {
  return SENSITIVE_RE.test(text);
}

/**
 * Deterministik eskalasyon: human_request → sensitive → followup bağlamı.
 * `followup` için çağıran `aiReplyCount` / fingerprint tekrarını verir.
 */
export function classifySupportEscalation(input: {
  textBody: string;
  aiReplyCount?: number;
  fingerprintRepeated?: boolean;
}):
  | { escalate: true; reason: "human_request" | "sensitive" | "followup"; detail: string }
  | { escalate: false } {
  const body = clipBody(input.textBody);
  if (matchHumanRequest(body)) {
    return { escalate: true, reason: "human_request", detail: "human_keyword" };
  }
  if (matchSensitiveRequest(body)) {
    return { escalate: true, reason: "sensitive", detail: "sensitive_keyword" };
  }
  if ((input.aiReplyCount ?? 0) >= 1) {
    return { escalate: true, reason: "followup", detail: "ai_reply_count" };
  }
  if (input.fingerprintRepeated) {
    return { escalate: true, reason: "followup", detail: "fingerprint_repeat" };
  }
  return { escalate: false };
}

/**
 * Tam triyaj: döngü → eskalasyon → devam.
 * `followup` için `aiReplyCount` / `fingerprintRepeated` opsiyoneldir;
 * yoksa yalnız kelime filtreleri + döngü çalışır.
 */
export function triageSupportInbound(
  input: SupportTriageInput & {
    aiReplyCount?: number;
    previousFingerprint?: string;
  },
): SupportTriageResult {
  const loop = detectSupportLoop({
    fromEmail: input.fromEmail,
    headers: input.headers,
    ownAddresses: input.ownAddresses,
    nowMs: input.nowMs,
    lastOutboundAtMs: input.lastOutboundAtMs,
  });
  if (loop.ignored) {
    return { kind: "ignore", reason: loop.reason, detail: loop.detail };
  }

  const fingerprint = fingerprintSupportBody(input.textBody);
  const fingerprintRepeated =
    Boolean(input.previousFingerprint) && input.previousFingerprint === fingerprint;

  const escalation = classifySupportEscalation({
    textBody: input.textBody,
    aiReplyCount: input.aiReplyCount,
    fingerprintRepeated,
  });
  if (escalation.escalate) {
    return {
      kind: "escalate",
      reason: escalation.reason,
      detail: escalation.detail,
    };
  }

  return { kind: "continue", fingerprint };
}

/** Konu + e-posta kök anahtarı (Message-ID yokken). */
export function buildWebSupportExternalKey(email: string, subject: string, nowMs: number): string {
  const digest = createHash("sha256")
    .update(`${normalizeSupportEmail(email)}|${subject.trim().toLocaleLowerCase("tr-TR")}|${nowMs}`, "utf8")
    .digest("hex")
    .slice(0, 40);
  return `web:${digest}`;
}

export function buildWebMessageExternalId(threadKey: string, nowMs: number): string {
  const digest = createHash("sha256")
    .update(`${threadKey}|${nowMs}`, "utf8")
    .digest("hex")
    .slice(0, 40);
  return `web-msg:${digest}`;
}
