import { handleStorefrontPosWebhook } from "@/lib/commerce/storefront-pos/webhook";
import { jsonFail, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";

/** Satıcı POS bildirimi. İmza satıcı secret/salt ile; platform merchant yok. */
export const auth = "webhook" as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const requestId = resolveRequestId(request);
  const { provider } = await context.params;
  const result = await handleStorefrontPosWebhook(provider, request, process.env);
  if (!result.ok) {
    return jsonFail(result.error, result.status, requestId, request);
  }
  return jsonOk(
    {
      orderId: result.orderId,
      status: result.status,
      replayed: result.replayed,
      stockMutated: result.stockMutated,
      platformWalletTouched: result.platformWalletTouched,
    },
    200,
    requestId,
    request,
  );
}
