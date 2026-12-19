import "server-only";

import { createPrismaCommerceRepository } from "@/lib/commerce/prisma-repository";
import { createPrismaMarketplaceRepository } from "@/lib/commerce/marketplace-prisma";
import { recordFulfillmentQuiet } from "@/lib/commerce/fulfillment-service";
import { channelSyncPaused } from "@/lib/commerce/channel-hold";
import type { AmazonPorts } from "@/lib/commerce/amazon-sync";
import { liveCommerceOutgoingLicense } from "@/lib/commerce/trendyol-live";

export function liveAmazonPorts(): AmazonPorts {
  return {
    commerce: createPrismaCommerceRepository(),
    marketplace: createPrismaMarketplaceRepository(),
    env: process.env,
    now: () => new Date(),
    license: liveCommerceOutgoingLicense(),
    channelPaused: (storeId) => channelSyncPaused(storeId, "AMAZON"),
    recordFulfillment: recordFulfillmentQuiet,
  };
}
