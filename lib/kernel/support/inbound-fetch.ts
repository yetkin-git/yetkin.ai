/**
 * Resend Received Emails API — webhook yalnız email_id taşır; gövde buradan çekilir.
 * SDK yok. AUTH_RESEND_API_KEY ile Bearer.
 */

import "server-only";

import type { SupportInboundHeaders } from "@/lib/kernel/support/types";
import { extractEmailAddress } from "@/lib/kernel/support/triage";

const RECEIVING_URL = "https://api.resend.com/emails/receiving";
const FETCH_TIMEOUT_MS = 12_000;

export type SupportReceivedEmail = {
  emailId: string;
  messageId: string | null;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  headers: SupportInboundHeaders & {
    messageId?: string | null;
    inReplyTo?: string | null;
    references?: string | null;
  };
  createdAt: string | null;
};

function unwrap(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

function headerMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string" && value.trim()) {
      out[key.toLowerCase()] = value.trim();
    }
  }
  return out;
}

function pickHeader(map: Record<string, string>, names: string[]): string | null {
  for (const name of names) {
    const value = map[name.toLowerCase()];
    if (value) {
      return value;
    }
  }
  return null;
}

function parseFrom(raw: string): { email: string; name: string } {
  const email = extractEmailAddress(raw);
  const angle = raw.match(/^(.*?)\s*<[^>]+>\s*$/);
  const name = angle?.[1]?.replace(/^"|"$/g, "").trim() ?? "";
  return { email, name };
}

function firstAddress(raw: unknown): string {
  if (typeof raw === "string") {
    return extractEmailAddress(raw);
  }
  if (Array.isArray(raw) && raw.length > 0) {
    return firstAddress(raw[0]);
  }
  return "";
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/giu, " ")
    .replace(/<script[\s\S]*?<\/script>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * `GET /emails/receiving/{email_id}` — başarısız veya şema dışı → null (fail-closed).
 */
export async function fetchResendReceivedEmail(input: {
  emailId: string;
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<SupportReceivedEmail | null> {
  const emailId = input.emailId.trim();
  const apiKey = (input.apiKey ?? process.env.AUTH_RESEND_API_KEY)?.trim() ?? "";
  if (!emailId || !apiKey) {
    return null;
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(`${RECEIVING_URL}/${encodeURIComponent(emailId)}`, {
      method: "GET",
      headers: {
        authorization: `Bearer ${apiKey}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  if (!response.ok) {
    return null;
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const row = payload as Record<string, unknown>;
  const headers = headerMap(row.headers);
  const fromRaw = unwrap(row.from) || pickHeader(headers, ["from"]) || "";
  const { email: fromEmail, name: fromName } = parseFrom(fromRaw);
  const toEmail =
    firstAddress(row.to) ||
    extractEmailAddress(pickHeader(headers, ["to"]) ?? "") ||
    "";
  const subject = unwrap(row.subject) || pickHeader(headers, ["subject"]) || "(konu yok)";
  const textBody = unwrap(row.text) || (unwrap(row.html) ? stripHtml(unwrap(row.html)) : "");
  const htmlBody = unwrap(row.html);
  if (!fromEmail || textBody.length < 1) {
    return null;
  }

  const messageId =
    unwrap(row.message_id) ||
    pickHeader(headers, ["message-id", "message_id"]) ||
    null;

  return {
    emailId,
    messageId,
    fromEmail,
    fromName,
    toEmail,
    subject,
    textBody,
    htmlBody,
    createdAt: unwrap(row.created_at) || null,
    headers: {
      messageId,
      inReplyTo: pickHeader(headers, ["in-reply-to", "in_reply_to"]),
      references: pickHeader(headers, ["references"]),
      autoSubmitted: pickHeader(headers, ["auto-submitted"]),
      precedence: pickHeader(headers, ["precedence"]),
      listId: pickHeader(headers, ["list-id"]),
      listUnsubscribe: pickHeader(headers, ["list-unsubscribe"]),
      contentType: pickHeader(headers, ["content-type"]),
      xLoop: pickHeader(headers, ["x-loop"]),
      returnPath: pickHeader(headers, ["return-path"]),
      from: fromRaw || null,
    },
  };
}

/** Webhook `email.received` zarfından email_id çıkarır. */
export function parseResendInboundEmailId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const root = payload as Record<string, unknown>;
  const type = unwrap(root.type);
  if (type && type !== "email.received") {
    return null;
  }
  const data =
    root.data && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;
  const emailId = unwrap(data.email_id) || unwrap(data.emailId);
  return emailId || null;
}
