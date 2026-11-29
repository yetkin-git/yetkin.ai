import { verifyEmailHookSignature } from "@/lib/kernel/auth/email-hook-signature";
import { jsonFail, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { logEvent } from "@/lib/kernel/observability/log";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import {
  fetchResendReceivedEmail,
  parseResendInboundEmailId,
} from "@/lib/kernel/support/inbound-fetch";
import { supportInboundWebhookSecret } from "@/lib/kernel/support/policy";
import { queueSupportReplyRequested } from "@/lib/kernel/support/queue";
import { createEmailSupportInbound } from "@/lib/kernel/support/store";

export const auth = "webhook" as const;
export const maxDuration = 30;

const ROUTE = "/api/webhooks/resend/inbound";

/**
 * Resend `email.received` — imza doğrula, gövdeyi Received API'den çek,
 * triyaj + kayıt, AI işini kuyruğa at. LLM webhook içinde çağrılmaz.
 */
export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  const limit = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.supportWebhookIp);
  if (!limit.allowed) {
    return rateLimitedJsonResponse(limit, request);
  }

  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return jsonFail("İstek geçersiz.", 400, requestId, request);
  }
  if (raw.length < 2 || raw.length > 200_000) {
    return jsonFail("İstek geçersiz.", 400, requestId, request);
  }

  const secret = supportInboundWebhookSecret();
  const verified = verifyEmailHookSignature({
    secret,
    body: raw,
    id: request.headers.get("webhook-id") ?? request.headers.get("svix-id"),
    timestamp:
      request.headers.get("webhook-timestamp") ?? request.headers.get("svix-timestamp"),
    signature:
      request.headers.get("webhook-signature") ?? request.headers.get("svix-signature"),
  });
  if (!verified) {
    logEvent({
      level: "warn",
      event: "support.inbound.signature_rejected",
      requestId,
      route: ROUTE,
      applied: false,
    });
    return jsonFail("Yetkisiz.", 401, requestId, request);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw) as unknown;
  } catch {
    return jsonFail("İstek geçersiz.", 400, requestId, request);
  }

  const emailId = parseResendInboundEmailId(payload);
  if (!emailId) {
    logEvent({
      level: "info",
      event: "support.inbound.skipped",
      requestId,
      route: ROUTE,
      reason: "not_email_received",
      applied: false,
    });
    return jsonOk({ accepted: false, reason: "not_email_received" }, 200, requestId, request);
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return jsonFail("Veritabanı yapılandırılmamış.", 503, requestId, request);
  }

  const received = await fetchResendReceivedEmail({ emailId });
  if (!received) {
    logEvent({
      level: "warn",
      event: "support.inbound.fetch_failed",
      requestId,
      route: ROUTE,
      reason: emailId,
      applied: false,
    });
    // Resend retry etmesin diye 200 — sonraki turda manuel / yeniden webhook
    return jsonOk({ accepted: false, reason: "fetch_failed" }, 200, requestId, request);
  }

  try {
    const created = await createEmailSupportInbound({
      emailId: received.emailId,
      messageId: received.messageId ?? received.headers.messageId,
      inReplyTo: received.headers.inReplyTo,
      references: received.headers.references,
      fromEmail: received.fromEmail,
      fromName: received.fromName,
      toEmail: received.toEmail,
      subject: received.subject,
      textBody: received.textBody,
      headers: received.headers,
    });

    let queued = false;
    if (created.shouldQueue && !created.ignored && !created.duplicate) {
      const queue = await queueSupportReplyRequested({
        threadId: created.threadId,
        requestId,
      });
      queued = queue.queued;
    }

    logEvent({
      level: "info",
      event: "support.inbound.ok",
      requestId,
      route: ROUTE,
      reason: `thread=${created.threadId} ignored=${created.ignored} dup=${created.duplicate} queued=${queued}`,
      applied: !created.duplicate,
    });

    return jsonOk(
      {
        accepted: true,
        threadId: created.threadId,
        status: created.status,
        ignored: created.ignored,
        duplicate: created.duplicate,
        queued,
      },
      200,
      requestId,
      request,
    );
  } catch {
    logEvent({
      level: "error",
      event: "support.inbound.write_failed",
      requestId,
      route: ROUTE,
      applied: false,
    });
    return jsonFail("Gelen kutu yazılamadı.", 503, requestId, request);
  }
}
