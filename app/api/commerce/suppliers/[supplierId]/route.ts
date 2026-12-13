import { getSupplier, patchSupplier } from "@/lib/commerce/supplier/handlers";
import { liveSupplierDeps } from "@/lib/commerce/supplier/live";

export const auth = "session" as const;

const deps = liveSupplierDeps();

export async function GET(request: Request, context: { params: Promise<{ supplierId: string }> }) {
  const { supplierId } = await context.params;
  return getSupplier(deps, request, supplierId);
}

export async function PATCH(request: Request, context: { params: Promise<{ supplierId: string }> }) {
  const { supplierId } = await context.params;
  return patchSupplier(deps, request, supplierId);
}
