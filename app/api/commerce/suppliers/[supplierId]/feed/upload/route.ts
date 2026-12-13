import { postSupplierFeedUpload } from "@/lib/commerce/supplier/handlers";
import { liveSupplierDeps } from "@/lib/commerce/supplier/live";

export const auth = "session" as const;

const deps = liveSupplierDeps();

export async function POST(request: Request, context: { params: Promise<{ supplierId: string }> }) {
  const { supplierId } = await context.params;
  return postSupplierFeedUpload(deps, request, supplierId);
}
