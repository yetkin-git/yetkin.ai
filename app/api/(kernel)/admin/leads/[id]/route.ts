import {
  parsePublicLeadPatchBody,
  patchPublicLeadStatus,
} from "@/lib/kernel/admin/public-lead-write";
import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";

export const auth = "admin" as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireSuperAdmin(request);
    const { id } = await context.params;
    const body: unknown = await request.json().catch(() => null);
    const parsed = parsePublicLeadPatchBody(body);
    if ("error" in parsed) {
      return jsonFail(parsed.error, 400, requestId, request);
    }
    const lead = await patchPublicLeadStatus({
      actor: session,
      id,
      status: parsed.status,
    });
    return jsonOk({ lead }, 200, requestId, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
