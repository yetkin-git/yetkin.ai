import { getPixels, patchPixels } from "@/lib/commerce/storefront-growth-handlers";
import { liveStorefrontGrowthDeps } from "@/lib/commerce/storefront-growth-live";

export const auth = "session" as const;

const deps = liveStorefrontGrowthDeps();

export async function GET(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return getPixels(deps, request, storeId);
}

export async function PATCH(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return patchPixels(deps, request, storeId);
}
