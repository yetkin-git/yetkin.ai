import {
  isSocialModule,
  type SocialModule,
} from "@/lib/kernel/admin/social-desk";
import {
  draftSocialInboundReply,
  sendSocialInboundReply,
} from "@/lib/kernel/admin/social-inbound-write";
import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { BadRequestError } from "@/lib/kernel/http/errors";
import { jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";

export const auth = "admin" as const;
export const maxDuration = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Gelen kutu taslak / elle gönder.
 * `action: "draft"` — yanıt taslağı üretir (platforma yazmaz).
 * `action: "send"` — yalnız onaylı taslağı dış platforma yazar.
 */
export async function POST(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || typeof body.id !== "string" || body.id.trim().length < 8) {
      throw new BadRequestError("Gelen mesaj kimliği yok.");
    }
    const action = typeof body.action === "string" ? body.action.trim() : "";
    const selected: SocialModule | null = isSocialModule(body.module) ? body.module : null;

    if (action === "draft") {
      const result = await draftSocialInboundReply({
        id: body.id.trim(),
        module: selected,
        userId: session.id,
      });
      return jsonOk(
        {
          item: result.view,
          note: result.note,
          source: result.source,
        },
        200,
        undefined,
        request,
      );
    }

    if (action === "send") {
      const draft = typeof body.draft === "string" ? body.draft : undefined;
      const result = await sendSocialInboundReply({
        id: body.id.trim(),
        draft,
        module: selected,
      });
      return jsonOk(
        {
          sent: result.sent,
          item: result.view,
          reason: result.reason,
          attempted: result.attempted,
        },
        result.sent ? 200 : 422,
        undefined,
        request,
      );
    }

    throw new BadRequestError("action draft veya send olmalı.");
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}
