import { randomUUID } from "node:crypto";
import { openCommerceCredential } from "@/lib/commerce/credential-seal";
import { channelListingSaleMinor } from "@/lib/commerce/listing-price";
import { enqueueMovedStock } from "@/lib/commerce/listing-queue";
import { moveWithSetMembers } from "@/lib/commerce/set-stock";
import { draftFromMarketplacePackage, type FulfillmentDraft } from "@/lib/commerce/fulfillment-rules";
import type { MarketplaceRepository } from "@/lib/commerce/marketplace-repository";
import type { WebhookReceiptRow } from "@/lib/commerce/marketplace-types";
import type { CommerceRepository } from "@/lib/commerce/repository";
import { COMMERCE_CHANNEL_PAUSED, COMMERCE_LICENSE_ABSENT, outgoingSyncAllowed, type CommerceOutgoingLicense } from "@/lib/commerce/sync-license";
import {
  N11_ORDER_MAX_PAGES,
  N11_ORDER_PAGE_SIZE,
  N11RemoteError,
  n11AmountToTry,
  n11LineConsumesStock,
  n11OrderWindow,
  n11PackageConsumesStock,
  n11PushQuantity,
  pullN11OrderPage,
  pushN11PriceAndStock,
  type N11Fetch,
  type N11OrderPackage,
} from "@/lib/commerce/n11-client";

const CHANNEL = "N11" as const;

export type N11Ports = {
  commerce: CommerceRepository;
  marketplace: MarketplaceRepository;
  env: NodeJS.ProcessEnv;
  fetchImpl?: N11Fetch;
  now?: () => Date;
  baseUrl?: string;
  license?: CommerceOutgoingLicense;
  /** Acil fren. Verilirse PAUSED kanala itme yapılmaz; ilan PENDING kalır. */
  channelPaused?: (storeId: string) => Promise<boolean>;
  recordFulfillment?: (draft: FulfillmentDraft) => Promise<void>;
};

export type N11StockPushEvent = {
  listingId: string;
  storeId: string;
  onHandAfter: number;
  amountMinor: number;
};

export type N11LineIntake =
  | { outcome: "applied" | "replay"; status: "APPLIED" }
  | { outcome: "stock-short" | "replay"; status: "STOCK_SHORT" }
  | { outcome: "skipped"; reason: "unmapped" | "closed" | "foreign-currency" | "missing" };

export function n11SaleIdempotencyKey(storeId: string, packageId: string, lineId: string): string {
  return `n11:${storeId}:${packageId}:${lineId}`;
}

export function n11StockEventId(listingId: string, onHandAfter: number, amountMinor: number): string {
  return `n11-stock:${listingId}:${onHandAfter}:${amountMinor}`;
}

export function n11MovementNote(orderNumber: string): string {
  return `N11 ${orderNumber}`.slice(0, 500);
}

function openStored(
  row: { storeId: string; supplierSeal: string; apiKeySeal: string; apiSecretSeal: string },
  env: NodeJS.ProcessEnv,
) {
  return {
    storeId: openCommerceCredential(row.supplierSeal, "supplier", row.storeId, env, CHANNEL),
    appKey: openCommerceCredential(row.apiKeySeal, "apiKey", row.storeId, env, CHANNEL),
    appSecret: openCommerceCredential(row.apiSecretSeal, "apiSecret", row.storeId, env, CHANNEL),
  };
}

function recorded(status: "APPLIED" | "STOCK_SHORT"): N11LineIntake {
  return status === "STOCK_SHORT" ? { outcome: "replay", status: "STOCK_SHORT" } : { outcome: "replay", status: "APPLIED" };
}

async function intakeLine(
  ports: N11Ports,
  input: {
    storeId: string;
    ownerUserId: string;
    orderNumber: string;
    packageId: string;
    lineId: string;
    stockCode: string;
    quantity: number;
    consumes: boolean;
  },
): Promise<N11LineIntake> {
  const existing = await ports.marketplace.findReceipt(input.storeId, input.packageId, input.lineId, CHANNEL);
  if (existing) {
    return recorded(existing.status);
  }
  if (!input.consumes) {
    return { outcome: "skipped", reason: "closed" };
  }
  const listing = await ports.marketplace.findListingByRemoteBarcode(input.storeId, input.stockCode, CHANNEL);
  if (!listing) {
    return { outcome: "skipped", reason: "unmapped" };
  }
  const variant = await ports.commerce.findVariant(input.storeId, listing.variantId);
  if (!variant) {
    return { outcome: "skipped", reason: "missing" };
  }
  const note = n11MovementNote(input.orderNumber);
  const moved = await moveWithSetMembers(ports.commerce, {
    id: randomUUID(),
    storeId: input.storeId,
    variantId: variant.id,
    actorUserId: input.ownerUserId,
    type: "SALE",
    direction: "OUT",
    quantity: input.quantity,
    note,
    idempotencyKey: n11SaleIdempotencyKey(input.storeId, input.packageId, input.lineId),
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
    externalOrderId: input.packageId,
    lineId: input.lineId,
    status,
    quantity: input.quantity,
    note,
    createdAt: new Date(),
  };
  const inserted = await ports.marketplace.insertReceipt(receipt);
  if (inserted === "conflict") {
    const again = await ports.marketplace.findReceipt(input.storeId, input.packageId, input.lineId, CHANNEL);
    if (!again) {
      throw new N11RemoteError("N11 fişi okunamadı.");
    }
    return recorded(again.status);
  }
  if (status === "STOCK_SHORT") {
    return { outcome: "stock-short", status: "STOCK_SHORT" };
  }
  return { outcome: moved.outcome === "replay" ? "replay" : "applied", status: "APPLIED" };
}

export async function intakeN11Packages(
  ports: N11Ports,
  storeId: string,
  ownerUserId: string,
  packages: readonly N11OrderPackage[],
): Promise<N11LineIntake[]> {
  const results: N11LineIntake[] = [];
  for (const pkg of packages) {
    const currency = pkg.currencyCode?.toUpperCase() ?? "";
    const foreign = currency !== "" && currency !== "TRY" && currency !== "TL";
    const consumesPackage = !foreign && n11PackageConsumesStock(pkg);
    for (const line of pkg.lines) {
      if (foreign) {
        const existing = await ports.marketplace.findReceipt(storeId, pkg.packageId, line.lineId, CHANNEL);
        results.push(existing ? recorded(existing.status) : { outcome: "skipped", reason: "foreign-currency" });
        continue;
      }
      results.push(
        await intakeLine(ports, {
          storeId,
          ownerUserId,
          orderNumber: pkg.orderNumber,
          packageId: pkg.packageId,
          lineId: line.lineId,
          stockCode: line.stockCode,
          quantity: line.quantity,
          consumes: consumesPackage && n11LineConsumesStock(line),
        }),
      );
    }
    if (ports.recordFulfillment && pkg.lines.length > 0) {
      await ports.recordFulfillment(
        draftFromMarketplacePackage({
          storeId,
          channel: CHANNEL,
          externalOrderNo: pkg.orderNumber,
          statusText: pkg.status,
          lines: pkg.lines.map((line) => ({ barcode: line.stockCode, quantity: line.quantity })),
          now: ports.now?.() ?? new Date(),
        }),
      );
    }
  }
  return results;
}

export async function pushN11ListingStock(
  ports: N11Ports,
  data: N11StockPushEvent,
): Promise<{ syncStatus: "SYNCED" | "PENDING" }> {
  const listing = await ports.marketplace.findListingById(data.listingId);
  if (!listing || listing.storeId !== data.storeId || listing.channel !== CHANNEL) {
    throw new N11RemoteError("N11 ilanı yok.");
  }
  const variant = await ports.commerce.findVariant(listing.storeId, listing.variantId);
  const saleMinor = channelListingSaleMinor(listing, variant?.amountMinor);
  if (!variant || saleMinor == null) {
    throw new N11RemoteError("N11 ilan fiyatı yok.");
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
    throw new N11RemoteError("N11 kimliği yok.");
  }
  const opened = openStored(credential, ports.env);
  const price = n11AmountToTry(saleMinor);
  await pushN11PriceAndStock({
    appKey: opened.appKey,
    appSecret: opened.appSecret,
    stockCode: listing.remoteBarcode || listing.sku,
    quantity: n11PushQuantity(variant.onHandQty, variant.safetyBuffer),
    salePrice: price,
    listPrice: price,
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

export async function markN11ListingFailed(
  ports: Pick<N11Ports, "commerce" | "marketplace">,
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
  const lastError = input.message.replace(/\s+/g, " ").trim().slice(0, 500) || "N11 stok itme başarısız.";
  await ports.marketplace.markListing(listing.id, {
    syncStatus: "FAILED",
    lastError,
    lastSyncedAt: listing.lastSyncedAt,
  });
  return "FAILED";
}

export async function pullN11Orders(ports: N11Ports): Promise<{ stores: number; lines: number; stockShort: number }> {
  const rows = await ports.marketplace.listCredentials(CHANNEL);
  if (rows.length === 0) {
    return { stores: 0, lines: 0, stockShort: 0 };
  }
  const now = ports.now?.() ?? new Date();
  const window = n11OrderWindow(now);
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
    let page = 0;
    for (;;) {
      const packages = await pullN11OrderPage({
        appKey: opened.appKey,
        appSecret: opened.appSecret,
        startDate: window.startDate,
        endDate: window.endDate,
        page,
        fetchImpl: ports.fetchImpl,
        baseUrl: ports.baseUrl,
      });
      const intakes = await intakeN11Packages(ports, store.id, store.ownerUserId, packages);
      lines += intakes.filter((item) => item.outcome !== "skipped").length;
      stockShort += intakes.filter((item) => item.outcome !== "skipped" && item.status === "STOCK_SHORT").length;
      if (packages.length < N11_ORDER_PAGE_SIZE) {
        break;
      }
      page += 1;
      if (page >= N11_ORDER_MAX_PAGES) {
        throw new N11RemoteError("N11 sipariş penceresi sayfa üst limitinde.");
      }
    }
  }
  return { stores, lines, stockShort };
}
