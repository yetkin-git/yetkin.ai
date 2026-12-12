import { z } from "zod";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { deleteHostedSite } from "@/lib/tezgah/hosting/delete";

/**
 * Siteyi kalıcı sil. Oturum + sahiplik.
 * Satır düşer; slug yeniden kullanılabilir. Cüzdan ve defter yazılmaz.
 */
export const auth = "session" as const;

const deleteSchema = z.strictObject({
  slug: z.string().trim().toLowerCase().min(3).max(48),
});

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireSession(request);
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tezgahHostingUser, user.id);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    const parsed = deleteSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Site adresi gerekli.", 400, requestId, request);
    }
    const result = await deleteHostedSite({
      userId: user.id,
      slug: parsed.data.slug,
    });
    if (!result.ok) {
      return jsonFail(result.error, result.status, requestId, request);
    }
    const { ok: _ok, ...body } = result;
    return jsonOk(body, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
