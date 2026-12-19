import "server-only";

import { randomUUID } from "node:crypto";
import { getPrisma } from "@/lib/kernel/db";
import { requireSession } from "@/lib/kernel/auth/session";
import { createPrismaCommerceRepository } from "@/lib/commerce/prisma-repository";
import { createPrismaMarketplaceRepository } from "@/lib/commerce/marketplace-prisma";
import type { CommerceChannelName } from "@/lib/commerce/marketplace-types";
import type { SetupHandlerDeps } from "@/lib/commerce/setup-handlers";
import type { SetupChannelStatus } from "@/lib/commerce/setup-service";
import { liveCommerceOutgoingLicense } from "@/lib/commerce/trendyol-live";

export function liveSetupHandlerDeps(): SetupHandlerDeps {
  const prisma = () => getPrisma();
  return {
    requireSession,
    commerce: createPrismaCommerceRepository,
    marketplace: createPrismaMarketplaceRepository,
    env: process.env,
    service: {
      license: liveCommerceOutgoingLicense(),
      channelStatus: async (storeId, channel) => {
        const row = await prisma().salesChannel.findUnique({
          where: { storeId_kind: { storeId, kind: channel } },
          select: { status: true },
        });
        if (row) {
          return row.status as SetupChannelStatus;
        }
        // Klasik kimlik masasıyla (credentials PUT) bağlanan kanallar salesChannel
        // satırı taşımaz ama kasa kimliğiyle itme yaparlar: etkin sayılırlar.
        const credential = await prisma().commerceMarketplaceCredential.findUnique({
          where: { storeId_channel: { storeId, channel } },
          select: { id: true },
        });
        return credential ? ("CONNECTED" as const) : ("DISCONNECTED" as const);
      },
      setChannelStatus: async (storeId, channel: CommerceChannelName, status) => {
        const db = prisma();
        const existing = await db.salesChannel.findUnique({
          where: { storeId_kind: { storeId, kind: channel } },
          select: { id: true },
        });
        if (!existing) {
          if (status !== "PAUSED") {
            return false;
          }
          // Kasa-only bağlantı: mühürsüz PAUSED satırı itme kapısını kapatır;
          // kimlikler commerce_marketplace_credentials'ta durur.
          await db.salesChannel.create({
            data: { id: randomUUID(), storeId, kind: channel, status: "PAUSED" },
          });
          return true;
        }
        const expected = status === "PAUSED" ? "CONNECTED" : "PAUSED";
        const result = await db.salesChannel.updateMany({
          where: { id: existing.id, status: expected },
          data: { status, lastError: "" },
        });
        return result.count > 0;
      },
    },
  };
}
