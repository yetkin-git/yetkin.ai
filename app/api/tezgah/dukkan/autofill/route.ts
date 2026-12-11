import { assistantActorId } from "@/lib/kernel/ai/assistant-guest-actor";
import { getSession } from "@/lib/kernel/auth/session";
import { isStaleRefreshTokenError } from "@/lib/kernel/auth/stale-refresh-token";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { logEvent } from "@/lib/kernel/observability/log";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
  resolveRequestIp,
} from "@/lib/kernel/security/http-rate-limit";
import {
  autofillDukkanFields,
  dukkanAutofillRequestSchema,
} from "@/lib/tezgah/dukkan/autofill";

/**
 * Web Site Oluşturucu — sektör-duyarlı AI alan doldurma asistanı.
 * Kenar `public`; misafirler `guest:<ip>` kovasında, üyeler kendi kimliğinde hız sınırına girer.
 * Hafif metin modeli (`LITE_STREAM` / `gemini-3.5-flash-lite`) ile yalnız form önerisi üretir;
 * ortak üretim kotasından veya cüzdandan düşmez.
 */
export const auth = "public" as const;

async function readAutofillSession(request: Request) {
  try {
    return await getSession(request);
  } catch (error) {
    if (isStaleRefreshTokenError(error)) {
      return null;
    }
    throw error;
  }
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const session = await readAutofillSession(request);
    const actor = assistantActorId(session?.id, resolveRequestIp(request));

    const ipBurst = await applyHttpRateLimit(
      request,
      HTTP_RATE_LIMITS.dukkanAutofillIp,
      actor.guest ? "guest" : actor.userId,
    );
    if (!ipBurst.allowed) {
      return rateLimitedJsonResponse(ipBurst, request);
    }

    const userBurst = await applyHttpRateLimit(
      request,
      HTTP_RATE_LIMITS.dukkanAutofillUser,
      actor.userId,
    );
    if (!userBurst.allowed) {
      return rateLimitedJsonResponse(userBurst, request);
    }

    const parsed = dukkanAutofillRequestSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonFail("İşletme adı, sektör ve şehir/ilçe bilgilerini eksiksiz gir.", 400, requestId, request);
    }

    const result = await autofillDukkanFields({
      actorId: actor.userId,
      businessName: parsed.data.businessName,
      sector: parsed.data.sector,
      place: parsed.data.place,
    });

    if (!result.ok) {
      logEvent({
        level: result.status >= 500 ? "warn" : "info",
        event: "tezgah.dukkan.autofill.failed",
        requestId,
        userId: actor.guest ? "guest" : actor.userId,
        route: "/api/tezgah/dukkan/autofill",
        status: result.status,
      });
      return jsonFail(result.error, result.status, requestId, request);
    }

    logEvent({
      level: "info",
      event: "tezgah.dukkan.autofill.ok",
      requestId,
      userId: actor.guest ? "guest" : actor.userId,
      route: "/api/tezgah/dukkan/autofill",
      status: 200,
    });

    return jsonOk(result.data, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
