/**
 * BYO-POS webhook. İmza satıcı secret/salt ile fail-closed doğrulanır.
 * CLEARED → fulfillment PREPARED + stok düşümü + opsiyonel SupplierOrderForward.
 * Platform lisans köprüsü, cüzdan ve abonelik ödeme yollarına tutar yazılmaz.
 */

import "server-only";

import { CommerceCredentialSealError } from "@/lib/commerce/credential-seal";
import { commitChannelOrderPrisma } from "@/lib/commerce/channel-stock-prisma";
import { planFulfillmentStatus } from "@/lib/commerce/fulfillment-rules";
import { readFulfillmentItems } from "@/lib/commerce/fulfillment-rules";
import {
  openStorePosCredential,
  isStorePosProvider,
  type StorePosProvider,
} from "@/lib/commerce/storefront-pos/seal";
import {
  parseSellerPaytrWebhook,
  verifySellerPaytrWebhookHash,
} from "@/lib/commerce/storefront-pos/paytr-merchant";
import { verifySellerIyzicoWebhook } from "@/lib/commerce/storefront-pos/iyzico-merchant";
import { autoForwardSuppliersForFulfillment } from "@/lib/commerce/supplier/forward";
import { getPrisma } from "@/lib/kernel/db";
import { logEvent } from "@/lib/kernel/observability/log";

export type StorefrontPosWebhookResult =
  | {
      ok: true;
      replayed: boolean;
      orderId: string;
      status: string;
      stockMutated: boolean;
      platformWalletTouched: false;
    }
  | { ok: false; status: number; error: string };

function providerFromSlug(slug: string): StorePosProvider | null {
  const upper = slug.trim().toUpperCase();
  if (isStorePosProvider(upper)) {
    return upper;
  }
  if (upper === "PAYTR" || upper === "IYZICO") {
    return upper;
  }
  return null;
}

async function findOrderByExternal(externalOrderNo: string) {
  return getPrisma().commerceFulfillmentOrder.findFirst({
    where: { channel: "OWN_STORE", externalOrderNo },
    select: {
      id: true,
      storeId: true,
      status: true,
      totalMinor: true,
      externalOrderNo: true,
      customerName: true,
      shippingAddress: true,
      itemsJson: true,
      store: { select: { ownerUserId: true } },
    },
  });
}

async function clearFulfillmentAndStock(input: {
  order: NonNullable<Awaited<ReturnType<typeof findOrderByExternal>>>;
  totalAmountMinor: number | null;
}): Promise<StorefrontPosWebhookResult> {
  const { order } = input;
  if (order.status === "PREPARED" || order.status === "SHIPPED" || order.status === "DELIVERED") {
    return {
      ok: true,
      replayed: true,
      orderId: order.id,
      status: order.status,
      stockMutated: false,
      platformWalletTouched: false,
    };
  }
  if (order.status !== "NEW") {
    return { ok: false, status: 409, error: "Sipariş durumu işlenemez." };
  }
  if (
    input.totalAmountMinor != null &&
    Number.isInteger(input.totalAmountMinor) &&
    input.totalAmountMinor !== order.totalMinor
  ) {
    return { ok: false, status: 422, error: "Ödeme tutarı sipariş ile eşleşmiyor." };
  }

  const planned = planFulfillmentStatus({
    from: "NEW",
    to: "PREPARED",
    now: new Date(),
    labelPrintedAt: null,
    shippedAt: null,
    cargoTrackingCode: "",
  });
  if (!planned.ok) {
    return { ok: false, status: 422, error: planned.error };
  }

  const items = readFulfillmentItems(order.itemsJson);
  const prisma = getPrisma();
  await prisma.commerceFulfillmentOrder.update({
    where: { id: order.id },
    data: {
      status: "PREPARED",
      labelPrintedAt: planned.labelPrintedAt,
    },
  });

  let stockMutated = false;
  for (const item of items) {
    // Satır başına tekil anahtar: kanal webhook anahtarı sipariş+olay düzeyinde tek satırdır.
    const committed = await commitChannelOrderPrisma({
      storeId: order.storeId,
      actorUserId: order.store.ownerUserId,
      sku: item.sku,
      channel: "OWN_STORE",
      eventType: "ORDER_CREATED",
      quantity: item.quantity,
      externalOrderId: `${order.externalOrderNo}:${item.sku}`.slice(0, 64),
      customerLabel: order.customerName || "Vitrin siparişi",
      barcode: null,
    });
    if (committed.ok && !committed.replayed) {
      stockMutated = true;
    }
  }

  try {
    void autoForwardSuppliersForFulfillment({
      storeId: order.storeId,
      fulfillmentOrderId: order.id,
      itemsJson: order.itemsJson,
      customerName: order.customerName,
      shippingAddress: order.shippingAddress,
    }).catch((error) => {
      logEvent({
        level: "warn",
        event: "commerce.storefront_pos.forward",
        reason: "auto_forward_failed",
        errorName: error instanceof Error ? error.name : "Error",
      });
    });
  } catch (error) {
    logEvent({
      level: "warn",
      event: "commerce.storefront_pos.forward",
      reason: "queue_failed",
      errorName: error instanceof Error ? error.name : "Error",
    });
  }

  return {
    ok: true,
    replayed: false,
    orderId: order.id,
    status: "PREPARED",
    stockMutated,
    platformWalletTouched: false,
  };
}

export async function handleStorefrontPosWebhook(
  providerSlug: string,
  request: Request,
  env: NodeJS.ProcessEnv = process.env,
): Promise<StorefrontPosWebhookResult> {
  const provider = providerFromSlug(providerSlug);
  if (!provider) {
    return { ok: false, status: 404, error: "Sağlayıcı geçersiz." };
  }

  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return { ok: false, status: 400, error: "İstek geçersiz." };
  }
  if (raw.length < 2 || raw.length > 50_000) {
    return { ok: false, status: 400, error: "İstek geçersiz." };
  }

  if (provider === "PAYTR") {
    const payload = parseSellerPaytrWebhook(raw);
    if (!payload.merchantOid || !payload.hash || !payload.status || !payload.totalAmount) {
      return { ok: false, status: 400, error: "Bildirim gövdesi eksik." };
    }
    const order = await findOrderByExternal(payload.merchantOid);
    if (!order) {
      return { ok: false, status: 404, error: "Sipariş bulunamadı." };
    }
    const pos = await getPrisma().commerceStorePosCredential.findUnique({
      where: { storeId: order.storeId },
    });
    if (!pos || pos.provider !== "PAYTR") {
      return { ok: false, status: 401, error: "Yetkisiz." };
    }
    let opened;
    try {
      opened = openStorePosCredential(order.storeId, "PAYTR", pos, env);
    } catch (error) {
      if (error instanceof CommerceCredentialSealError) {
        return { ok: false, status: 503, error: "Kimlik kasası kapalı." };
      }
      throw error;
    }
    if (!verifySellerPaytrWebhookHash(payload, { merchantKey: opened.apiKey, merchantSalt: opened.salt })) {
      return { ok: false, status: 401, error: "İmza doğrulanamadı." };
    }
    if (payload.status !== "success") {
      return {
        ok: true,
        replayed: true,
        orderId: order.id,
        status: order.status,
        stockMutated: false,
        platformWalletTouched: false,
      };
    }
    const totalAmountMinor = Number.parseInt(payload.totalAmount, 10);
    return clearFulfillmentAndStock({
      order,
      totalAmountMinor: Number.isInteger(totalAmountMinor) ? totalAmountMinor : null,
    });
  }

  // IYZICO
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    // form-urlencoded token=...
    const params = new URLSearchParams(raw);
    parsed = {
      token: params.get("token") ?? "",
      conversationId: params.get("conversationId") ?? params.get("conversation_id") ?? "",
      paymentStatus: params.get("paymentStatus") ?? params.get("status") ?? "",
    };
  }
  if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: "İstek geçersiz." };
  }
  const body = parsed as Record<string, unknown>;
  const conversationId =
    (typeof body.conversationId === "string" && body.conversationId) ||
    (typeof body.merchantOid === "string" && body.merchantOid) ||
    (typeof body.basketId === "string" && body.basketId) ||
    "";
  const token = typeof body.token === "string" ? body.token : "";
  const paymentStatus = String(body.paymentStatus ?? body.status ?? "").toLowerCase();
  if (!conversationId) {
    return { ok: false, status: 400, error: "Sipariş kimliği eksik." };
  }

  const order = await findOrderByExternal(conversationId);
  if (!order) {
    return { ok: false, status: 404, error: "Sipariş bulunamadı." };
  }
  const pos = await getPrisma().commerceStorePosCredential.findUnique({
    where: { storeId: order.storeId },
  });
  if (!pos || pos.provider !== "IYZICO") {
    return { ok: false, status: 401, error: "Yetkisiz." };
  }
  let opened;
  try {
    opened = openStorePosCredential(order.storeId, "IYZICO", pos, env);
  } catch (error) {
    if (error instanceof CommerceCredentialSealError) {
      return { ok: false, status: 503, error: "Kimlik kasası kapalı." };
    }
    throw error;
  }
  const signature =
    request.headers.get("x-iyzico-signature") ??
    request.headers.get("x-signature") ??
    request.headers.get("x-commerce-signature") ??
    "";
  if (
    !verifySellerIyzicoWebhook({
      secretKey: opened.apiSecret,
      rawBody: raw,
      signatureHeader: signature,
      token,
    })
  ) {
    return { ok: false, status: 401, error: "İmza doğrulanamadı." };
  }
  const success =
    paymentStatus === "success" ||
    String(body.status ?? "").toUpperCase() === "SUCCESS" ||
    String(body.paymentStatus ?? "").toUpperCase() === "SUCCESS";
  if (!success) {
    return {
      ok: true,
      replayed: true,
      orderId: order.id,
      status: order.status,
      stockMutated: false,
      platformWalletTouched: false,
    };
  }
  const paid =
    typeof body.paidPrice === "string"
      ? Math.round(Number.parseFloat(body.paidPrice) * 100)
      : typeof body.totalAmount === "string"
        ? Number.parseInt(body.totalAmount, 10)
        : null;
  return clearFulfillmentAndStock({
    order,
    totalAmountMinor: paid != null && Number.isInteger(paid) ? paid : null,
  });
}
