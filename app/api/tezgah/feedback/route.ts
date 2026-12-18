import { requireSession } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { logEvent } from "@/lib/kernel/observability/log";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { z } from "zod";

/**
 * Tezgâh çıktı geri bildirim ucu.
 * Hem misafir hem oturumlu kullanıcılar için rate-limit korumalı hafif olay kaydı.
 */
export const auth = "public" as const;

const bodySchema = z.strictObject({
  tool: z.string().trim().min(1).max(40),
  rating: z.enum(["helpful", "needs_work"]),
  note: z.string().trim().max(280).optional(),
  outputId: z.string().trim().max(80).optional(),
});

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.tezgahFeedbackIp);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }

    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("Geçerli bir geri bildirim seçimi gönderin.", 400, requestId, request);
    }

    const user = await requireSession(request).catch(() => null);
    logEvent({
      level: "info",
      event: "tezgah.output_feedback",
      requestId,
      userId: user?.id,
      action: parsed.data.rating,
      purpose: parsed.data.tool,
      // Serbest metin `note` loga yazılmaz (PII sızıntısı); varlığı işaretlenir.
      reason: parsed.data.note ? "note_present" : undefined,
      route: "/api/tezgah/feedback",
      status: 200,
    });

    return jsonOk({ recorded: true }, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
