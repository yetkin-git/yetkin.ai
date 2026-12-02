import { requireSession } from "@/lib/kernel/auth/session";
import { BadRequestError } from "@/lib/kernel/http/errors";
import { jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { inviteKurumsalApplicant } from "@/lib/sales/kurumsal-screening-load";

/** İlan sahibinin adayı görüşmeye çağırması. Aday e-postası yanıta yazılmaz. */
export const auth = "session" as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireSession(request);
    const limit = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.kurumsalIlanUser, user.id);
    if (!limit.allowed) {
      return rateLimitedJsonResponse(limit, request);
    }
    const { id } = await context.params;
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || typeof body.applicationId !== "string") {
      throw new BadRequestError("Başvuru bulunamadı.");
    }
    const message = typeof body.message === "string" ? body.message : undefined;
    const result = await inviteKurumsalApplicant({
      ownerUserId: user.id,
      ownerEmail: user.email,
      jobId: id,
      applicationId: body.applicationId,
      message,
    });
    return jsonOk(result, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
