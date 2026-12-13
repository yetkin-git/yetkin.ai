/**
 * Pixel + kupon HTTP kompozisyonu. Yazmalar Idempotency-Key ister.
 */

import { requireProvisionedCitizen } from "@/lib/kernel/auth/require-provisioned-citizen";
import type { SessionUser } from "@/lib/kernel/auth/ids";
import { hashIdempotencyPayload, settleHttpIdempotency, type HttpIdempotencyStore } from "@/lib/kernel/http/idempotency";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { requireRailV1IdempotencyKey } from "@/lib/kernel/http/v1-runtime-shield";
import {
  createStoreCoupon,
  deleteStoreCoupon,
  getStorePixels,
  listStoreCoupons,
  patchStoreCoupon,
  patchStorePixels,
} from "@/lib/commerce/storefront-growth-service";
import type { CommerceResult } from "@/lib/commerce/types";

export type StorefrontGrowthHandlerDeps = {
  requireSession: (request?: Request) => Promise<SessionUser>;
  idempotency: () => HttpIdempotencyStore;
  provisionCitizen?: (user: SessionUser) => Promise<SessionUser>;
};

async function readBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
  try {
    const value: unknown = await request.json();
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: "İstek geçersiz." };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, error: "İstek geçersiz." };
  }
}

function fromResult(result: CommerceResult<Record<string, unknown>>, request: Request, requestId?: string) {
  if (!result.ok) {
    return jsonFail(result.error, result.status, requestId, request);
  }
  return jsonOk(result.data, 200, requestId, request);
}

async function withSession(
  deps: StorefrontGrowthHandlerDeps,
  request: Request,
  run: (user: SessionUser) => Promise<CommerceResult<Record<string, unknown>>>,
) {
  const requestId = resolveRequestId(request);
  try {
    const user = await deps.requireSession(request);
    return fromResult(await run(user), request, requestId);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}

async function withWrite(
  deps: StorefrontGrowthHandlerDeps,
  request: Request,
  route: string,
  run: (user: SessionUser, body: unknown) => Promise<CommerceResult<Record<string, unknown>>>,
) {
  const requestId = resolveRequestId(request);
  try {
    const user = await deps.requireSession(request);
    const idempotency = requireRailV1IdempotencyKey(request, requestId);
    if (!idempotency.ok) {
      return idempotency.response;
    }
    const body = await readBody(request);
    if (!body.ok) {
      return jsonFail(body.error, 400, requestId, request);
    }
    await (deps.provisionCitizen ?? requireProvisionedCitizen)(user);
    return await settleHttpIdempotency(
      {
        store: deps.idempotency(),
        userId: user.id,
        route,
        key: idempotency.key,
        requestHash: hashIdempotencyPayload(body.value),
        requestId,
        request,
      },
      async () => {
        const result = await run(user, body.value);
        if (!result.ok) {
          return { status: result.status, body: { error: result.error } };
        }
        return { status: 200, body: result.data };
      },
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}

async function withDelete(
  deps: StorefrontGrowthHandlerDeps,
  request: Request,
  route: string,
  run: (user: SessionUser) => Promise<CommerceResult<Record<string, unknown>>>,
) {
  const requestId = resolveRequestId(request);
  try {
    const user = await deps.requireSession(request);
    const idempotency = requireRailV1IdempotencyKey(request, requestId);
    if (!idempotency.ok) {
      return idempotency.response;
    }
    await (deps.provisionCitizen ?? requireProvisionedCitizen)(user);
    return await settleHttpIdempotency(
      {
        store: deps.idempotency(),
        userId: user.id,
        route,
        key: idempotency.key,
        requestHash: hashIdempotencyPayload({ route }),
        requestId,
        request,
      },
      async () => {
        const result = await run(user);
        if (!result.ok) {
          return { status: result.status, body: { error: result.error } };
        }
        return { status: 200, body: result.data };
      },
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}

export function getPixels(deps: StorefrontGrowthHandlerDeps, request: Request, storeId: string) {
  return withSession(deps, request, (user) => getStorePixels(user.id, storeId));
}

export function patchPixels(deps: StorefrontGrowthHandlerDeps, request: Request, storeId: string) {
  return withWrite(deps, request, `/api/commerce/stores/${storeId}/pixels`, (user, body) =>
    patchStorePixels(user.id, storeId, body),
  );
}

export function getCoupons(deps: StorefrontGrowthHandlerDeps, request: Request, storeId: string) {
  return withSession(deps, request, (user) => listStoreCoupons(user.id, storeId));
}

export function postCoupon(deps: StorefrontGrowthHandlerDeps, request: Request, storeId: string) {
  return withWrite(deps, request, `/api/commerce/stores/${storeId}/coupons`, (user, body) =>
    createStoreCoupon(user.id, storeId, body),
  );
}

export function patchCoupon(
  deps: StorefrontGrowthHandlerDeps,
  request: Request,
  storeId: string,
  couponId: string,
) {
  return withWrite(deps, request, `/api/commerce/stores/${storeId}/coupons/${couponId}`, (user, body) =>
    patchStoreCoupon(user.id, storeId, couponId, body),
  );
}

export function deleteCoupon(
  deps: StorefrontGrowthHandlerDeps,
  request: Request,
  storeId: string,
  couponId: string,
) {
  return withDelete(deps, request, `/api/commerce/stores/${storeId}/coupons/${couponId}`, (user) =>
    deleteStoreCoupon(user.id, storeId, couponId),
  );
}
