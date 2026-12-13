import { quoteStorefrontBySlug } from "@/lib/commerce/storefront-growth-service";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";

/** Kamu kupon fiyat önizlemesi. Stok düşmez. */
export const auth = "public" as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const requestId = resolveRequestId(request);
  const limit = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.storefrontQuoteIp);
  if (!limit.allowed) {
    return rateLimitedJsonResponse(limit, request);
  }
  try {
    const { slug } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonFail("İstek geçersiz.", 400, requestId, request);
    }
    const result = await quoteStorefrontBySlug(slug, body);
    if (!result.ok) {
      return jsonFail(result.error, result.status, requestId, request);
    }
    return jsonOk(result.data, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
