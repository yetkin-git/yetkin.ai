import { generateSocialPackage } from "@/lib/kernel/admin/social-generate";
import { loadSocialBoard } from "@/lib/kernel/admin/social-load";
import { ensureSpecialDayDrafts } from "@/lib/kernel/admin/social-special-day-produce";
import {
  archiveSocialQueueItem,
  createSocialDrafts,
  deleteSocialQueueItem,
  saveSocialDraft,
  scheduleSocialQueueItem,
} from "@/lib/kernel/admin/social-write";
import {
  isSocialModule,
  parseSocialQueueQuery,
  validateSocialEdit,
  validateSocialSchedule,
} from "@/lib/kernel/admin/social-desk";
import { socialSwitchView } from "@/lib/kernel/admin/social-desk";
import {
  enabledSocialPublishPlatforms,
  isSocialGeminiEnabled,
  parseSocialSettingsPatch,
} from "@/lib/kernel/admin/social-policy";
import { readSocialSwitches, updateSocialSettings } from "@/lib/kernel/admin/social-settings";
import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { BadRequestError, ForbiddenError } from "@/lib/kernel/http/errors";
import { jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";

export const auth = "admin" as const;
export const maxDuration = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export async function GET(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const url = new URL(request.url);
    const query = parseSocialQueueQuery({
      status: url.searchParams.get("status"),
      platform: url.searchParams.get("platform"),
      page: url.searchParams.get("page"),
      pageSize: url.searchParams.get("pageSize"),
      includeArchived: url.searchParams.get("includeArchived"),
    });
    const board = await loadSocialBoard(session, query, {
      // Açık kullanıcı aksiyonu: ?verify=1 health cache'ini bypass eder (canlı kontrol).
      forceVerify: url.searchParams.get("verify") === "1",
    });
    if (board.access === "forbidden") {
      throw new ForbiddenError("Bu masa Super Admin ister.");
    }
    if (board.access === "unavailable") {
      return jsonOk(
        {
          board: null,
          connections: board.connections,
          autonomy: board.autonomy,
          settings: board.settings,
          specialDays: board.specialDays,
          queue: board.queue,
        },
        200,
        undefined,
        request,
      );
    }
    return jsonOk({ board: board.board }, 200, undefined, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}

/**
 * `module` → içerik paketi üret ve taslak yaz.
 * `specialDay: true` → aktif özel gün taslağı (tek tık / mükerrer mühür).
 * `settings` → canlı şalter yaması (panelden anlık aç/kapa).
 */
export async function POST(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body)) {
      throw new BadRequestError("İstek gövdesi yok.");
    }
    // Şalter yaması: aynı uçtan, ayrı gövde anahtarıyla. Denetim mührü yazılır.
    if (body.settings !== undefined) {
      const patch = parseSocialSettingsPatch(body.settings);
      if (!patch.ok) {
        throw new BadRequestError(patch.reason);
      }
      const saved = await updateSocialSettings({
        actorUserId: session.id,
        patch: patch.value,
      });
      return jsonOk({ settings: { ...socialSwitchView(await readSocialSwitches()), ...saved } }, 200, undefined, request);
    }
    if (body.specialDay === true) {
      const result = await ensureSpecialDayDrafts({ actorUserId: session.id, force: true });
      if (result.status === "skipped" && result.reason === "no_active_day") {
        throw new BadRequestError("Bugün aktif özel gün yok.");
      }
      if (result.status === "skipped" && result.reason === "disabled") {
        throw new BadRequestError("Özel gün üretimi kapalı.");
      }
      if (result.status === "skipped" && result.reason === "already_exists") {
        return jsonOk(
          {
            created: 0,
            specialDay: result.day,
            note: "Bu özel gün için bugün taslak zaten var. Mükerrer kutlama basılmadı.",
          },
          200,
          undefined,
          request,
        );
      }
      if (result.status === "skipped") {
        throw new BadRequestError("Özel gün taslağı yazılamadı (kanal şalteri kapalı olabilir).");
      }
      const note =
        result.disabled.length > 0
          ? `${result.day.name} taslağı üretildi. Şalter kapalı: ${result.disabled.join(", ")}.`
          : `${result.day.name} taslağı üretildi. Yayın kendiliğinden gitmez.`;
      return jsonOk(
        {
          created: result.created,
          disabled: result.disabled,
          specialDay: result.day,
          note,
        },
        200,
        undefined,
        request,
      );
    }
    if (!isSocialModule(body.module)) {
      throw new BadRequestError("Modül seçilmedi.");
    }
    const switches = await readSocialSwitches();
    // Paket üretiminde aktif özel gün varsa önce onu sağla (öncelik; mükerrer basılmaz).
    const special = await ensureSpecialDayDrafts({ actorUserId: session.id, switches });
    // Gemini şalteri kapalıysa üretim de şablona düşer (şalter = üretim + L1 kapısı).
    // Yalnız açık kanallar için metin istenir: X kapalıysa X satırı üretilmez ve
    // X validasyon hatası açık platformların taslağını düşürmez (SM-10).
    const pack = await generateSocialPackage({
      module: body.module,
      userId: session.id,
      geminiEnabled: isSocialGeminiEnabled(switches),
      platforms: enabledSocialPublishPlatforms(switches),
    });
    // Kanal şalteri kapalıysa o platforma satır yazılmaz; kapanan kanallar dürüstçe sayılır.
    const created = await createSocialDrafts(session.id, pack.drafts, { switches });
    const specialNote =
      special.status === "created"
        ? ` Özel gün (${special.day.name}) taslağı da eklendi.`
        : special.status === "skipped" && special.reason === "already_exists"
          ? " Özel gün taslağı bugün zaten vardı."
          : "";
    const note = created.disabled.length > 0
      ? `${pack.note} Şalter kapalı: ${created.disabled.join(", ")}.${specialNote}`
      : `${pack.note}${specialNote}`;
    return jsonOk(
      {
        created: created.created,
        disabled: created.disabled,
        source: pack.source,
        specialDay:
          special.status === "created"
            ? special.day
            : special.status === "skipped" && special.reason === "already_exists"
              ? special.day
              : null,
        note,
      },
      200,
      undefined,
      request,
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    if (isRecord(body) && typeof body.scheduledAt === "string") {
      const schedule = validateSocialSchedule(body);
      if (!schedule.ok) {
        throw new BadRequestError(schedule.reason);
      }
      const saved = await scheduleSocialQueueItem(schedule.value);
      return jsonOk(saved, 200, undefined, request);
    }
    const edit = validateSocialEdit(body);
    if (!edit.ok) {
      throw new BadRequestError(edit.reason);
    }
    await saveSocialDraft(edit.value, session.id);
    return jsonOk({ id: edit.value.id }, 200, undefined, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || typeof body.id !== "string" || body.id.trim().length < 8) {
      throw new BadRequestError("Taslak kimliği yok.");
    }
    const id = body.id.trim();
    const mode = body.mode === "delete" ? "delete" : "archive";
    if (mode === "delete") {
      const result = await deleteSocialQueueItem(id);
      return jsonOk(result, 200, undefined, request);
    }
    const result = await archiveSocialQueueItem(id, session.id);
    return jsonOk(result, 200, undefined, request);
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}
