import { canSendInngestEvents } from "@/lib/kernel/jobs/inngest-guard";
import { logEvent } from "@/lib/kernel/observability/log";
import { amazonStockEventId } from "@/lib/commerce/amazon-sync";
import { channelListingSaleMinor } from "@/lib/commerce/listing-price";
import { hepsiburadaStockEventId } from "@/lib/commerce/hepsiburada-sync";
import type { CommerceChannelName } from "@/lib/commerce/marketplace-types";
import { n11StockEventId } from "@/lib/commerce/n11-sync";
import { trendyolStockEventId } from "@/lib/commerce/trendyol-sync";

const STOCK_PUSH_EVENT = {
  TRENDYOL: "TRENDYOL_STOCK_PUSH_REQUESTED",
  HEPSIBURADA: "HEPSIBURADA_STOCK_PUSH_REQUESTED",
  N11: "N11_STOCK_PUSH_REQUESTED",
  AMAZON: "AMAZON_STOCK_PUSH_REQUESTED",
} as const;

function stockPushTarget(channel: CommerceChannelName): {
  event: (typeof STOCK_PUSH_EVENT)[CommerceChannelName];
  eventId: (listingId: string, onHandAfter: number, amountMinor: number) => string;
} {
  if (channel === "HEPSIBURADA") {
    return { event: STOCK_PUSH_EVENT.HEPSIBURADA, eventId: hepsiburadaStockEventId };
  }
  if (channel === "N11") {
    return { event: STOCK_PUSH_EVENT.N11, eventId: n11StockEventId };
  }
  if (channel === "AMAZON") {
    return { event: STOCK_PUSH_EVENT.AMAZON, eventId: amazonStockEventId };
  }
  return { event: STOCK_PUSH_EVENT.TRENDYOL, eventId: trendyolStockEventId };
}

/** `applied` stok hareketinden sonra kanal yansıları. `replay` buraya gelmez. Testte kuyruk açılmaz. */
export async function publishAppliedTrendyolStock(input: {
  storeId: string;
  variantId: string;
  onHandAfter: number;
  /** Olay tutarı. İlan fiyatı boşsa yedek budur. */
  amountMinor: number | null;
  /** Varyant tutarı. İlan fiyatı boş olan kardeş ilan bu kuruşa düşer. */
  variantAmountMinor?: number | null;
  env?: NodeJS.ProcessEnv;
}): Promise<void> {
  const env = input.env ?? process.env;
  if (env.NODE_ENV === "test" || !canSendInngestEvents(env)) {
    return;
  }
  const { createPrismaMarketplaceRepository } = await import("@/lib/commerce/marketplace-prisma");
  const listings = await createPrismaMarketplaceRepository().listVariantListings(input.storeId, input.variantId);
  if (listings.length === 0) {
    return;
  }
  const { inngest, INNGEST_EVENTS } = await import("@/lib/kernel/jobs/inngest");
  const fallback = input.variantAmountMinor !== undefined ? input.variantAmountMinor : input.amountMinor;
  for (const listing of listings) {
    const saleMinor = channelListingSaleMinor(listing, fallback);
    if (saleMinor == null) {
      continue;
    }
    const target = stockPushTarget(listing.channel);
    try {
      await inngest.send({
        name: INNGEST_EVENTS[target.event],
        id: target.eventId(listing.id, input.onHandAfter, saleMinor),
        data: {
          listingId: listing.id,
          storeId: input.storeId,
          onHandAfter: input.onHandAfter,
          amountMinor: saleMinor,
        },
      });
    } catch (error) {
      logEvent({
        level: "error",
        event: `commerce.${listing.channel.toLowerCase()}.stock-push.enqueue-failed`,
        errorName: error instanceof Error ? error.name : "unknown",
        applied: false,
      });
    }
  }
}

/** Tek kanalın ilan fiyatını kuyruğa koyar. Testte ve anahtarsız ortamda susar. */
export async function publishChannelListingPrice(input: {
  storeId: string;
  variantId: string;
  channel: CommerceChannelName;
  onHandAfter: number;
  amountMinor: number;
  env?: NodeJS.ProcessEnv;
}): Promise<void> {
  const env = input.env ?? process.env;
  if (env.NODE_ENV === "test" || !canSendInngestEvents(env)) {
    return;
  }
  const { createPrismaMarketplaceRepository } = await import("@/lib/commerce/marketplace-prisma");
  const listings = await createPrismaMarketplaceRepository().listVariantListings(input.storeId, input.variantId);
  const listing = listings.find((row) => row.channel === input.channel);
  if (!listing) {
    return;
  }
  const saleMinor = channelListingSaleMinor(listing, input.amountMinor);
  if (saleMinor == null) {
    return;
  }
  const { inngest, INNGEST_EVENTS } = await import("@/lib/kernel/jobs/inngest");
  const target = stockPushTarget(input.channel);
  try {
    await inngest.send({
      name: INNGEST_EVENTS[target.event],
      id: target.eventId(listing.id, input.onHandAfter, saleMinor),
      data: {
        listingId: listing.id,
        storeId: input.storeId,
        onHandAfter: input.onHandAfter,
        amountMinor: saleMinor,
      },
    });
  } catch (error) {
    logEvent({
      level: "error",
      event: `commerce.${input.channel.toLowerCase()}.stock-push.enqueue-failed`,
      errorName: error instanceof Error ? error.name : "unknown",
      applied: false,
    });
  }
}

export function logTrendyolEnqueueFailure(error: unknown): void {
  logEvent({
    level: "error",
    event: "commerce.trendyol.stock-push.enqueue-failed",
    errorName: error instanceof Error ? error.name : "unknown",
    applied: false,
  });
}
