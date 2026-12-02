import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { requestKurumsalEmployerVerification } from "@/lib/sales/kurumsal-screening-load";

/** İşveren doğrulama talebi. Rozeti operatör basar; bu rota yalnız kuyruğa yazar. */
export const auth = "session" as const;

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
    const result = await requestKurumsalEmployerVerification({
      ownerUserId: user.id,
      jobId: id,
    });
    return jsonOk(result, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
