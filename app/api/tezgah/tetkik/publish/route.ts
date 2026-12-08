import { requireSession } from "@/lib/kernel/auth/session";
import { applyHttpRateLimit, HTTP_RATE_LIMITS, rateLimitedJsonResponse } from "@/lib/kernel/security/http-rate-limit";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { resolveTezgahActor } from "@/lib/tezgah/guest-device";
import { publishGatedPublicTetkik } from "@/lib/tezgah/tetkik/public-gate";
import { z } from "zod";

/**
 * Kamuya açık tetkik. Skor deterministik motordadır. LLM çağrılmaz; kredi harcanmaz.
 * Kalıcı hash paylaşım adresidir. Cüzdan yazılmaz.
 *
 * Web Site Analizi çift kilidi burada da geçerlidir (`publishGatedPublicTetkik`): hesap
 * (veya misafir cihaz) başına ömür boyu 1 ücretsiz analiz + alan adı başına 1 kez ücretsiz analiz.
 * Sayaç ve alan adı kilidi `/tezgah?tool=tetkik` hattıyla ortaktır; iki hat ayrı hak vermez.
 */
export const auth = "public" as const;

const bodySchema = z.strictObject({
  url: z.string().trim().min(4).max(300),
});

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tetkikPublicIp);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Adresi kısa ve net yaz.", 400, requestId, request);
    }
    const user = await requireSession(request).catch(() => null);
    const actor = await resolveTezgahActor(user, request);
    const published = await publishGatedPublicTetkik({
      actorId: actor.userId,
      guest: actor.guest,
      email: actor.email,
      emailConfirmedAt: actor.emailConfirmedAt,
      url: parsed.data.url,
    });
    if (!published.ok) {
      return jsonFail(published.error, published.status, requestId, request);
    }
    return jsonOk(
      {
        hash: published.id,
        path: published.path,
        score: published.score,
      },
      200,
      requestId,
      request,
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
