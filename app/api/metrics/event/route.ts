import type { NextRequest } from "next/server";

import { jsonFail, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { hashGuestSubjectKey } from "@/lib/kernel/ai/assistant-guest-actor";
import {
  consumeHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
  resolveRequestIp,
} from "@/lib/kernel/security/http-rate-limit";
import { recordAnonymousConversionEvent } from "@/lib/kernel/sem/conversion-counter";
import {
  isClientAnonymousConversionEventName,
  normalizeAnonymousConversionPayload,
} from "@/lib/kernel/sem/conversion-counter-contract";

export const auth = "public" as const;

const INVALID_EVENT_ERROR = "Geçersiz ölçüm olayı.";

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const limit = await consumeHttpRateLimit(
    hashGuestSubjectKey(resolveRequestIp(request)),
    HTTP_RATE_LIMITS.metricsEventIpHash,
  );
  if (!limit.allowed) {
    return rateLimitedJsonResponse(limit, request);
  }

  const body = await request.json().catch(() => null);
  const parsed = normalizeAnonymousConversionPayload(body);
  if (!parsed.ok || !isClientAnonymousConversionEventName(parsed.value.eventName)) {
    return jsonFail(INVALID_EVENT_ERROR, 400, requestId, request);
  }

  // Sayaç fail-open'dur: migration/DB yoksa ürün akışı veya kullanıcı yanıtı etkilenmez.
  await recordAnonymousConversionEvent({
    eventName: parsed.value.eventName,
    ...(parsed.value.surface ? { surface: parsed.value.surface } : {}),
    ...(parsed.value.planSlug ? { planSlug: parsed.value.planSlug } : {}),
  });
  return jsonOk({ accepted: true }, 202, requestId, request);
}
