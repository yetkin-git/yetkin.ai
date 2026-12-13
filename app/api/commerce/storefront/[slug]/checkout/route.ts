import { checkoutStorefrontBySlug } from "@/lib/commerce/storefront-pos/checkout";
import { hashIdempotencyPayload, settleHttpIdempotency } from "@/lib/kernel/http/idempotency";
import { readIdempotencyKey } from "@/lib/kernel/http/idempotency-key";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { createPrismaHttpIdempotencyStore } from "@/lib/kernel/http/prisma-idempotency-store";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { getPrisma } from "@/lib/kernel/db";

/** Kamu BYO-POS checkout. Platform cüzdanına tutar yazılmaz. */
export const auth = "public" as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const requestId = resolveRequestId(request);
  const limit = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.storefrontCheckoutIp);
  if (!limit.allowed) {
    return rateLimitedJsonResponse(limit, request);
  }
  try {
    const idempotency = readIdempotencyKey(request);
    if (!idempotency.ok) {
      return jsonFail(idempotency.error, 400, requestId, request);
    }
    const { slug } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonFail("İstek geçersiz.", 400, requestId, request);
    }

    const store = await getPrisma().commerceStore.findUnique({
      where: { slug },
      select: { ownerUserId: true },
    });
    const userId = store?.ownerUserId ?? `storefront:${slug}`;

    return await settleHttpIdempotency(
      {
        store: createPrismaHttpIdempotencyStore(),
        userId,
        route: `/api/commerce/storefront/${slug}/checkout`,
        key: idempotency.key,
        requestHash: hashIdempotencyPayload(body),
        requestId,
        request,
      },
      async () => {
        const result = await checkoutStorefrontBySlug(slug, body, request, idempotency.key);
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
