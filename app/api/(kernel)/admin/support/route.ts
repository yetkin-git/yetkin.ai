import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { BadRequestError } from "@/lib/kernel/http/errors";
import { jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { listSupportQueue } from "@/lib/kernel/support/store";
import {
  SUPPORT_THREAD_STATUSES,
  type SupportThreadStatus,
} from "@/lib/kernel/support/types";
import {
  closeSupportThread,
  draftSupportReply,
  ignoreSupportThread,
  sendSupportReply,
} from "@/lib/kernel/support/write";

export const auth = "admin" as const;
export const maxDuration = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseStatusFilter(
  raw: string | null,
): SupportThreadStatus | "OPEN" | "ALL" {
  if (!raw || raw === "OPEN") {
    return "OPEN";
  }
  if (raw === "ALL") {
    return "ALL";
  }
  if ((SUPPORT_THREAD_STATUSES as readonly string[]).includes(raw)) {
    return raw as SupportThreadStatus;
  }
  return "OPEN";
}

/** Destek kuyruğu — Super Admin. */
export async function GET(request: Request) {
  try {
    await requireSuperAdmin(request);
    const url = new URL(request.url);
    const pageRaw = Number(url.searchParams.get("page") ?? "1");
    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1;
    const status = parseStatusFilter(url.searchParams.get("status"));
    const queue = await listSupportQueue({ page, status });
    return jsonOk({ queue }, 200, undefined, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}

/**
 * Destek masası yazmaları.
 * `action: draft | send | close | ignore` — mühür `writeSuperAdminAudit`.
 */
export async function POST(request: Request) {
  const limit = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.supportWriteIp);
  if (!limit.allowed) {
    return rateLimitedJsonResponse(limit, request);
  }
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || typeof body.threadId !== "string" || body.threadId.trim().length < 8) {
      throw new BadRequestError("Konuşma kimliği yok.");
    }
    const action = typeof body.action === "string" ? body.action.trim() : "";
    const threadId = body.threadId.trim();

    if (action === "draft") {
      const draft = typeof body.draft === "string" ? body.draft : "";
      const item = await draftSupportReply({
        actor: session,
        threadId,
        draft,
      });
      return jsonOk({ item }, 200, undefined, request);
    }

    if (action === "send") {
      const draft = typeof body.draft === "string" ? body.draft : undefined;
      const result = await sendSupportReply({
        actor: session,
        threadId,
        draft,
      });
      return jsonOk(
        {
          sent: result.sent,
          item: result.item,
          reason: result.reason,
        },
        result.sent ? 200 : 422,
        undefined,
        request,
      );
    }

    if (action === "close") {
      const item = await closeSupportThread({ actor: session, threadId });
      return jsonOk({ item }, 200, undefined, request);
    }

    if (action === "ignore") {
      const reason = typeof body.reason === "string" ? body.reason : undefined;
      const item = await ignoreSupportThread({
        actor: session,
        threadId,
        reason,
      });
      return jsonOk({ item }, 200, undefined, request);
    }

    throw new BadRequestError("action draft, send, close veya ignore olmalı.");
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}
