import "server-only";

import type { StorefrontGrowthHandlerDeps } from "@/lib/commerce/storefront-growth-handlers";
import { requireSession } from "@/lib/kernel/auth/session";
import { createPrismaHttpIdempotencyStore } from "@/lib/kernel/http/prisma-idempotency-store";

export function liveStorefrontGrowthDeps(): StorefrontGrowthHandlerDeps {
  return {
    requireSession,
    idempotency: createPrismaHttpIdempotencyStore,
  };
}
