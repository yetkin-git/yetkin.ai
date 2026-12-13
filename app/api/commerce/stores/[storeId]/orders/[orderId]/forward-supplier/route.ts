import { postOrderForwardSupplier } from "@/lib/commerce/supplier/handlers";
import { liveSupplierDeps } from "@/lib/commerce/supplier/live";

export const auth = "session" as const;

const deps = liveSupplierDeps();

export async function POST(
  request: Request,
  context: { params: Promise<{ storeId: string; orderId: string }> },
) {
  const { storeId, orderId } = await context.params;
  return postOrderForwardSupplier(deps, request, storeId, orderId);
}
