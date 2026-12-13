import {
  deletePosCredential,
  getPosCredential,
  putPosCredential,
} from "@/lib/commerce/storefront-pos/handlers";
import { liveStorefrontPosDeps } from "@/lib/commerce/storefront-pos/live";

export const auth = "session" as const;

const deps = liveStorefrontPosDeps();

export async function GET(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return getPosCredential(deps, request, storeId);
}

export async function PUT(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return putPosCredential(deps, request, storeId);
}

export async function DELETE(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return deletePosCredential(deps, request, storeId);
}
