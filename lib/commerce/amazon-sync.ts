import { randomUUID } from "node:crypto";
import { openCommerceCredential } from "@/lib/commerce/credential-seal";
import { AMAZON_TR_MARKETPLACE_ID } from "@/lib/commerce/channel-credentials";
import { channelListingSaleMinor } from "@/lib/commerce/listing-price";
import { enqueueMovedStock } from "@/lib/commerce/listing-queue";
import { moveWithSetMembers } from "@/lib/commerce/set-stock";
import { draftFromMarketplacePackage, type FulfillmentDraft } from "@/lib/commerce/fulfillment-rules";
import type { MarketplaceRepository } from "@/lib/commerce/marketplace-repository";
import type { WebhookReceiptRow } from "@/lib/commerce/marketplace-types";
import type { CommerceRepository } from "@/lib/commerce/repository";
import { COMMERCE_CHANNEL_PAUSED, COMMERCE_LICENSE_ABSENT, outgoingSyncAllowed, type CommerceOutgoingLicense } from "@/lib/commerce/sync-license";
import {
  AMAZON_ORDER_MAX_PAGES,
  AmazonRemoteError,
  amazonAmountToTry,
  amazonOrderConsumesStock,
  amazonOrderWindow,
  amazonPushQuantity,
  exchangeAmazonAccessToken,
  patchAmazonListingItem,
  pullAmazonOrderItems,
  pullAmazonOrderPage,
  type AmazonFetch,
  type AmazonOrder,
  type AmazonOrderItem,
} from "@/lib/commerce/amazon-client";

const CHANNEL = "AMAZON" as const;

export type AmazonPorts = {
  commerce: CommerceRepository;
  marketplace: MarketplaceRepository;
  env: NodeJS.ProcessEnv;
  fetchImpl?: AmazonFetch;
  now?: () => Date;
  baseUrl?: string;
  tokenUrl?: string;
  license?: CommerceOutgoingLicense;
  /** Acil fren. Verilirse PAUSED kanala itme yapılmaz; ilan PENDING kalır. */
  channelPaused?: (storeId: string) => Promise<boolean>;
  recordFulfillment?: (draft: FulfillmentDraft) => Promise<void>;
};

export type AmazonStockPushEvent = {
  listingId: string;
  storeId: string;
  onHandAfter: number;
  amountMinor: number;
};

export type AmazonLineIntake =
  | { outcome: "applied" | "replay"; status: "APPLIED" }
  | { outcome: "stock-short" | "replay"; status: "STOCK_SHORT" }
  | { outcome: "skipped"; reason: "unmapped" | "closed" | "foreign-currency" | "missing" };

export function amazonSaleIdempotencyKey(storeId: string, orderId: string, lineId: string): string {
  return `amazon:${storeId}:${orderId}:${lineId}`;
}

export function amazonStockEventId(listingId: string, onHandAfter: number, amountMinor: number): string {
  return `amazon-stock:${listingId}:${onHandAfter}:${amountMinor}`;
}

export function amazonMovementNote(orderId: string): string {
  return `Amazon ${orderId}`.slice(0, 500);
}

function openStored(
  row: {
    storeId: string;
    supplierSeal: string;
    apiKeySeal: string;
    apiSecretSeal: string;
    refreshTokenSeal?: string;
    marketplaceId?: string;
  },
  env: NodeJS.ProcessEnv,
) {
  const refreshSeal = row.refreshTokenSeal ?? "";
  if (!refreshSeal) {
    throw new AmazonRemoteError("Amazon yenileme jetonu yok.");
  }
  return {
    sellerId: openCommerceCredential(row.supplierSeal, "supplier", row.storeId, env, CHANNEL),
    clientId: openCommerceCredential(row.apiKeySeal, "apiKey", row.storeId, env, CHANNEL),
    clientSecret: openCommerceCredential(row.apiSecretSeal, "apiSecret", row.storeId, env, CHANNEL),
    refreshToken: openCommerceCredential(refreshSeal, "refreshToken", row.storeId, env, CHANNEL),
    marketplaceId: row.marketplaceId || AMAZON_TR_MARKETPLACE_ID,
  };
}

function recorded(status: "APPLIED" | "STOCK_SHORT"): AmazonLineIntake {
  return status === "STOCK_SHORT" ? { outcome: "replay", status: "STOCK_SHORT" } : { outcome: "replay", status: "APPLIED" };
}

async function intakeLine(
  ports: AmazonPorts,
  input: {
    storeId: string;
    ownerUserId: string;
    orderId: string;
    lineId: string;
    sellerSku: string;
    quantity: number;
    consumes: boolean;
  },
): Promise<AmazonLineIntake> {
  const existing = await ports.marketplace.findReceipt(input.storeId, input.orderId, input.lineId, CHANNEL);
  if (existing) {
    return recorded(existing.status);
  }
  if (!input.consumes) {
    return { outcome: "skipped", reason: "closed" };
  }
  const listing = await ports.marketplace.findListingByRemoteBarcode(input.storeId, input.sellerSku, CHANNEL);
  if (!listing) {
    return { outcome: "skipped", reason: "unmapped" };
  }
  const variant = await ports.commerce.findVariant(input.storeId, listing.variantId);
  if (!variant) {
    return { outcome: "skipped", reason: "missing" };
  }
  const note = amazonMovementNote(input.orderId);
  const moved = await moveWithSetMembers(ports.commerce, {
    id: randomUUID(),
    storeId: input.storeId,
    variantId: variant.id,
    actorUserId: input.ownerUserId,
    type: "SALE",
    direction: "OUT",
    quantity: input.quantity,
    note,
    idempotencyKey: amazonSaleIdempotencyKey(input.storeId, input.orderId, input.lineId),
  });
  if (moved.outcome === "missing") {
    return { outcome: "skipped", reason: "missing" };
  }
  if (moved.outcome === "applied") {
    const salePriceMinor = channelListingSaleMinor(listing, moved.variant.amountMinor);
    await enqueueMovedStock(ports.marketplace, input.storeId, [
      {
        variantId: moved.variant.id,
        onHandAfter: moved.variant.onHandQty,
        amountMinor: salePriceMinor,
        variantAmountMinor: moved.variant.amountMinor,
      },
      ...(moved.memberPushes ?? []).map((row) => ({
        ...row,
        variantAmountMinor: row.amountMinor,
      })),
    ]);
  }
  const status = moved.outcome === "rejected" ? "STOCK_SHORT" : "APPLIED";
  const receipt: WebhookReceiptRow = {
    id: randomUUID(),
    storeId: input.storeId,
    variantId: variant.id,
    channel: CHANNEL,
    externalOrderId: input.orderId,
    lineId: input.lineId,
    status,
    quantity: input.quantity,
    note,
    createdAt: new Date(),
  };
  const inserted = await ports.marketplace.insertReceipt(receipt);
  if (inserted === "conflict") {
    const again = await ports.marketplace.findReceipt(input.storeId, input.orderId, input.lineId, CHANNEL);
    if (!again) {
      throw new AmazonRemoteError("Amazon fişi okunamadı.");
    }
    return recorded(again.status);
  }
  if (status === "STOCK_SHORT") {
    return { outcome: "stock-short", status: "STOCK_SHORT" };
  }
  return { outcome: moved.outcome === "replay" ? "replay" : "applied", status: "APPLIED" };
}

export async function intakeAmazonOrder(
  ports: AmazonPorts,
  storeId: string,
  ownerUserId: string,
  order: AmazonOrder,
  items: readonly AmazonOrderItem[],
): Promise<AmazonLineIntake[]> {
  const results: AmazonLineIntake[] = [];
  const foreignMarket = Boolean(order.marketplaceId && order.marketplaceId !== AMAZON_TR_MARKETPLACE_ID);
  const foreignCurrency = Boolean(order.currencyCode && order.currencyCode.toUpperCase() !== "TRY");
  const foreign = foreignMarket || foreignCurrency;
  const consumesOrder = !foreign && amazonOrderConsumesStock(order);
  for (const item of items) {
    if (foreign) {
      const existing = await ports.marketplace.findReceipt(storeId, order.amazonOrderId, item.orderItemId, CHANNEL);
      results.push(existing ? recorded(existing.status) : { outcome: "skipped", reason: "foreign-currency" });
      continue;
    }
    results.push(
      await intakeLine(ports, {
        storeId,
        ownerUserId,
        orderId: order.amazonOrderId,
        lineId: item.orderItemId,
        sellerSku: item.sellerSku,
        quantity: item.quantity,
        consumes: consumesOrder,
      }),
    );
  }
  if (ports.recordFulfillment && items.length > 0) {
    await ports.recordFulfillment(
      draftFromMarketplacePackage({
        storeId,
        channel: CHANNEL,
        externalOrderNo: order.amazonOrderId,
        statusText: order.status,
        lines: items.map((item) => ({ barcode: item.sellerSku, quantity: item.quantity })),
        now: ports.now?.() ?? new Date(),
      }),
    );
  }
  return results;
}

export async function pushAmazonListingStock(
  ports: AmazonPorts,
  data: AmazonStockPushEvent,
): Promise<{ syncStatus: "SYNCED" | "PENDING" }> {
  const listing = await ports.marketplace.findListingById(data.listingId);
  if (!listing || listing.storeId !== data.storeId || listing.channel !== CHANNEL) {
    throw new AmazonRemoteError("Amazon ilanı yok.");
  }
  const variant = await ports.commerce.findVariant(listing.storeId, listing.variantId);
  const saleMinor = channelListingSaleMinor(listing, variant?.amountMinor);
  if (!variant || saleMinor == null) {
    throw new AmazonRemoteError("Amazon ilan fiyatı yok.");
  }
  if (variant.onHandQty !== data.onHandAfter || saleMinor !== data.amountMinor) {
    return { syncStatus: "PENDING" };
  }
  if (ports.channelPaused && (await ports.channelPaused(listing.storeId))) {
    await ports.marketplace.markListing(listing.id, {
      syncStatus: "PENDING",
      lastError: COMMERCE_CHANNEL_PAUSED,
      lastSyncedAt: listing.lastSyncedAt,
    });
    return { syncStatus: "PENDING" };
  }
  const allowed = await outgoingSyncAllowed(ports.license, listing.storeId, ports.now?.() ?? new Date());
  if (!allowed) {
    await ports.marketplace.markListing(listing.id, {
      syncStatus: "PENDING",
      lastError: COMMERCE_LICENSE_ABSENT,
      lastSyncedAt: listing.lastSyncedAt,
    });
    return { syncStatus: "PENDING" };
  }
  const credential = await ports.marketplace.findCredential(listing.storeId, CHANNEL);
  if (!credential) {
    throw new AmazonRemoteError("Amazon kimliği yok.");
  }
  const opened = openStored(credential, ports.env);
  if (opened.marketplaceId !== AMAZON_TR_MARKETPLACE_ID) {
    throw new AmazonRemoteError("Amazon pazaryeri Türkiye olmalıdır.");
  }
  const accessToken = await exchangeAmazonAccessToken({
    clientId: opened.clientId,
    clientSecret: opened.clientSecret,
    refreshToken: opened.refreshToken,
    fetchImpl: ports.fetchImpl,
    tokenUrl: ports.tokenUrl,
  });
  const price = amazonAmountToTry(saleMinor);
  await patchAmazonListingItem({
    accessToken,
    sellerId: opened.sellerId,
    marketplaceId: opened.marketplaceId,
    sku: listing.remoteBarcode || listing.sku,
    quantity: amazonPushQuantity(variant.onHandQty, variant.safetyBuffer),
    salePrice: price,
    fetchImpl: ports.fetchImpl,
    baseUrl: ports.baseUrl,
  });
  const fresh = await ports.commerce.findVariant(listing.storeId, listing.variantId);
  const freshListing = await ports.marketplace.findListingById(listing.id);
  const freshSale = channelListingSaleMinor(freshListing ?? listing, fresh?.amountMinor);
  if (!fresh || fresh.onHandQty !== data.onHandAfter || freshSale !== data.amountMinor) {
    return { syncStatus: "PENDING" };
  }
  await ports.marketplace.markListing(listing.id, {
    syncStatus: "SYNCED",
    lastError: "",
    lastSyncedAt: ports.now?.() ?? new Date(),
  });
  return { syncStatus: "SYNCED" };
}

export async function markAmazonListingFailed(
  ports: Pick<AmazonPorts, "commerce" | "marketplace">,
  input: { listingId: string; onHandAfter: number; amountMinor: number; message: string },
): Promise<"FAILED" | "skipped"> {
  const listing = await ports.marketplace.findListingById(input.listingId);
  if (!listing || listing.channel !== CHANNEL || listing.syncStatus === "SYNCED") {
    return "skipped";
  }
  const variant = await ports.commerce.findVariant(listing.storeId, listing.variantId);
  const saleMinor = channelListingSaleMinor(listing, variant?.amountMinor);
  if (!variant || variant.onHandQty !== input.onHandAfter || saleMinor !== input.amountMinor) {
    return "skipped";
  }
  const lastError = input.message.replace(/\s+/g, " ").trim().slice(0, 500) || "Amazon stok itme başarısız.";
  await ports.marketplace.markListing(listing.id, {
    syncStatus: "FAILED",
    lastError,
    lastSyncedAt: listing.lastSyncedAt,
  });
  return "FAILED";
}

export async function pullAmazonOrders(
  ports: AmazonPorts,
): Promise<{ stores: number; lines: number; stockShort: number }> {
  const rows = await ports.marketplace.listCredentials(CHANNEL);
  if (rows.length === 0) {
    return { stores: 0, lines: 0, stockShort: 0 };
  }
  const now = ports.now?.() ?? new Date();
  const window = amazonOrderWindow(now);
  let lines = 0;
  let stockShort = 0;
  let stores = 0;
  for (const row of rows) {
    if (!(await outgoingSyncAllowed(ports.license, row.storeId, now))) {
      continue;
    }
    stores += 1;
    const opened = openStored(row, ports.env);
    const store = await ports.commerce.findStoreById(row.storeId);
    if (!store) {
      continue;
    }
    const accessToken = await exchangeAmazonAccessToken({
      clientId: opened.clientId,
      clientSecret: opened.clientSecret,
      refreshToken: opened.refreshToken,
      fetchImpl: ports.fetchImpl,
      tokenUrl: ports.tokenUrl,
    });
    let nextToken: string | null = null;
    let pages = 0;
    for (;;) {
      const page = await pullAmazonOrderPage({
        accessToken,
        marketplaceId: opened.marketplaceId,
        lastUpdatedAfter: window.lastUpdatedAfter,
        nextToken,
        fetchImpl: ports.fetchImpl,
        baseUrl: ports.baseUrl,
      });
      for (const order of page.orders) {
        const items = await pullAmazonOrderItems({
          accessToken,
          amazonOrderId: order.amazonOrderId,
          fetchImpl: ports.fetchImpl,
          baseUrl: ports.baseUrl,
        });
        const intakes = await intakeAmazonOrder(ports, store.id, store.ownerUserId, order, items);
        lines += intakes.filter((item) => item.outcome !== "skipped").length;
        stockShort += intakes.filter((item) => item.outcome !== "skipped" && item.status === "STOCK_SHORT").length;
      }
      if (!page.nextToken) {
        break;
      }
      nextToken = page.nextToken;
      pages += 1;
      if (pages >= AMAZON_ORDER_MAX_PAGES) {
        throw new AmazonRemoteError("Amazon sipariş penceresi sayfa üst limitinde.");
      }
    }
  }
  return { stores, lines, stockShort };
}
