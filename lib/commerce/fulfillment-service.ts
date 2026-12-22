/**
 * Sipariş masası — sahiplik `owner_user_id` ile. Stok defterine yazılmaz.
 */

import "server-only";

import { randomUUID } from "node:crypto";
import {
  buildPickList,
  fulfillmentChannelLabel,
  fulfillmentStatusLabel,
  isStaleUnpaidStorefrontOrder,
  isUnpaidStorefrontOrder,
  parseLabelSettings,
  planFulfillmentStatus,
  queueCargoNotice,
  readFulfillmentItems,
  slaDeadline,
  type FulfillmentChannel,
  type FulfillmentDraft,
  type FulfillmentStatus,
} from "@/lib/commerce/fulfillment-rules";
import { enforcePlanFeature } from "@/lib/commerce/plan-guard";
import { commerceFail, type CommerceResult } from "@/lib/commerce/types";
import { formatTryMinor } from "@/lib/commerce/storefront";
import { getPrisma } from "@/lib/kernel/db";

const MISSING = "Mağaza bulunamadı.";

function orderJson(row: {
  id: string;
  storeId: string;
  channel: FulfillmentChannel;
  externalOrderNo: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  cargoCompany: string;
  cargoTrackingCode: string;
  itemsJson: unknown;
  totalMinor: number;
  status: FulfillmentStatus;
  labelPrintedAt: Date | null;
  shippedAt: Date | null;
  slaDeadlineAt: Date | null;
  createdAt: Date;
}) {
  const items = readFulfillmentItems(row.itemsJson);
  return {
    id: row.id,
    storeId: row.storeId,
    channel: row.channel,
    channelLabel: fulfillmentChannelLabel(row.channel),
    externalOrderNo: row.externalOrderNo,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    shippingAddress: row.shippingAddress,
    cargoCompany: row.cargoCompany,
    cargoTrackingCode: row.cargoTrackingCode,
    items,
    totalMinor: row.totalMinor,
    totalLabel: formatTryMinor(row.totalMinor),
    status: row.status,
    statusLabel: fulfillmentStatusLabel(row.status),
    labelPrintedAt: row.labelPrintedAt ? row.labelPrintedAt.toISOString() : null,
    shippedAt: row.shippedAt ? row.shippedAt.toISOString() : null,
    slaDeadlineAt: row.slaDeadlineAt ? row.slaDeadlineAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    paymentPending: isUnpaidStorefrontOrder(row.channel, row.status),
    paymentStale: isStaleUnpaidStorefrontOrder({
      channel: row.channel,
      status: row.status,
      createdAt: row.createdAt,
    }),
  };
}

async function ownedStore(userId: string, storeId: string) {
  return getPrisma().commerceStore.findFirst({
    where: { id: storeId, ownerUserId: userId },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      senderTitle: true,
      senderPhone: true,
      senderAddress: true,
      planCode: true,
    },
  });
}

/** Çekim ve webhook aynı siparişi ikinci kez `NEW` yapmaz. İptal, hazırlanmamış siparişi kapatır. */
export async function upsertFulfillmentDraft(draft: FulfillmentDraft): Promise<void> {
  if (!draft.externalOrderNo || draft.items.length === 0) {
    return;
  }
  const prisma = getPrisma();
  const existing = await prisma.commerceFulfillmentOrder.findUnique({
    where: {
      storeId_channel_externalOrderNo: {
        storeId: draft.storeId,
        channel: draft.channel,
        externalOrderNo: draft.externalOrderNo,
      },
    },
    select: { id: true, status: true },
  });
  if (!existing) {
    const createdId = randomUUID();
    await prisma.commerceFulfillmentOrder.create({
      data: {
        id: createdId,
        storeId: draft.storeId,
        channel: draft.channel,
        externalOrderNo: draft.externalOrderNo,
        customerName: draft.customerName,
        customerPhone: draft.customerPhone,
        shippingAddress: draft.shippingAddress,
        cargoCompany: draft.cargoCompany,
        cargoTrackingCode: draft.cargoTrackingCode,
        itemsJson: draft.items,
        totalMinor: draft.totalMinor,
        status: draft.status,
        slaDeadlineAt: slaDeadline(draft.now),
      },
    });
    if (draft.status === "NEW") {
      try {
        const { autoForwardSuppliersForFulfillment } = await import(
          "@/lib/commerce/supplier/forward"
        );
        await autoForwardSuppliersForFulfillment({
          storeId: draft.storeId,
          fulfillmentOrderId: createdId,
          itemsJson: draft.items,
          customerName: draft.customerName,
          shippingAddress: draft.shippingAddress,
        });
      } catch {
        // İleti kuyruğu başarısız olsa da sipariş kaydı düşmez.
      }
    }
    return;
  }
  if (draft.status === "CANCELED" && (existing.status === "NEW" || existing.status === "PREPARED")) {
    await prisma.commerceFulfillmentOrder.update({
      where: { id: existing.id },
      data: { status: "CANCELED" },
    });
  }
}

export async function recordFulfillmentQuiet(draft: FulfillmentDraft): Promise<void> {
  try {
    await upsertFulfillmentDraft(draft);
  } catch {
    // Masa yazılamazsa stok çekimi düşmez.
  }
}

export async function listFulfillmentOrders(
  userId: string,
  storeId: string,
  status: FulfillmentStatus | null,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const rows = await getPrisma().commerceFulfillmentOrder.findMany({
    where: { storeId, ...(status ? { status } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const prisma = getPrisma();
  const forwards = await prisma.supplierOrderForward.findMany({
    where: { storeId, fulfillmentOrderId: { in: rows.map((row) => row.id) } },
    select: {
      fulfillmentOrderId: true,
      status: true,
      cargoTrackingCode: true,
      supplierId: true,
    },
  });
  const forwardByOrder = new Map<string, (typeof forwards)[number]>();
  for (const forward of forwards) {
    const prior = forwardByOrder.get(forward.fulfillmentOrderId);
    if (!prior || prior.status === "FAILED") {
      forwardByOrder.set(forward.fulfillmentOrderId, forward);
    }
  }
  const allSkus = new Set<string>();
  for (const row of rows) {
    for (const item of readFulfillmentItems(row.itemsJson)) {
      if (item.sku) {
        allSkus.add(item.sku);
      }
    }
  }
  const linkedSkus = new Set<string>();
  const skuForwardMode = new Map<string, "MANUAL_ONE_CLICK" | "AUTO_ON_ORDER">();
  if (allSkus.size > 0) {
    const linkedProducts = await prisma.commerceProduct.findMany({
      where: {
        storeId,
        supplierLinkId: { not: null },
        source: "SUPPLIER_FEED",
        OR: [{ sku: { in: [...allSkus] } }, { variants: { some: { sku: { in: [...allSkus] } } } }],
      },
      select: {
        sku: true,
        variants: { select: { sku: true } },
        supplierLink: { select: { supplierId: true, forwardMode: true } },
      },
    });
    const supplierIds = [
      ...new Set(
        linkedProducts
          .map((product) => product.supplierLink?.supplierId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const storeModes = supplierIds.length
      ? await prisma.storeSupplierLink.findMany({
          where: {
            storeId,
            supplierId: { in: supplierIds },
            catalogItemId: null,
            status: { in: ["ACTIVE", "PENDING"] },
          },
          select: { supplierId: true, forwardMode: true },
        })
      : [];
    const modeBySupplier = new Map(storeModes.map((row) => [row.supplierId, row.forwardMode]));
    for (const product of linkedProducts) {
      const mode =
        (product.supplierLink
          ? modeBySupplier.get(product.supplierLink.supplierId) ?? product.supplierLink.forwardMode
          : null) ?? "MANUAL_ONE_CLICK";
      linkedSkus.add(product.sku);
      skuForwardMode.set(product.sku, mode);
      for (const variant of product.variants) {
        linkedSkus.add(variant.sku);
        skuForwardMode.set(variant.sku, mode);
      }
    }
  }
  const orders = rows.map((row) => {
    const base = orderJson(row);
    const forward = forwardByOrder.get(row.id);
    const items = readFulfillmentItems(row.itemsJson);
    const supplierLinked =
      Boolean(forward) || items.some((item) => linkedSkus.has(item.sku));
    const linkedModes = items
      .map((item) => skuForwardMode.get(item.sku))
      .filter((mode): mode is "MANUAL_ONE_CLICK" | "AUTO_ON_ORDER" => Boolean(mode));
    const supplierForwardMode = linkedModes.includes("AUTO_ON_ORDER")
      ? "AUTO_ON_ORDER"
      : linkedModes.includes("MANUAL_ONE_CLICK")
        ? "MANUAL_ONE_CLICK"
        : null;
    return {
      ...base,
      supplierLinked,
      supplierForwardMode,
      supplierForwardStatus: forward?.status ?? null,
      supplierCargoTrackingCode: forward?.cargoTrackingCode || row.cargoTrackingCode || "",
    };
  });
  return {
    ok: true,
    data: {
      orders,
      // Ödeme onayı gelmemiş vitrin siparişi depoya düşmez; webhook PREPARED'a çekince girer.
      pickList: buildPickList(orders.filter((order) => !order.paymentPending)),
      label: {
        storeName: store.name,
        logoUrl: store.logoUrl,
        senderTitle: store.senderTitle ?? store.name,
        senderPhone: store.senderPhone ?? "",
        senderAddress: store.senderAddress ?? "",
      },
    },
  };
}

export async function patchFulfillmentStatus(
  userId: string,
  storeId: string,
  orderId: string,
  raw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "İstek geçersiz.");
  }
  const body = raw as Record<string, unknown>;
  const next = body.status;
  if (next !== "PREPARED" && next !== "SHIPPED" && next !== "DELIVERED" && next !== "CANCELED") {
    return commerceFail(422, "Durum geçersiz.");
  }
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const prisma = getPrisma();
  const row = await prisma.commerceFulfillmentOrder.findFirst({
    where: { id: orderId, storeId },
  });
  if (!row) {
    return commerceFail(404, "Sipariş bulunamadı.");
  }
  // Ödeme onayı gelmeden vitrin siparişi hazırlanmış sayılmaz; webhook NEW→PREPARED
  // akışını bozmadan el ile ilerletmeyi kapatırız (yoksa stok düşümü atlanır).
  if (next === "PREPARED" && isUnpaidStorefrontOrder(row.channel, row.status)) {
    return commerceFail(422, "Ödeme onayı bekleyen vitrin siparişi hazırlanamaz.");
  }
  const tracking =
    typeof body.cargoTrackingCode === "string" ? body.cargoTrackingCode.trim().slice(0, 64) : row.cargoTrackingCode;
  const cargoCompany =
    typeof body.cargoCompany === "string" && body.cargoCompany.trim()
      ? body.cargoCompany.trim().slice(0, 40)
      : row.cargoCompany;
  const now = new Date();
  const planned = planFulfillmentStatus({
    from: row.status,
    to: next,
    cargoTrackingCode: tracking,
    now,
    labelPrintedAt: row.labelPrintedAt,
    shippedAt: row.shippedAt,
  });
  if (!planned.ok) {
    return commerceFail(422, planned.error);
  }
  const saved = await prisma.commerceFulfillmentOrder.update({
    where: { id: row.id },
    data: {
      status: next,
      cargoTrackingCode: tracking,
      cargoCompany,
      labelPrintedAt: planned.labelPrintedAt,
      shippedAt: planned.shippedAt,
    },
  });
  const notice = next === "SHIPPED" ? queueCargoNotice(saved.channel, saved.cargoTrackingCode) : null;
  return {
    ok: true,
    data: {
      order: orderJson(saved),
      ...(notice ? { cargoNotice: notice } : {}),
    },
  };
}

export async function bulkPrepareLabels(
  userId: string,
  storeId: string,
  raw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  const denied = await enforcePlanFeature(userId, storeId, "bulkLabel");
  if (denied) {
    return denied;
  }
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "İstek geçersiz.");
  }
  const ids = (raw as { orderIds?: unknown }).orderIds;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 50 || ids.some((id) => typeof id !== "string" || !id.trim())) {
    return commerceFail(422, "Sipariş seçimi geçersiz.");
  }
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const prisma = getPrisma();
  const rows = await prisma.commerceFulfillmentOrder.findMany({
    where: { storeId, id: { in: ids.map((id) => (id as string).trim()) } },
  });
  if (rows.length !== ids.length) {
    return commerceFail(404, "Seçilen sipariş bulunamadı.");
  }
  const now = new Date();
  const prepared = [];
  for (const row of rows) {
    if (row.status === "NEW" && isUnpaidStorefrontOrder(row.channel, row.status)) {
      return commerceFail(422, "Ödeme onayı bekleyen vitrin siparişine etiket basılamaz.");
    }
    if (row.status === "NEW") {
      const saved = await prisma.commerceFulfillmentOrder.update({
        where: { id: row.id },
        data: { status: "PREPARED", labelPrintedAt: row.labelPrintedAt ?? now },
      });
      prepared.push(orderJson(saved));
    } else if (row.status === "PREPARED" || row.status === "SHIPPED") {
      if (!row.labelPrintedAt) {
        await prisma.commerceFulfillmentOrder.update({
          where: { id: row.id },
          data: { labelPrintedAt: now },
        });
      }
      prepared.push(orderJson({ ...row, labelPrintedAt: row.labelPrintedAt ?? now }));
    } else {
      return commerceFail(422, "İptal veya teslim siparişte etiket kapalı.");
    }
  }
  return {
    ok: true,
    data: {
      orders: prepared,
      label: {
        storeName: store.name,
        logoUrl: store.logoUrl,
        senderTitle: store.senderTitle ?? store.name,
        senderPhone: store.senderPhone ?? "",
        senderAddress: store.senderAddress ?? "",
      },
    },
  };
}

export async function patchLabelSettings(
  userId: string,
  storeId: string,
  raw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  const parsed = parseLabelSettings(raw);
  if (!parsed.ok) {
    return commerceFail(422, parsed.error);
  }
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const saved = await getPrisma().commerceStore.update({
    where: { id: store.id },
    data: {
      logoUrl: parsed.logoUrl,
      senderTitle: parsed.senderTitle,
      senderPhone: parsed.senderPhone,
      senderAddress: parsed.senderAddress,
    },
    select: {
      logoUrl: true,
      senderTitle: true,
      senderPhone: true,
      senderAddress: true,
      name: true,
    },
  });
  return {
    ok: true,
    data: {
      label: {
        storeName: saved.name,
        logoUrl: saved.logoUrl,
        senderTitle: saved.senderTitle ?? saved.name,
        senderPhone: saved.senderPhone ?? "",
        senderAddress: saved.senderAddress ?? "",
      },
    },
  };
}
