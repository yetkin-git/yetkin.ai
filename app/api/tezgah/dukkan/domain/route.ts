import { z } from "zod";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { attachCustomDomain } from "@/lib/tezgah/hosting/attach-domain";
import { normalizeCustomDomain } from "@/lib/tezgah/hosting/custom-domain";

/**
 * Özel alan adı. Oturum + sahiplik + abonelik kilidi.
 * Yalnız `status = active` ve `tier` `standart` | `kurumsal` olan site bağlayabilir;
 * `basit` paket 403 + yükseltme uyarısı alır (`attachCustomDomain`).
 * `custom_domain` kaydını oluşturur ve DNS (CNAME/A) doğrular; Vercel proje anahtarları
 * (`VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`) tanımlıysa alan adı projeye de eklenir.
 * `domain_verified` yalnız DNS doğrulaması geçince true olur. Aynı çağrı tekrarlanabilir
 * (DNS yayıldıktan sonra yeniden doğrulama). Cüzdan ve defter yazılmaz.
 */
export const auth = "session" as const;

const domainSchema = z.strictObject({
  slug: z.string().trim().toLowerCase().min(3).max(48),
  domain: z.string().trim().min(4).max(253),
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
    const parsed = domainSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Site adresi ve alan adı gerekli.", 400, requestId, request);
    }
    const domain = normalizeCustomDomain(parsed.data.domain);
    if (!domain) {
      return jsonFail(
        "Alan adı geçerli değil. Örnek: ornekisletme.com (yetkin.ai alanları kullanılamaz).",
        400,
        requestId,
        request,
      );
    }
    const result = await attachCustomDomain({
      userId: user.id,
      email: user.email,
      emailConfirmedAt: user.emailConfirmedAt,
      slug: parsed.data.slug,
      domain,
    });
    if (!result.ok) {
      // 403: `basit` paket yükseltme uyarısı, pasif/süresi dolmuş site abonelik uyarısı alır.
      return jsonFail(result.error, result.status, requestId, request);
    }
    const { ok: _ok, ...body } = result;
    return jsonOk(body, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
