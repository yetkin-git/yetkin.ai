import { z } from "zod";
import { requireProvisionedCitizen } from "@/lib/kernel/auth/require-provisioned-citizen";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { publishHostedSite } from "@/lib/tezgah/hosting/publish";
import { siteMetaSchema } from "@/lib/tezgah/hosting/site-meta";

/**
 * Site yayınlama. Oturum + sahiplik.
 * Oturum sahibinin arşivindeki `dukkan` veya `mobil` çıktısını seçilen `slug` ile
 * `HostedSite` kaydına yazar (`yetkin.ai/v/[slug]`). Kayıt `draft` doğar;
 * yayına alma ve abonelik süresi ödeme adımındadır. Cüzdan ve defter yazılmaz.
 */
export const auth = "session" as const;

const OUTPUT_ID = /^[A-Za-z0-9_-]{8,80}$/;

const publishSchema = z.strictObject({
  outputId: z.string().trim().regex(OUTPUT_ID),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(48),
  siteMeta: siteMetaSchema.optional(),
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
    const parsed = publishSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Site çıktısı ve adres gerekli.", 400, requestId, request);
    }
    await requireProvisionedCitizen(user);
    const result = await publishHostedSite({
      userId: user.id,
      email: user.email,
      emailConfirmedAt: user.emailConfirmedAt,
      outputId: parsed.data.outputId,
      slug: parsed.data.slug,
      siteMeta: parsed.data.siteMeta,
    });
    if (!result.ok) {
      return jsonFail(result.error, result.status, requestId, request);
    }
    const { ok: _ok, ...body } = result;
    return jsonOk(body, result.created ? 201 : 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
