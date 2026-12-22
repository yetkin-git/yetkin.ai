import type { SessionUser } from "@/lib/kernel/auth/ids";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import type { MarketplaceRepository } from "@/lib/commerce/marketplace-repository";
import type { CommerceRepository } from "@/lib/commerce/repository";
import type { CommerceResult } from "@/lib/commerce/types";
import {
  activateChannelSetup,
  getSetupStatus,
  pauseChannelSetup,
  resumeChannelSetup,
  scanChannelSetup,
  type SetupServiceDeps,
} from "@/lib/commerce/setup-service";

export type SetupHandlerDeps = {
  requireSession: (request?: Request) => Promise<SessionUser>;
  commerce: () => CommerceRepository;
  marketplace: () => MarketplaceRepository;
  env: NodeJS.ProcessEnv;
  service?: Omit<SetupServiceDeps, "commerce" | "marketplace" | "env">;
};

function recordOf(value: unknown): Record<string, unknown> | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function serviceDeps(deps: SetupHandlerDeps): SetupServiceDeps {
  return {
    commerce: deps.commerce(),
    marketplace: deps.marketplace(),
    env: deps.env,
    ...deps.service,
  };
}

function respond(result: CommerceResult<Record<string, unknown>>, request: Request, requestId?: string) {
  if (!result.ok) {
    return jsonFail(result.error, result.status, requestId, request);
  }
  return jsonOk(result.data, 200, requestId, request);
}

export async function getSetupRoute(deps: SetupHandlerDeps, request: Request, storeId: string) {
  const requestId = resolveRequestId(request);
  try {
    const user = await deps.requireSession(request);
    return respond(await getSetupStatus(serviceDeps(deps), user.id, storeId), request, requestId);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}

export async function postSetupRoute(deps: SetupHandlerDeps, request: Request, storeId: string) {
  const requestId = resolveRequestId(request);
  try {
    const user = await deps.requireSession(request);
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return jsonFail("İstek geçersiz.", 400, requestId, request);
    }
    const body = recordOf(payload);
    if (!body) {
      return jsonFail("İstek geçersiz.", 400, requestId, request);
    }
    const svc = serviceDeps(deps);
    const action = body.action;
    // scan ve activate pazaryerine gerçek GET atar; kullanıcı başına tavan
    // (kenar IP kovası matchEdgeRateLimit'te ayrıca uygulanır).
    if (action === "scan" || action === "activate") {
      const limited = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.commerceSetupScanUser, user.id);
      if (!limited.allowed) {
        return rateLimitedJsonResponse(limited, request);
      }
    }
    if (action === "scan") {
      return respond(
        await scanChannelSetup(svc, user.id, storeId, body.channel, body.credentials),
        request,
        requestId,
      );
    }
    if (action === "activate") {
      return respond(
        await activateChannelSetup(
          svc,
          user.id,
          storeId,
          body.channel,
          body.credentials,
          body.confirm,
        ),
        request,
        requestId,
      );
    }
    if (action === "pause") {
      return respond(await pauseChannelSetup(svc, user.id, storeId, body.channel), request, requestId);
    }
    if (action === "resume") {
      return respond(await resumeChannelSetup(svc, user.id, storeId, body.channel), request, requestId);
    }
    return jsonFail("Kurulum işlemi geçersiz.", 422, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
