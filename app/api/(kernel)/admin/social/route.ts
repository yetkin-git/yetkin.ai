import { generateSocialPackage } from "@/lib/kernel/admin/social-generate";
import { loadSocialBoard } from "@/lib/kernel/admin/social-load";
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
    const board = await loadSocialBoard(session, query);
    if (board.access === "forbidden") {
      throw new ForbiddenError("Bu masa Super Admin ister.");
    }
    if (board.access === "unavailable") {
      return jsonOk(
        {
          board: null,
          connections: board.connections,
          autonomy: board.autonomy,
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

export async function POST(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || !isSocialModule(body.module)) {
      throw new BadRequestError("Modül seçilmedi.");
    }
    const pack = await generateSocialPackage({ module: body.module, userId: session.id });
    const created = await createSocialDrafts(session.id, pack.drafts);
    return jsonOk({ created, source: pack.source, note: pack.note }, 200, undefined, request);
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
