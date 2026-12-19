import "server-only";

import { createPrismaCommerceRepository } from "@/lib/commerce/prisma-repository";
import { createPrismaMarketplaceRepository } from "@/lib/commerce/marketplace-prisma";
import { recordFulfillmentQuiet } from "@/lib/commerce/fulfillment-service";
import { channelSyncPaused } from "@/lib/commerce/channel-hold";
import type { N11Ports } from "@/lib/commerce/n11-sync";
import { liveCommerceOutgoingLicense } from "@/lib/commerce/trendyol-live";

export function liveN11Ports(): N11Ports {
  return {
    commerce: createPrismaCommerceRepository(),
    marketplace: createPrismaMarketplaceRepository(),
    env: process.env,
    now: () => new Date(),
    license: liveCommerceOutgoingLicense(),
    channelPaused: (storeId) => channelSyncPaused(storeId, "N11"),
    recordFulfillment: recordFulfillmentQuiet,
  };
}
