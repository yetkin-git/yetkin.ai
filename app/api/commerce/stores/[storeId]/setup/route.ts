import { getSetupRoute, postSetupRoute } from "@/lib/commerce/setup-handlers";
import { liveSetupHandlerDeps } from "@/lib/commerce/setup-live";

export const auth = "session" as const;

const deps = liveSetupHandlerDeps();

export async function GET(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return getSetupRoute(deps, request, storeId);
}

export async function POST(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  return postSetupRoute(deps, request, storeId);
}
