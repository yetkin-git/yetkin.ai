import { publishSocialQueueItem } from "@/lib/kernel/admin/social-write";
import { validateSocialEdit } from "@/lib/kernel/admin/social-desk";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { BadRequestError } from "@/lib/kernel/http/errors";
import { jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";

export const auth = "admin" as const;
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    const edit = validateSocialEdit(body);
    if (!edit.ok) {
      throw new BadRequestError(edit.reason);
    }
    const result = await publishSocialQueueItem(edit.value, {
      actorUserId: session.id,
      requestId: resolveRequestId(request),
      // Kanal şalteri kapalıysa ağa çıkılmaz; sonuç dürüst `published:false` döner.
      switches: await readSocialSwitches(),
    });
    // 200 + `published:false` "başarı" gibi okunuyordu. Gerçek durum kodu dönülür.
    const status = result.published ? 200 : result.status === "RETRY" ? 202 : 422;
    return jsonOk(
      {
        published: result.published,
        status: result.status,
        reason: result.reason,
        externalPostId: result.externalPostId,
        nextRetryAt: result.nextRetryAt ?? null,
      },
      status,
      undefined,
      request,
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}
