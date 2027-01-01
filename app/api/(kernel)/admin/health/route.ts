import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { probeRuntimeReadiness } from "@/lib/kernel/health/runtime-probe";
import { jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";

export const auth = "admin" as const;
export const dynamic = "force-dynamic";

/**
 * Operatör/teşhis readiness'i. Kamu `/api/health` artık bileşen envanteri sızdırmaz;
 * ayrıntı yalnız Super Admin oturumuyla buradan okunur. HTTP 200 "probe çalıştı" demektir;
 * hazırlık kararı gövdedeki `ready` ve `checks` alanlarındadır.
 */
export async function GET(request: Request) {
  try {
    const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.adminIp);
    if (!limited.allowed) {
      return rateLimitedJsonResponse(limited, request);
    }
    await requireSuperAdmin(request);
    const result = await probeRuntimeReadiness();
    const response = jsonOk(
      {
        service: result.body.service,
        probe: result.body.probe,
        status: result.body.status,
        ready: result.statusCode === 200,
        readinessStatus: result.statusCode,
        checks: result.body.checks,
      },
      200,
      undefined,
      request,
    );
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}
