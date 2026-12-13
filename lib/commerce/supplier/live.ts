import "server-only";

import type { SupplierHandlerDeps } from "@/lib/commerce/supplier/handlers";
import { requireSession } from "@/lib/kernel/auth/session";
import { createPrismaHttpIdempotencyStore } from "@/lib/kernel/http/prisma-idempotency-store";

export function liveSupplierDeps(): SupplierHandlerDeps {
  return {
    requireSession,
    idempotency: createPrismaHttpIdempotencyStore,
  };
}
