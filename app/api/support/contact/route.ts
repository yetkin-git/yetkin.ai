import { randomBytes } from "node:crypto";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import { isPilotContactSubject } from "@/lib/copy/pilot-program";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { logEvent } from "@/lib/kernel/observability/log";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { queueSupportReplyRequested } from "@/lib/kernel/support/queue";
import { createWebSupportContact } from "@/lib/kernel/support/store";
import {
  SUPPORT_EMAIL_MAX,
  SUPPORT_NAME_MAX,
  SUPPORT_SUBJECT_MAX,
  SUPPORT_TEXT_BODY_MAX,
} from "@/lib/kernel/support/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Kamu web destek formu. Oturum istemez. v1 hop değildir. */
export const auth = "public" as const;

function clip(value: unknown, max: number): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function honeypotFilled(record: Record<string, unknown> | null): boolean {
  if (!record) {
    return false;
  }
  for (const key of ["website", "companyWebsite"] as const) {
    if (!(key in record)) {
      continue;
    }
    const raw = record[key];
    if (typeof raw === "string" && raw.trim().length > 0) {
      return true;
    }
  }
  return false;
}

function fakeThreadId(): string {
  const body = randomBytes(16)
    .toString("base64url")
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 24)
    .toLowerCase();
  return `c${body.padEnd(24, "0")}`;
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  const limit = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.supportContactIp);
  if (!limit.allowed) {
    return rateLimitedJsonResponse(limit, request);
  }
  try {
    const body: unknown = await request.json().catch(() => null);
    const record =
      body != null && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : null;
    if (honeypotFilled(record)) {
      return jsonOk(
        {
          received: true,
          duplicate: false,
          thread: {
            id: fakeThreadId(),
            status: "NEW",
            supportEmail: LEGAL_SUPPORT_EMAIL,
          },
        },
        200,
        requestId,
        request,
      );
    }

    const name = clip(record && "name" in record ? record.name : "", SUPPORT_NAME_MAX);
    const email = clip(record && "email" in record ? record.email : "", SUPPORT_EMAIL_MAX).toLowerCase();
    const subject = clip(record && "subject" in record ? record.subject : "", SUPPORT_SUBJECT_MAX);
    const message = clip(record && "message" in record ? record.message : "", SUPPORT_TEXT_BODY_MAX);

    if (name.length < 2) {
      return jsonFail("Ad en az 2 karakter olmalı.", 400, requestId, request);
    }
    if (!EMAIL_RE.test(email)) {
      return jsonFail("E-posta adresi geçersiz.", 400, requestId, request);
    }
    if (message.length < 10) {
      return jsonFail("Mesaj en az 10 karakter olmalı.", 400, requestId, request);
    }

    const pilot = isPilotContactSubject(subject);
    const created = await createWebSupportContact({
      name,
      email,
      subject: subject || "Web destek talebi",
      message,
    });

    if (pilot) {
      logEvent({
        level: "info",
        event: "support.contact.pilot",
        requestId,
        route: "/api/support/contact",
        action: created.duplicate ? "duplicate" : "received",
        reason: created.status,
        status: 200,
      });
    }

    if (!created.duplicate && created.status !== "IGNORED") {
      await queueSupportReplyRequested({
        threadId: created.threadId,
        requestId,
      });
    }

    return jsonOk(
      {
        received: true,
        duplicate: created.duplicate,
        thread: {
          id: created.threadId,
          status: created.status,
          intent: pilot ? "pilot" : "support",
          supportEmail: LEGAL_SUPPORT_EMAIL,
        },
      },
      200,
      requestId,
      request,
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
