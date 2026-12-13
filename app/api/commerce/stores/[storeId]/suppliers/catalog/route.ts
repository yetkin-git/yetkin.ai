import { getStoreSupplierCatalog } from "@/lib/commerce/supplier/handlers";
import { liveSupplierDeps } from "@/lib/commerce/supplier/live";

export const auth = "session" as const;

const deps = liveSupplierDeps();

export async function GET(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return getStoreSupplierCatalog(deps, request, storeId);
}
