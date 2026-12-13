/**
 * Tedarik köprüsü HTTP kompozisyonu. Yazmalar Idempotency-Key ister.
 */

import { requireProvisionedCitizen } from "@/lib/kernel/auth/require-provisioned-citizen";
import type { SessionUser } from "@/lib/kernel/auth/ids";
import { hashIdempotencyPayload, settleHttpIdempotency, type HttpIdempotencyStore } from "@/lib/kernel/http/idempotency";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { requireRailV1IdempotencyKey } from "@/lib/kernel/http/v1-runtime-shield";
import { forwardFulfillmentToSuppliers } from "@/lib/commerce/supplier/forward";
import {
  createSupplierProfile,
  getSupplierProfile,
  importSupplierCatalogItem,
  linkStoreSupplier,
  listPublicSupplierDirectory,
  listStoreSupplierCatalog,
  listSupplierCatalog,
  listSupplierProfiles,
  patchStoreSupplierLink,
  patchSupplierProfile,
  syncSupplierFeed,
  uploadSupplierFeed,
} from "@/lib/commerce/supplier/service";
import { syncSupplierStockMirror } from "@/lib/commerce/supplier/stock-mirror";
import type { CommerceResult } from "@/lib/commerce/types";

export type SupplierHandlerDeps = {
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
  deps: SupplierHandlerDeps,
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
  deps: SupplierHandlerDeps,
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

export function getSuppliers(deps: SupplierHandlerDeps, request: Request) {
  return withSession(deps, request, (user) => listSupplierProfiles(user.id));
}

export function getSupplierDirectory(deps: SupplierHandlerDeps, request: Request) {
  return withSession(deps, request, () => listPublicSupplierDirectory());
}

export function postSupplier(deps: SupplierHandlerDeps, request: Request) {
  return withWrite(deps, request, "/api/commerce/suppliers", (user, body) =>
    createSupplierProfile(user.id, body),
  );
}

export function getSupplier(deps: SupplierHandlerDeps, request: Request, supplierId: string) {
  return withSession(deps, request, (user) => getSupplierProfile(user.id, supplierId));
}

export function patchSupplier(deps: SupplierHandlerDeps, request: Request, supplierId: string) {
  return withSession(deps, request, async (user) => {
    const body = await readBody(request);
    if (!body.ok) {
      return { ok: false, status: 400, error: body.error };
    }
    return patchSupplierProfile(user.id, supplierId, body.value);
  });
}

export function postSupplierFeedSync(deps: SupplierHandlerDeps, request: Request, supplierId: string) {
  return withWrite(deps, request, `/api/commerce/suppliers/${supplierId}/feed/sync`, (user, body) =>
    syncSupplierFeed(user.id, supplierId, body),
  );
}

export function postSupplierFeedUpload(deps: SupplierHandlerDeps, request: Request, supplierId: string) {
  return withWrite(deps, request, `/api/commerce/suppliers/${supplierId}/feed/upload`, (user, body) =>
    uploadSupplierFeed(user.id, supplierId, body),
  );
}

export function getSupplierCatalog(deps: SupplierHandlerDeps, request: Request, supplierId: string) {
  return withSession(deps, request, (user) => {
    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor") ?? undefined;
    const limitRaw = url.searchParams.get("limit");
    const limit = limitRaw && /^\d+$/.test(limitRaw) ? Number(limitRaw) : undefined;
    return listSupplierCatalog(user.id, supplierId, { cursor, limit });
  });
}

export function postStoreSupplierLink(deps: SupplierHandlerDeps, request: Request, storeId: string) {
  return withWrite(deps, request, `/api/commerce/stores/${storeId}/suppliers/link`, (user, body) =>
    linkStoreSupplier(user.id, storeId, body),
  );
}

export function patchStoreSupplierLinkHandler(
  deps: SupplierHandlerDeps,
  request: Request,
  storeId: string,
  linkId: string,
) {
  return withWrite(
    deps,
    request,
    `/api/commerce/stores/${storeId}/suppliers/${linkId}`,
    (user, body) => patchStoreSupplierLink(user.id, storeId, linkId, body),
  );
}

export function getStoreSupplierCatalog(deps: SupplierHandlerDeps, request: Request, storeId: string) {
  return withSession(deps, request, (user) => listStoreSupplierCatalog(user.id, storeId));
}

export function postStoreSupplierImport(deps: SupplierHandlerDeps, request: Request, storeId: string) {
  return withWrite(deps, request, `/api/commerce/stores/${storeId}/suppliers/import`, (user, body) =>
    importSupplierCatalogItem(user.id, storeId, body),
  );
}

export function postStoreSupplierStockSync(deps: SupplierHandlerDeps, request: Request, storeId: string) {
  return withWrite(deps, request, `/api/commerce/stores/${storeId}/suppliers/stock-sync`, (user, body) =>
    syncSupplierStockMirror(user.id, storeId, body),
  );
}

export function postOrderForwardSupplier(
  deps: SupplierHandlerDeps,
  request: Request,
  storeId: string,
  orderId: string,
) {
  return withWrite(
    deps,
    request,
    `/api/commerce/stores/${storeId}/orders/${orderId}/forward-supplier`,
    (user) => forwardFulfillmentToSuppliers(user.id, storeId, orderId),
  );
}
