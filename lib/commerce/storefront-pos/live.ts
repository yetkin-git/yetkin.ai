import "server-only";

import { requireSession } from "@/lib/kernel/auth/session";
import { createPrismaHttpIdempotencyStore } from "@/lib/kernel/http/prisma-idempotency-store";
import type { StorefrontPosHandlerDeps } from "@/lib/commerce/storefront-pos/handlers";

export function liveStorefrontPosDeps(): StorefrontPosHandlerDeps {
  return {
    requireSession,
    idempotency: createPrismaHttpIdempotencyStore,
    env: process.env,
  };
}
