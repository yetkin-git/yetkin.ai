import {
  ackSupplierOrderForward,
  collectSupplierWebhookSecrets,
  parseSupplierWebhookAck,
  supplierWebhookAuthorized,
} from "@/lib/commerce/supplier/forward";
import { jsonFail, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { getPrisma } from "@/lib/kernel/db";

export const auth = "webhook" as const;

export async function POST(request: Request, context: { params: Promise<{ supplierId: string }> }) {
  const requestId = resolveRequestId(request);
  const { supplierId } = await context.params;
  if (!supplierId || supplierId.length > 64) {
    return jsonFail("Tedarikçi bulunamadı.", 404, requestId, request);
  }

  const raw = await request.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return jsonFail("İstek geçersiz.", 400, requestId, request);
  }

  const supplier = await getPrisma().supplierProfile.findFirst({
    where: { id: supplierId },
    select: { id: true, orderWebhookSeal: true },
  });
  if (!supplier) {
    return jsonFail("Tedarikçi bulunamadı.", 404, requestId, request);
  }

  const secrets = collectSupplierWebhookSecrets({
    supplierId: supplier.id,
    orderWebhookSeal: supplier.orderWebhookSeal,
    env: process.env,
  });
  if (!secrets.ok) {
    return jsonFail("Webhook sırrı yapılandırılmamış.", 401, requestId, request);
  }

  const signature =
    request.headers.get("x-supplier-signature") ??
    request.headers.get("x-signature") ??
    "";
  const presented =
    request.headers.get("x-supplier-secret") ?? request.headers.get("x-api-key") ?? "";
  if (!supplierWebhookAuthorized(secrets.secrets, raw, signature, presented)) {
    return jsonFail("İmza doğrulanamadı.", 401, requestId, request);
  }

  const ack = parseSupplierWebhookAck(parsed);
  if (!ack.ok) {
    return jsonFail(ack.error, 422, requestId, request);
  }

  const result = await ackSupplierOrderForward({
    supplierId: supplier.id,
    fulfillmentOrderId: ack.value.fulfillmentOrderId,
    externalAckRef: ack.value.externalAckRef,
    cargoTrackingCode: ack.value.cargoTrackingCode,
  });
  if (!result.ok) {
    return jsonFail(result.error, result.status, requestId, request);
  }
  return jsonOk({ forward: result.data.forward }, 200, requestId, request);
}
