import { deleteCoupon, patchCoupon } from "@/lib/commerce/storefront-growth-handlers";
import { liveStorefrontGrowthDeps } from "@/lib/commerce/storefront-growth-live";

export const auth = "session" as const;

const deps = liveStorefrontGrowthDeps();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ storeId: string; id: string }> },
) {
  const { storeId, id } = await context.params;
  return patchCoupon(deps, request, storeId, id);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ storeId: string; id: string }> },
) {
  const { storeId, id } = await context.params;
  return deleteCoupon(deps, request, storeId, id);
}
