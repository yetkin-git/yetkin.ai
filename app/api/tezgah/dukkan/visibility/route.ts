import { z } from "zod";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { setHostedSiteVisibility } from "@/lib/tezgah/hosting/visibility";

/**
 * Yayından kaldır / tekrar yayına al. Oturum + sahiplik.
 * `status` `active` ↔ `draft` arasında döner; abonelik süresi ve HTML korunur.
 * Cüzdan ve defter yazılmaz.
 */
export const auth = "session" as const;

const visibilitySchema = z.strictObject({
  slug: z.string().trim().toLowerCase().min(3).max(48),
  published: z.boolean(),
});

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireSession(request);
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tezgahHostingUser, user.id);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    const parsed = visibilitySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Site adresi ve yayın durumu gerekli.", 400, requestId, request);
    }
    const result = await setHostedSiteVisibility({
      userId: user.id,
      slug: parsed.data.slug,
      published: parsed.data.published,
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
