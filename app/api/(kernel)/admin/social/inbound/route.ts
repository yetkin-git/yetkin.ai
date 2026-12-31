import {
  isSocialModule,
  type SocialModule,
} from "@/lib/kernel/admin/social-desk";
import {
  draftSocialInboundReply,
  processSocialInboundAutoReply,
  sendSocialInboundReply,
} from "@/lib/kernel/admin/social-inbound-write";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { BadRequestError } from "@/lib/kernel/http/errors";
import { jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";

export const auth = "admin" as const;
export const maxDuration = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Gelen kutu eylemleri.
 * `action: "draft"` — yanıt taslağı üretir (platforma yazmaz).
 * `action: "send"` — yalnız onaylı taslağı dış platforma yazar (L2 admin onayı).
 * `action: "auto"` — L1 kararını yeniden çalıştırır: şalter açıksa standart soruya
 *   otomatik yanıt gönderir; hassas/insan/düşük güven ise satır L2'de kalır.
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
    const id = body.id.trim();

    if (action === "draft") {
      const result = await draftSocialInboundReply({
        id,
        module: selected,
        userId: session.id,
      });
      return jsonOk(
        {
          item: result.view,
          note: result.note,
          source: result.source,
          confidence: result.confidence,
          escalationReason: result.escalationReason,
        },
        200,
        undefined,
        request,
      );
    }

    if (action === "send") {
      const draft = typeof body.draft === "string" ? body.draft : undefined;
      const result = await sendSocialInboundReply({
        id,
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

    if (action === "auto") {
      // L1 yeniden denenir: şalter DB satırından okunur (panelden yeni açılmış olabilir).
      // Açık admin aksiyonudur: DRAFT/FAILED satırın yeniden üretimi yalnız buradan akar.
      const result = await processSocialInboundAutoReply({
        id,
        switches: await readSocialSwitches(),
        explicitAdminAction: true,
      });
      return jsonOk(
        {
          action: result.action,
          escalationReason: result.escalationReason,
          detail: result.detail,
          sent: result.sent === true,
        },
        200,
        undefined,
        request,
      );
    }

    throw new BadRequestError("action draft, send veya auto olmalı.");
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}
