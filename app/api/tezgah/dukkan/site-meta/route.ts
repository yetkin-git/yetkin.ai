import { z } from "zod";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { updateHostedSiteMeta } from "@/lib/tezgah/hosting/update-site-meta";

/**
 * SEO başlık / açıklama. Oturum + sahiplik.
 * `site_meta.title` ve `site_meta.description` güncellenir; yayın HTML'i ve
 * kum havuzlu iframe güvenliği değişmez. Cüzdan ve defter yazılmaz.
 */
export const auth = "session" as const;

const siteMetaBodySchema = z.strictObject({
  slug: z.string().trim().toLowerCase().min(3).max(48),
  title: z.string().trim().max(120).optional(),
  description: z.string().trim().max(300).optional(),
});

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireSession(request);
    const limited = await applyHttpRateLimit(
      request,
      HTTP_RATE_LIMITS.tezgahHostingUser,
      user.id,
    );
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    const parsed = siteMetaBodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Site adresi ve SEO alanları gerekli.", 400, requestId, request);
    }
    if (parsed.data.title === undefined && parsed.data.description === undefined) {
      return jsonFail("SEO başlığı veya açıklamasından en az birini yaz.", 400, requestId, request);
    }
    const result = await updateHostedSiteMeta({
      userId: user.id,
      slug: parsed.data.slug,
      title: parsed.data.title,
      description: parsed.data.description,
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
