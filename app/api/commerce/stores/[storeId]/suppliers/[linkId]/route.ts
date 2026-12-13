import { patchStoreSupplierLinkHandler } from "@/lib/commerce/supplier/handlers";
import { liveSupplierDeps } from "@/lib/commerce/supplier/live";

export const auth = "session" as const;

const deps = liveSupplierDeps();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ storeId: string; linkId: string }> },
) {
  const { storeId, linkId } = await context.params;
  return patchStoreSupplierLinkHandler(deps, request, storeId, linkId);
}
