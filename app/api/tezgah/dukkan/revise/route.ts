import { z } from "zod";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { reviseHostedSite } from "@/lib/tezgah/hosting/revise";
import { HOSTED_REVISE_INSTRUCTION_MAX } from "@/lib/tezgah/hosting/revise-guard";

/**
 * Sohbetle site düzenleme (Önizle). Oturum + sahiplik + aktif abonelik.
 * Site sahibi değişikliği doğal dille yazar; `revisionQuotaRemaining > 0` ise hak **atomik**
 * 1 düşer, mevcut taslak (yoksa yayındaki) HTML ile talimat LLM'e verilir, çıktı yayın HTML
 * kapısından (betik/olay özniteliği/çerçeve yasağı) geçirilip `draft_html`e yazılır.
 * `published_html` değişmez; canlı site yalnız onayda (`approve-revision`) güncellenir.
 * LLM veya güvenlik kapısı başarısızsa hak geri yazılır. Cüzdan ve defter yazılmaz.
 */
export const auth = "session" as const;
export const maxDuration = 120;

const reviseSchema = z.strictObject({
  slug: z.string().trim().toLowerCase().min(3).max(48),
  instruction: z.string().trim().min(3).max(HOSTED_REVISE_INSTRUCTION_MAX),
});

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireSession(request);
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tezgahReviseUser, user.id);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    const parsed = reviseSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Site adresi ve değişiklik isteği gerekli (en az 3 karakter).", 400, requestId, request);
    }
    const result = await reviseHostedSite({
      userId: user.id,
      email: user.email,
      emailConfirmedAt: user.emailConfirmedAt,
      slug: parsed.data.slug,
      instruction: parsed.data.instruction,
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
