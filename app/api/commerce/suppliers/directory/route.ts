import { getSupplierDirectory } from "@/lib/commerce/supplier/handlers";
import { liveSupplierDeps } from "@/lib/commerce/supplier/live";

export const auth = "session" as const;

const deps = liveSupplierDeps();

export async function GET(request: Request) {
  return getSupplierDirectory(deps, request);
}
