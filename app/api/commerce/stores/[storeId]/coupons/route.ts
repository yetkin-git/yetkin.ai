import { getCoupons, postCoupon } from "@/lib/commerce/storefront-growth-handlers";
import { liveStorefrontGrowthDeps } from "@/lib/commerce/storefront-growth-live";

export const auth = "session" as const;

const deps = liveStorefrontGrowthDeps();

export async function GET(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return getCoupons(deps, request, storeId);
}

export async function POST(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return postCoupon(deps, request, storeId);
}
