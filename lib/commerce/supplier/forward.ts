/**
 * Sipariş iletim köprüsü — SupplierOrderForward kuyruk / gönder / ACK.
 * Para yok; yalnız iletim + kargo takip görünürlüğü.
 */

import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  CommerceCredentialSealError,
  openCommerceCredential,
  sealCommerceCredential,
} from "@/lib/commerce/credential-seal";
import { enforcePlanFeature } from "@/lib/commerce/plan-guard";
import { commerceFail, type CommerceResult } from "@/lib/commerce/types";
import { getPrisma } from "@/lib/kernel/db";

const MISSING_STORE = "Mağaza bulunamadı.";
const MISSING_ORDER = "Sipariş bulunamadı.";

export type SupplierForwardView = {
  id: string;
  storeId: string;
  supplierId: string;
  fulfillmentOrderId: string;
  linkId: string | null;
  status: "QUEUED" | "SENT" | "ACKED" | "FAILED";
  attemptCount: number;
  lastError: string;
  externalAckRef: string;
  cargoTrackingCode: string;
  sentAt: string | null;
  ackedAt: string | null;
  createdAt: string;
};

function forwardView(row: {
  id: string;
  storeId: string;
  supplierId: string;
  fulfillmentOrderId: string;
  linkId: string | null;
  status: SupplierForwardView["status"];
  attemptCount: number;
  lastError: string;
  externalAckRef: string;
  cargoTrackingCode: string;
  sentAt: Date | null;
  ackedAt: Date | null;
  createdAt: Date;
}): SupplierForwardView {
  return {
    id: row.id,
    storeId: row.storeId,
    supplierId: row.supplierId,
    fulfillmentOrderId: row.fulfillmentOrderId,
    linkId: row.linkId,
    status: row.status,
    attemptCount: row.attemptCount,
    lastError: row.lastError,
    externalAckRef: row.externalAckRef,
    cargoTrackingCode: row.cargoTrackingCode,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    ackedAt: row.ackedAt ? row.ackedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export function supplierWebhookSignature(secret: string, rawBody: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function sealSupplierOrderWebhookSecret(supplierId: string, plain: string): string {
  return sealCommerceCredential(plain, "apiSecret", supplierId, process.env, "OWN_STORE");
}

export function openSupplierOrderWebhookSecret(supplierId: string, seal: string): string {
  return openCommerceCredential(seal, "apiSecret", supplierId, process.env, "OWN_STORE");
}

/** Fail-closed: mühür veya env secret yoksa yetkisiz. */
export function collectSupplierWebhookSecrets(input: {
  supplierId: string;
  orderWebhookSeal: string;
  env: NodeJS.ProcessEnv;
}): { ok: true; secrets: string[] } | { ok: false; closed: boolean } {
  const secrets: string[] = [];
  if (input.orderWebhookSeal.startsWith("ccred1:")) {
    try {
      const opened = openSupplierOrderWebhookSecret(input.supplierId, input.orderWebhookSeal).trim();
      if (opened) {
        secrets.push(opened);
      }
    } catch (error) {
      if (!(error instanceof CommerceCredentialSealError)) {
        throw error;
      }
      if (/yok|32 bayt/.test(error.message)) {
        return { ok: false, closed: true };
      }
    }
  }
  const named = input.env.COMMERCE_SUPPLIER_WEBHOOK_SECRET?.trim() ?? "";
  if (named) {
    secrets.push(named);
  }
  if (secrets.length === 0) {
    return { ok: false, closed: true };
  }
  return { ok: true, secrets };
}

export function supplierWebhookAuthorized(
  secrets: readonly string[],
  rawBody: string,
  signatureHeader: string,
  secretHeader: string,
): boolean {
  const signature = signatureHeader.trim().toLowerCase();
  const presented = secretHeader.trim();
  if (!signature && !presented) {
    return false;
  }
  for (const secret of secrets) {
    if (!secret) {
      continue;
    }
    if (signature && safeEqual(supplierWebhookSignature(secret, rawBody), signature)) {
      return true;
    }
    if (presented && safeEqual(presented, secret)) {
      return true;
    }
  }
  return false;
}

type FulfillmentItemSnap = { sku: string; title: string; variant: string; quantity: number };

function readItems(value: unknown): FulfillmentItemSnap[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const rows: FulfillmentItemSnap[] = [];
  for (const item of value) {
    if (item == null || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }
    const row = item as Record<string, unknown>;
    const sku = typeof row.sku === "string" ? row.sku.trim() : "";
    const title = typeof row.title === "string" ? row.title.trim() : "";
    const variant = typeof row.variant === "string" ? row.variant.trim() : "";
    const quantity = typeof row.quantity === "number" && Number.isInteger(row.quantity) ? row.quantity : 0;
    if (sku && quantity > 0) {
      rows.push({ sku, title, variant, quantity });
    }
  }
  return rows;
}

async function insertForwardInbox(input: {
  storeId: string;
  body: string;
  externalRef: string;
  kind: "ORDER" | "STOCK_ALERT";
}) {
  await getPrisma().commerceInboxEntry.create({
    data: {
      id: randomUUID(),
      storeId: input.storeId,
      productId: null,
      channel: "OWN_STORE",
      kind: input.kind,
      externalRef: input.externalRef.slice(0, 64),
      customerLabel: "Tedarikçi iletimi",
      body: input.body.slice(0, 2_000),
      priority: input.kind === "STOCK_ALERT" ? 1 : 0,
      orderStatus: null,
    },
  });
}

/**
 * Fulfillment satırındaki SKU'lardan tedarikçi bağlı ürünleri bulur;
 * her tedarikçi için QUEUED forward oluşturur (tekil: fulfillment+supplier).
 * `onlyAuto: true` iken yalnız `AUTO_ON_ORDER` bağlantılar kuyruğa alınır
 * (MANUAL_ONE_CLICK tek tıkla buton yoluna bırakılır).
 */
export async function queueSupplierForwardsForFulfillment(input: {
  storeId: string;
  fulfillmentOrderId: string;
  itemsJson: unknown;
  customerName: string;
  shippingAddress: string;
  onlyAuto?: boolean;
}): Promise<SupplierForwardView[]> {
  const items = readItems(input.itemsJson);
  if (items.length === 0) {
    return [];
  }
  const skus = [...new Set(items.map((row) => row.sku))];
  const prisma = getPrisma();
  const products = await prisma.commerceProduct.findMany({
    where: {
      storeId: input.storeId,
      supplierLinkId: { not: null },
      source: "SUPPLIER_FEED",
      OR: [{ sku: { in: skus } }, { variants: { some: { sku: { in: skus } } } }],
    },
    select: {
      id: true,
      sku: true,
      supplierLinkId: true,
      supplierLink: {
        select: {
          id: true,
          supplierId: true,
          forwardMode: true,
          catalogItem: { select: { externalSku: true, title: true } },
        },
      },
      variants: { select: { sku: true } },
    },
  });

  const bySupplier = new Map<
    string,
    {
      linkId: string;
      forwardMode: "MANUAL_ONE_CLICK" | "AUTO_ON_ORDER";
      lines: Array<{ sku: string; externalSku: string; title: string; quantity: number }>;
    }
  >();

  for (const product of products) {
    const link = product.supplierLink;
    if (!link) {
      continue;
    }
    const productSkus = new Set([product.sku, ...product.variants.map((v) => v.sku)]);
    const matched = items.filter((item) => productSkus.has(item.sku));
    if (matched.length === 0) {
      continue;
    }
    const bucket = bySupplier.get(link.supplierId) ?? {
      linkId: link.id,
      forwardMode: link.forwardMode,
      lines: [],
    };
    for (const line of matched) {
      bucket.lines.push({
        sku: line.sku,
        externalSku: link.catalogItem?.externalSku ?? line.sku,
        title: link.catalogItem?.title ?? line.title,
        quantity: line.quantity,
      });
    }
    bySupplier.set(link.supplierId, bucket);
  }

  if (bySupplier.size > 0) {
    const storeModes = await prisma.storeSupplierLink.findMany({
      where: {
        storeId: input.storeId,
        supplierId: { in: [...bySupplier.keys()] },
        catalogItemId: null,
        status: { in: ["ACTIVE", "PENDING"] },
      },
      select: { supplierId: true, forwardMode: true },
    });
    for (const row of storeModes) {
      const bucket = bySupplier.get(row.supplierId);
      if (bucket) {
        bucket.forwardMode = row.forwardMode;
      }
    }
  }

  const created: SupplierForwardView[] = [];
  const now = new Date();
  for (const [supplierId, bucket] of bySupplier) {
    if (input.onlyAuto && bucket.forwardMode !== "AUTO_ON_ORDER") {
      continue;
    }
    const payload = {
      fulfillmentOrderId: input.fulfillmentOrderId,
      customerName: input.customerName,
      shippingAddress: input.shippingAddress,
      lines: bucket.lines,
    };
    const existing = await prisma.supplierOrderForward.findUnique({
      where: {
        fulfillmentOrderId_supplierId: {
          fulfillmentOrderId: input.fulfillmentOrderId,
          supplierId,
        },
      },
    });
    if (existing) {
      created.push(forwardView(existing));
      continue;
    }
    const row = await prisma.supplierOrderForward.create({
      data: {
        id: randomUUID(),
        storeId: input.storeId,
        supplierId,
        fulfillmentOrderId: input.fulfillmentOrderId,
        linkId: bucket.linkId,
        status: "QUEUED",
        payloadJson: JSON.stringify(payload),
        attemptCount: 0,
        lastError: "",
        externalAckRef: "",
        cargoTrackingCode: "",
        createdAt: now,
        updatedAt: now,
      },
    });
    created.push(forwardView(row));
  }
  return created;
}

async function deliverForward(row: {
  id: string;
  storeId: string;
  supplierId: string;
  payloadJson: string;
  attemptCount: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const prisma = getPrisma();
  const supplier = await prisma.supplierProfile.findFirst({
    where: { id: row.supplierId },
    select: {
      orderWebhookUrl: true,
      orderNotifyEmail: true,
      orderWebhookSeal: true,
      contactEmail: true,
    },
  });
  if (!supplier) {
    return { ok: false, error: "Tedarikçi bulunamadı." };
  }

  if (supplier.orderWebhookUrl) {
    try {
      let secret = "";
      if (supplier.orderWebhookSeal.startsWith("ccred1:")) {
        try {
          secret = openSupplierOrderWebhookSecret(row.supplierId, supplier.orderWebhookSeal);
        } catch {
          secret = "";
        }
      }
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };
      if (secret) {
        headers["x-supplier-signature"] = supplierWebhookSignature(secret, row.payloadJson);
      }
      const response = await fetch(supplier.orderWebhookUrl, {
        method: "POST",
        headers,
        body: row.payloadJson,
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) {
        return { ok: false, error: `Webhook ${response.status}` };
      }
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 200) : "Webhook hata";
      return { ok: false, error: message };
    }
  }

  if (supplier.orderNotifyEmail || supplier.contactEmail) {
    // E-posta sağlayıcısı yok; SENT kabul + inbox kaydı (görünür ileti).
    await insertForwardInbox({
      storeId: row.storeId,
      kind: "ORDER",
      externalRef: `fwd-mail:${row.id}`,
      body: `Tedarikçiye sipariş iletisi kuyruğa alındı (${supplier.orderNotifyEmail ?? supplier.contactEmail}).`,
    });
    return { ok: true };
  }

  return { ok: false, error: "Tedarikçi webhook veya e-posta tanımlı olmalı." };
}

/** QUEUED → SENT veya FAILED (+ inbox). */
export async function dispatchSupplierForward(forwardId: string): Promise<SupplierForwardView | null> {
  const prisma = getPrisma();
  const row = await prisma.supplierOrderForward.findFirst({ where: { id: forwardId } });
  if (!row || (row.status !== "QUEUED" && row.status !== "FAILED")) {
    return row ? forwardView(row) : null;
  }
  const attempt = row.attemptCount + 1;
  const delivered = await deliverForward(row);
  const now = new Date();
  if (delivered.ok) {
    const saved = await prisma.supplierOrderForward.update({
      where: { id: row.id },
      data: {
        status: "SENT",
        attemptCount: attempt,
        lastError: "",
        sentAt: now,
        updatedAt: now,
      },
    });
    return forwardView(saved);
  }
  const saved = await prisma.supplierOrderForward.update({
    where: { id: row.id },
    data: {
      status: "FAILED",
      attemptCount: attempt,
      lastError: delivered.error.slice(0, 500),
      updatedAt: now,
    },
  });
  await insertForwardInbox({
    storeId: row.storeId,
    kind: "STOCK_ALERT",
    externalRef: `fwd-fail:${row.id}:${attempt}`,
    body: `Tedarikçi sipariş iletimi başarısız: ${delivered.error}`,
  });
  return forwardView(saved);
}

/** Sipariş oluşunca AUTO_ON_ORDER bağlantıları kuyrukla ve anında ilet. */
export async function autoForwardSuppliersForFulfillment(input: {
  storeId: string;
  fulfillmentOrderId: string;
  itemsJson: unknown;
  customerName: string;
  shippingAddress: string;
}): Promise<SupplierForwardView[]> {
  const queued = await queueSupplierForwardsForFulfillment({
    ...input,
    onlyAuto: true,
  });
  const dispatched: SupplierForwardView[] = [];
  for (const forward of queued) {
    if (forward.status === "QUEUED" || forward.status === "FAILED") {
      const next = await dispatchSupplierForward(forward.id);
      if (next) {
        dispatched.push(next);
      }
    } else {
      dispatched.push(forward);
    }
  }
  return dispatched;
}

export async function forwardFulfillmentToSuppliers(
  userId: string,
  storeId: string,
  orderId: string,
): Promise<CommerceResult<{ forwards: SupplierForwardView[] }>> {
  const denied = await enforcePlanFeature(userId, storeId, "supplierBridge");
  if (denied) {
    return denied;
  }
  const store = await getPrisma().commerceStore.findFirst({
    where: { id: storeId, ownerUserId: userId },
    select: { id: true },
  });
  if (!store) {
    return commerceFail(404, MISSING_STORE);
  }
  const order = await getPrisma().commerceFulfillmentOrder.findFirst({
    where: { id: orderId, storeId },
  });
  if (!order) {
    return commerceFail(404, MISSING_ORDER);
  }
  const queued = await queueSupplierForwardsForFulfillment({
    storeId,
    fulfillmentOrderId: order.id,
    itemsJson: order.itemsJson,
    customerName: order.customerName,
    shippingAddress: order.shippingAddress,
  });
  if (queued.length === 0) {
    return commerceFail(422, "Bu siparişte tedarikçi bağlantılı ürün yok.");
  }
  const dispatched: SupplierForwardView[] = [];
  for (const forward of queued) {
    if (forward.status === "QUEUED" || forward.status === "FAILED") {
      const next = await dispatchSupplierForward(forward.id);
      if (next) {
        dispatched.push(next);
      }
    } else {
      dispatched.push(forward);
    }
  }
  return { ok: true, data: { forwards: dispatched } };
}

export function parseSupplierWebhookAck(raw: unknown):
  | {
      ok: true;
      value: {
        fulfillmentOrderId: string;
        externalAckRef: string;
        cargoTrackingCode: string;
      };
    }
  | { ok: false; error: string } {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "İstek geçersiz." };
  }
  const body = raw as Record<string, unknown>;
  const fulfillmentOrderId =
    typeof body.fulfillmentOrderId === "string"
      ? body.fulfillmentOrderId.trim()
      : typeof body.orderId === "string"
        ? body.orderId.trim()
        : "";
  if (!fulfillmentOrderId || fulfillmentOrderId.length > 64) {
    return { ok: false, error: "Sipariş kimliği zorunlu." };
  }
  const externalAckRef =
    typeof body.externalAckRef === "string"
      ? body.externalAckRef.trim().slice(0, 64)
      : typeof body.ackRef === "string"
        ? body.ackRef.trim().slice(0, 64)
        : "";
  const cargoTrackingCode =
    typeof body.cargoTrackingCode === "string" ? body.cargoTrackingCode.trim().slice(0, 64) : "";
  return { ok: true, value: { fulfillmentOrderId, externalAckRef, cargoTrackingCode } };
}

/** ACK: SENT/QUEUED → ACKED; kargo kodu fulfillment'a yazılır. */
export async function ackSupplierOrderForward(input: {
  supplierId: string;
  fulfillmentOrderId: string;
  externalAckRef: string;
  cargoTrackingCode: string;
}): Promise<CommerceResult<{ forward: SupplierForwardView }>> {
  const prisma = getPrisma();
  const forward = await prisma.supplierOrderForward.findUnique({
    where: {
      fulfillmentOrderId_supplierId: {
        fulfillmentOrderId: input.fulfillmentOrderId,
        supplierId: input.supplierId,
      },
    },
  });
  if (!forward) {
    return commerceFail(404, "İleti kaydı bulunamadı.");
  }
  const now = new Date();
  const tracking = input.cargoTrackingCode || forward.cargoTrackingCode;
  const saved = await prisma.supplierOrderForward.update({
    where: { id: forward.id },
    data: {
      status: "ACKED",
      externalAckRef: input.externalAckRef || forward.externalAckRef,
      cargoTrackingCode: tracking,
      ackedAt: now,
      updatedAt: now,
    },
  });
  if (tracking) {
    await prisma.commerceFulfillmentOrder.update({
      where: { id: forward.fulfillmentOrderId },
      data: { cargoTrackingCode: tracking },
    });
  }
  return { ok: true, data: { forward: forwardView(saved) } };
}
