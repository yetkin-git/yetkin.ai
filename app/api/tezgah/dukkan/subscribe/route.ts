import { z } from "zod";
import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { requireRailV1IdempotencyKey } from "@/lib/kernel/http/v1-runtime-shield";
import { checkoutLegalConsentSchema } from "@/lib/kernel/legal/checkout-consent";
import { resolvePaytrCheckoutUserIp } from "@/lib/kernel/payments/paytr/checkout";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { isHostedSiteTier } from "@/lib/tezgah/hosting/plans";
import { placeHostedSiteCheckout } from "@/lib/tezgah/hosting/subscription";

/**
 * Site yayın aboneliği (30 gün) — PayTR kasası. Oturum + sahiplik.
 * Paket `basit` | `standart` | `kurumsal`. Tutar istekten **okunmaz**; katalog
 * `tezgah/hosted-{tier}` satırından gelir, satır yoksa 422 ve tahsilat başlamaz.
 * Başkasının sitesi için ödeme açılmaz (404). Idempotency-Key ve kasa rızası zorunludur.
 * Teslim CLEARED sonrası Tezgâh lisans kancasındadır (durum, katman, bitiş, revizyon hakkı).
 */
export const auth = "session" as const;

const subscribeSchema = z.object({
  slug: z.string().trim().toLowerCase().min(3).max(48),
  tier: z.string().trim(),
});

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireSession(request);
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.checkoutUser, user.id);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    const idempotency = requireRailV1IdempotencyKey(request, requestId);
    if (!idempotency.ok) {
      return idempotency.response;
    }
    const body: unknown = await request.json().catch(() => null);
    const record = body != null && typeof body === "object" && !Array.isArray(body) ? body : null;
    const parsed = subscribeSchema.safeParse(record);
    const consent = checkoutLegalConsentSchema.safeParse(record);
    if (!parsed.success || !isHostedSiteTier(parsed.data.tier) || !consent.success) {
      return jsonFail("Site, paket ve kasa rızası zorunludur.", 422, requestId, request);
    }
    const placed = await placeHostedSiteCheckout({
      userId: user.id,
      email: user.email,
      slug: parsed.data.slug,
      tier: parsed.data.tier,
      idempotencyKey: idempotency.key,
      userIp: resolvePaytrCheckoutUserIp(request.headers),
      consent: consent.data,
    });
    if (!placed.ok) {
      return jsonFail(placed.error, placed.status, requestId, request);
    }
    return jsonOk(placed, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
