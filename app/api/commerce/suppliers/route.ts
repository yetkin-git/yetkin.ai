import { getSuppliers, postSupplier } from "@/lib/commerce/supplier/handlers";
import { liveSupplierDeps } from "@/lib/commerce/supplier/live";

export const auth = "session" as const;

const deps = liveSupplierDeps();

export async function GET(request: Request) {
  return getSuppliers(deps, request);
}

export async function POST(request: Request) {
  return postSupplier(deps, request);
}
