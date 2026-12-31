import "server-only";

/**
 * Sosyal kuyruk yazma. Operatör runbook: `.system_docs/ops/ops-sosyal.md`.
 */

import {
  getPrisma,
  prismaErrorLabel,
  withPrismaTransientRetry,
} from "@/lib/kernel/db";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
} from "@/lib/kernel/http/errors";
import type {
  SocialDraft,
  SocialEdit,
  SocialPlatform,
  SocialPostStatus,
  SocialScheduleEdit,
} from "@/lib/kernel/admin/social-desk";
import {
  isSocialPlatform,
  isSocialPostStatus,
  publishTextIssue,
  SOCIAL_MAX_PUBLISH_ATTEMPTS,
  SOCIAL_PUBLISHABLE_STATUSES,
  SOCIAL_QUEUE_PAGE_SIZE_DEFAULT,
  SOCIAL_QUEUE_PAGE_SIZE_MAX,
  type SocialQueueItemView,
  type SocialQueueQuery,
} from "@/lib/kernel/admin/social-desk";
import {
  SUPER_ADMIN_AUDIT_SEAL_MISSED,
  writeSuperAdminAudit,
} from "@/lib/kernel/admin/audit-log";
import { bindSuperAdminAuditWriter } from "@/lib/kernel/admin/prisma-super-admin-audit";
import { loadMergedSocialEnv, readSocialCredentials } from "@/lib/kernel/admin/social-env";
import {
  isSocialPlatformEnabled,
  SOCIAL_PUBLISH_REQUESTED_COUNT_KEY,
  socialDailyLimit,
  socialDayStartUtc,
  socialHourStartUtc,
  socialPlatformHourlyLimit,
  type SocialSwitches,
} from "@/lib/kernel/admin/social-policy";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import {
  SOCIAL_SPECIAL_DAY_SEAL_PREFIX,
  specialDaySeal,
  type SocialSpecialDayOccurrence,
} from "@/lib/kernel/admin/social-special-days";
import {
  defaultBackoffMs,
  publishSocialDraft,
  type SocialPublishOutcome,
} from "@/lib/kernel/admin/social-publish";
import { generateSocialImage } from "@/lib/kernel/admin/social-image";
import { verifyConnection } from "@/lib/kernel/admin/social-verify";
import { logEvent } from "@/lib/kernel/observability/log";

/** Takılı PUBLISHING satırları bu süreden sonra FAILED'a çekilir. */
export const STALE_PUBLISHING_MS = 10 * 60 * 1000;

const DRAFT_UPSERT_STATUSES = ["DRAFT", "FAILED", "RETRY", "BLOCKED"] as const;

const DELETABLE_STATUSES = ["DRAFT", "FAILED", "BLOCKED", "RETRY", "ARCHIVED"] as const;

export function normalizeSocialQueueQuery(query: SocialQueueQuery = {}): {
  status: SocialPostStatus | "ALL";
  platform: SocialPlatform | "ALL";
  page: number;
  pageSize: number;
  includeArchived: boolean;
} {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(
    SOCIAL_QUEUE_PAGE_SIZE_MAX,
    Math.max(1, query.pageSize ?? SOCIAL_QUEUE_PAGE_SIZE_DEFAULT),
  );
  const status =
    query.status && (query.status === "ALL" || isSocialPostStatus(query.status))
      ? query.status
      : "ALL";
  const platform =
    query.platform && (query.platform === "ALL" || isSocialPlatform(query.platform))
      ? query.platform
      : "ALL";
  return {
    status,
    platform,
    page,
    pageSize,
    includeArchived: Boolean(query.includeArchived) || status === "ARCHIVED",
  };
}

export function toSocialQueueItemView(row: {
  id: string;
  module: string;
  platform: string;
  title: string;
  body: string;
  imageUrl: string | null;
  imagePrompt: string;
  targetUrl: string;
  status: string;
  externalPostId: string | null;
  lastError: string;
  scheduledAt: Date | null;
  autoApproved: boolean;
  attempts: number;
  nextRetryAt: Date | null;
  createdAt: Date;
}): SocialQueueItemView {
  return {
    id: row.id,
    module: row.module as SocialQueueItemView["module"],
    platform: row.platform as SocialPlatform,
    title: row.title,
    body: row.body,
    imageUrl: row.imageUrl,
    imagePrompt: row.imagePrompt,
    targetUrl: row.targetUrl,
    status: row.status as SocialPostStatus,
    externalPostId: row.externalPostId,
    lastError: row.lastError,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    autoApproved: row.autoApproved,
    attempts: row.attempts,
    nextRetryAt: row.nextRetryAt ? row.nextRetryAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Durum/platform süzgeci + sayfalama. Varsayılan: ARCHIVED hariç. */
export async function listSocialQueuePage(query: SocialQueueQuery = {}): Promise<{
  items: SocialQueueItemView[];
  page: number;
  pageSize: number;
  total: number;
  status: SocialPostStatus | "ALL";
  platform: SocialPlatform | "ALL";
}> {
  const normalized = normalizeSocialQueueQuery(query);
  const where: {
    status?: SocialPostStatus | { not: "ARCHIVED" };
    platform?: SocialPlatform;
  } = {};
  if (normalized.status !== "ALL") {
    where.status = normalized.status;
  } else if (!normalized.includeArchived) {
    where.status = { not: "ARCHIVED" };
  }
  if (normalized.platform !== "ALL") {
    where.platform = normalized.platform;
  }
  const prisma = getPrisma();
  const [total, rows] = await Promise.all([
    prisma.socialPostQueueItem.count({ where }),
    prisma.socialPostQueueItem.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (normalized.page - 1) * normalized.pageSize,
      take: normalized.pageSize,
    }),
  ]);
  return {
    items: rows.map(toSocialQueueItemView),
    page: normalized.page,
    pageSize: normalized.pageSize,
    total,
    status: normalized.status,
    platform: normalized.platform,
  };
}

export async function archiveSocialQueueItem(
  id: string,
  actorUserId?: string,
): Promise<{ id: string; status: "ARCHIVED" }> {
  const prisma = getPrisma();
  const row = await prisma.socialPostQueueItem.findUnique({ where: { id } });
  if (!row) {
    throw new NotFoundError("Taslak yok.");
  }
  if (row.status === "PUBLISHING") {
    throw new ConflictError("Yayınlanan satır arşivlenemez.");
  }
  // Yayındaki satır arşivlenirse günlük/saatlik tavan sayacından düşer (tavan atlatma).
  if (row.status === "PUBLISHED" || row.status === "PARTIAL") {
    throw new ConflictError("Canlıya gitmiş satır arşivlenemez. Kayıt iz olarak kalır.");
  }
  if (row.status === "ARCHIVED") {
    return { id, status: "ARCHIVED" };
  }
  const updated = await prisma.socialPostQueueItem.updateMany({
    where: { id, status: { notIn: ["PUBLISHING", "PUBLISHED", "PARTIAL"] } },
    data: { status: "ARCHIVED", lastError: "", nextRetryAt: null, autoApproved: false },
  });
  if (updated.count === 0) {
    throw new ConflictError("Bu satır arşivlenemez.");
  }
  if (actorUserId) {
    await sealSocialAudit({
      actorUserId,
      action: "social.archive",
      target: id,
      detail: `platform=${row.platform}; from=${row.status}`,
    });
  }
  return { id, status: "ARCHIVED" };
}

/** Sert silme: yalnız taslak/başarısız/arşiv. Yayında veya yayınlanırken yasak. */
export async function deleteSocialQueueItem(id: string): Promise<{ id: string; deleted: true }> {
  const prisma = getPrisma();
  const row = await prisma.socialPostQueueItem.findUnique({ where: { id } });
  if (!row) {
    throw new NotFoundError("Taslak yok.");
  }
  if (!(DELETABLE_STATUSES as readonly string[]).includes(row.status)) {
    throw new ConflictError("Yalnız taslak, başarısız veya arşiv satırı silinir.");
  }
  // Canlı gönderim izi silinirse tavan sayacı ve denetim zinciri kopar.
  if (row.externalPostId || row.publishedAt) {
    throw new ConflictError("Canlıya gitmiş satır silinmez. Arşivleyin.");
  }
  const deleted = await prisma.socialPostQueueItem.deleteMany({
    where: { id, status: { in: [...DELETABLE_STATUSES] } },
  });
  if (deleted.count === 0) {
    throw new ConflictError("Bu satır silinemedi.");
  }
  return { id, deleted: true };
}

export type SocialPublishOptions = {
  enforcePlatformHourlyLimit?: boolean;
  actorUserId?: string;
  requestId?: string;
  /** Panel şalterleri. Verilmezse DB satırı (yoksa env yedeği) okunur. */
  switches?: SocialSwitches;
};

export type SocialDraftCreateResult = {
  /** Yazılan (veya güncellenen) taslak sayısı. */
  created: number;
  /** Şalteri kapalı olduğu için **hiç yazılmayan** platformlar. */
  skipped: SocialPlatform[];
  /** Şalteri kapalı olduğu için içerik üretiminden düşen platformlar. */
  disabled: SocialPlatform[];
};

/**
 * Aynı gün + aynı (module, platform) için mükerrer DRAFT birikmez;
 * güncellenebilir satır varsa üzerine yazar.
 *
 * **Şalter kapısı:** kanal şalteri kapalıysa o platforma satır **yazılmaz**.
 * Uydurma taslak basıp "üretildi" demek yerine kapalı kanal dürüstçe sayılır.
 */
export async function createSocialDrafts(
  actorUserId: string,
  drafts: SocialDraft[],
  options: { switches?: SocialSwitches } = {},
): Promise<SocialDraftCreateResult> {
  const prisma = getPrisma();
  const dayStart = socialDayStartUtc();
  const switches = options.switches ?? (await readSocialSwitches());
  const writable: SocialDraft[] = [];
  const disabled: SocialPlatform[] = [];
  for (const draft of drafts) {
    if (isSocialPlatformEnabled(draft.platform, switches)) {
      writable.push(draft);
    } else {
      disabled.push(draft.platform);
    }
  }
  if (writable.length === 0) {
    return { created: 0, skipped: [], disabled };
  }
  try {
    await withPrismaTransientRetry(() =>
      prisma.$transaction(
        async (tx) => {
          for (const draft of writable) {
            const existing = await tx.socialPostQueueItem.findFirst({
              where: {
                module: draft.module,
                platform: draft.platform,
                createdAt: { gte: dayStart },
                status: { in: [...DRAFT_UPSERT_STATUSES] },
              },
              orderBy: { createdAt: "desc" },
            });
            if (existing) {
              await tx.socialPostQueueItem.update({
                where: { id: existing.id },
                data: {
                  title: draft.title,
                  body: draft.body,
                  imagePrompt: draft.imagePrompt,
                  targetUrl: draft.targetUrl,
                  status: "DRAFT",
                  lastError: "",
                  actorUserId,
                  nextRetryAt: null,
                  attempts: 0,
                  autoApproved: false,
                  scheduledAt: null,
                  externalPostId: null,
                  publishedAt: null,
                },
              });
            } else {
              await tx.socialPostQueueItem.create({
                data: {
                  module: draft.module,
                  platform: draft.platform,
                  title: draft.title,
                  body: draft.body,
                  imagePrompt: draft.imagePrompt,
                  targetUrl: draft.targetUrl,
                  status: "DRAFT",
                  actorUserId,
                },
              });
            }
          }
        },
        { maxWait: 10_000, timeout: 20_000 },
      ),
    );
  } catch (error) {
    logEvent({
      level: "warn",
      event: "social.queue.write_failed",
      errorName: prismaErrorLabel(error),
      reason: "draft_upsert",
      applied: false,
    });
    throw new ServiceUnavailableError("Sosyal masa yazılamadı.");
  }
  return { created: writable.length, skipped: [], disabled };
}

export type AutonomousDraftEntry = {
  draft: SocialDraft;
  /**
   * Geriye uyum için kabul edilir ancak **yok sayılır**: otonom üretim hiçbir
   * koşulda kendiliğinden yayına çıkmaz. Tüm satırlar `autoApproved: false` /
   * `DRAFT` doğar; yayın yalnız insan onayıyla (zamanlama/tek tık) başlar (SM-22).
   */
  autoApprove: boolean;
  lastError: string;
};

export type AutonomousDraftCreateResult = {
  created: number;
  autoApproved: number;
  /** Şalteri kapalı olduğu için yazılmayan platformlar. */
  disabled: SocialPlatform[];
};

/**
 * Tam Otonom üretim yazımı. `createSocialDrafts`'ın aynı-gün upsert disiplinini
 * korur; fark: otonom üretilen her satır **`autoApproved: false` / `DRAFT`** doğar.
 * Doğrulama notu `lastError` ile taşınır; yayın yalnız insan onayıyla başlar.
 * Otonom içerik hiçbir koşulda kendiliğinden canlıya çıkmaz (SM-22).
 *
 * Mevcut bir onaylı/zamanlı satıra dokunulmaz: insan veya önceki otonom turun
 * planı ezilmez (aynı modül+platform aynı gün yeniden üretilirse atlanır).
 */
export async function createAutonomousSocialDrafts(
  actorUserId: string,
  entries: readonly AutonomousDraftEntry[],
  options: { switches?: SocialSwitches; now?: Date } = {},
): Promise<AutonomousDraftCreateResult> {
  const prisma = getPrisma();
  const dayStart = socialDayStartUtc();
  const switches = options.switches ?? (await readSocialSwitches());
  const writable: AutonomousDraftEntry[] = [];
  const disabled: SocialPlatform[] = [];
  for (const entry of entries) {
    if (isSocialPlatformEnabled(entry.draft.platform, switches)) {
      writable.push(entry);
    } else {
      disabled.push(entry.draft.platform);
    }
  }
  if (writable.length === 0) {
    return { created: 0, autoApproved: 0, disabled };
  }
  let written: { created: number; autoApproved: number };
  try {
    // Sayaçlar transaction içinde tutulur: transient retry tüm callback'i yeniden
    // koşar; dış sayaçlar iki kez artardı.
    written = await withPrismaTransientRetry(() =>
      prisma.$transaction(
        async (tx) => {
          let created = 0;
          for (const entry of writable) {
            const { draft } = entry;
            const existing = await tx.socialPostQueueItem.findFirst({
              where: {
                module: draft.module,
                platform: draft.platform,
                createdAt: { gte: dayStart },
                status: { in: [...DRAFT_UPSERT_STATUSES] },
              },
              orderBy: { createdAt: "desc" },
            });
            // Zamanlanmış/onaylı mevcut satır korunur: otonom tur planı ezmez.
            if (existing && (existing.autoApproved || existing.scheduledAt)) {
              continue;
            }
            const data = {
              title: draft.title,
              body: draft.body,
              imagePrompt: draft.imagePrompt,
              targetUrl: draft.targetUrl,
              status: "DRAFT" as const,
              lastError: entry.lastError.slice(0, 500),
              actorUserId,
              nextRetryAt: null,
              attempts: 0,
              // İnsan onayı şart: otonom üretim hiçbir satırı yayına hazır yazmaz.
              autoApproved: false,
              scheduledAt: null,
              externalPostId: null,
              publishedAt: null,
            };
            if (existing) {
              await tx.socialPostQueueItem.update({ where: { id: existing.id }, data });
            } else {
              await tx.socialPostQueueItem.create({
                data: {
                  module: draft.module,
                  platform: draft.platform,
                  ...data,
                },
              });
            }
            created += 1;
          }
          return { created, autoApproved: 0 };
        },
        { maxWait: 10_000, timeout: 20_000 },
      ),
    );
  } catch (error) {
    logEvent({
      level: "warn",
      event: "social.queue.write_failed",
      errorName: prismaErrorLabel(error),
      reason: "autonomous_upsert",
      applied: false,
    });
    throw new ServiceUnavailableError("Sosyal masa yazılamadı.");
  }
  return { created: written.created, autoApproved: written.autoApproved, disabled };
}

/**
 * Bugün (TRT) bu özel gün mührüyle satır var mı?
 * ARCHIVED dışı her durum mükerrer sayılır — ikinci kutlama basılmaz.
 */
export async function hasSpecialDayDraftToday(dayId: string): Promise<boolean> {
  const prisma = getPrisma();
  const dayStart = socialDayStartUtc();
  const seal = specialDaySeal(dayId);
  const hit = await prisma.socialPostQueueItem.findFirst({
    where: {
      createdAt: { gte: dayStart },
      status: { not: "ARCHIVED" },
      imagePrompt: { contains: seal },
    },
    select: { id: true },
  });
  return hit != null;
}

export type SpecialDayDraftCreateResult =
  | {
      status: "created";
      created: number;
      disabled: SocialPlatform[];
      day: SocialSpecialDayOccurrence;
    }
  | {
      status: "skipped";
      reason: "already_exists" | "disabled" | "no_channels";
      day: SocialSpecialDayOccurrence | null;
      created: number;
      disabled: SocialPlatform[];
    };

/**
 * Özel gün taslağı yazar. Aynı gün + aynı mühür varsa yazmaz (mükerrer kutlama yok).
 * Modül paketi upsert'ına dokunmaz — ayrı satır açar (AI_TEZGAH paketini ezmez).
 * Kanal şalteri kapalı platformlar düşer.
 */
export async function createSpecialDayDrafts(
  actorUserId: string,
  day: SocialSpecialDayOccurrence,
  drafts: SocialDraft[],
  options: { switches?: SocialSwitches; autopilot?: boolean } = {},
): Promise<SpecialDayDraftCreateResult> {
  const switches = options.switches ?? (await readSocialSwitches());
  if (!switches.specialDaysEnabled) {
    return { status: "skipped", reason: "disabled", day, created: 0, disabled: [] };
  }
  // İnsan onayı şart (SM-22): `autopilot` dahil hiçbir üretim yolu satırları
  // onaylı/zamanı gelmiş yazmaz. Özel gün taslağı da DRAFT doğar; yayın yalnız
  // admin zamanlaması/tek tık onayıyla başlar.
  if (await hasSpecialDayDraftToday(day.id)) {
    return { status: "skipped", reason: "already_exists", day, created: 0, disabled: [] };
  }
  const writable: SocialDraft[] = [];
  const disabled: SocialPlatform[] = [];
  for (const draft of drafts) {
    if (isSocialPlatformEnabled(draft.platform, switches)) {
      writable.push(draft);
    } else {
      disabled.push(draft.platform);
    }
  }
  if (writable.length === 0) {
    return { status: "skipped", reason: "no_channels", day, created: 0, disabled };
  }
  const prisma = getPrisma();
  const seal = specialDaySeal(day.id);
  const dayStart = socialDayStartUtc();
  let created = 0;
  try {
    created = await withPrismaTransientRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const existing = await tx.socialPostQueueItem.findFirst({
            where: {
              createdAt: { gte: dayStart },
              status: { not: "ARCHIVED" },
              imagePrompt: { contains: seal },
            },
            select: { id: true },
          });
          if (existing) {
            return 0;
          }
          for (const draft of writable) {
            await tx.socialPostQueueItem.create({
              data: {
                module: draft.module,
                platform: draft.platform,
                title: draft.title,
                body: draft.body,
                imagePrompt: draft.imagePrompt,
                targetUrl: draft.targetUrl,
                status: "DRAFT",
                actorUserId,
                autoApproved: false,
                scheduledAt: null,
              },
            });
          }
          return writable.length;
        },
        { maxWait: 10_000, timeout: 20_000 },
      ),
    );
  } catch (error) {
    logEvent({
      level: "warn",
      event: "social.queue.write_failed",
      errorName: prismaErrorLabel(error),
      reason: "special_day_upsert",
      applied: false,
    });
    throw new ServiceUnavailableError("Özel gün taslağı yazılamadı.");
  }
  if (created === 0) {
    return { status: "skipped", reason: "already_exists", day, created: 0, disabled };
  }
  return { status: "created", created, disabled, day };
}

export async function saveSocialDraft(edit: SocialEdit, actorUserId?: string): Promise<void> {
  const prisma = getPrisma();
  const row = await prisma.socialPostQueueItem.findUnique({ where: { id: edit.id } });
  if (!row) {
    throw new NotFoundError("Taslak yok.");
  }
  if (row.status === "PUBLISHED") {
    throw new ConflictError("Yayınlanmış satır değişmez.");
  }
  if (row.status === "PUBLISHING") {
    throw new ConflictError("Yayınlanan satır değişmez.");
  }
  if (row.status === "ARCHIVED") {
    throw new ConflictError("Arşiv satırı değişmez.");
  }
  // Bayat sekme ezmesi: eşzamanlı yayın ya da düzenleme arasında gövde yazılmaz.
  const updated = await prisma.socialPostQueueItem.updateMany({
    where: { id: edit.id, status: { in: ["DRAFT", "FAILED", "PARTIAL", "BLOCKED", "RETRY"] } },
    data: {
      title: edit.title,
      body: edit.body,
      imageUrl: edit.imageUrl,
      imagePrompt: edit.imagePrompt,
      targetUrl: edit.targetUrl,
      lastError: "",
    },
  });
  if (updated.count === 0) {
    const current = await prisma.socialPostQueueItem.findUnique({ where: { id: edit.id } });
    if (current?.status === "PUBLISHED") {
      throw new ConflictError("Satır bu arada yayınlandı. Düzenleme yazılmadı.");
    }
    throw new ConflictError("Satır değişti. Sayfayı yenileyip tekrar deneyin.");
  }
  if (actorUserId) {
    await sealSocialAudit({
      actorUserId,
      action: "social.edit",
      target: edit.id,
      detail: `platform=${row.platform}; module=${row.module}`,
    });
  }
}

/**
 * Zamanlama: `autoApproved` açılır; cron `scheduledAt` gelince alır.
 * Geçmiş tarih gizli "hemen yayınla" kapısıdır; yalnız gelecek kabul edilir.
 */
export async function scheduleSocialQueueItem(edit: SocialScheduleEdit): Promise<{
  id: string;
  scheduledAt: string;
  autoApproved: boolean;
}> {
  const prisma = getPrisma();
  const row = await prisma.socialPostQueueItem.findUnique({ where: { id: edit.id } });
  if (!row) {
    throw new NotFoundError("Taslak yok.");
  }
  if (row.status === "PUBLISHED") {
    throw new ConflictError("Yayınlanmış satır zamanlanamaz.");
  }
  if (row.status === "PUBLISHING") {
    throw new ConflictError("Yayınlanan satır zamanlanamaz.");
  }
  if (row.status === "ARCHIVED") {
    throw new ConflictError("Arşiv satırı zamanlanamaz.");
  }
  const scheduledAt = new Date(edit.scheduledAt);
  if (!Number.isFinite(scheduledAt.getTime())) {
    throw new BadRequestError("Zamanlama tarihi geçersiz.");
  }
  const nextStatus: SocialPostStatus =
    row.status === "BLOCKED" || row.status === "RETRY" ? "DRAFT" : (row.status as SocialPostStatus);
  const updated = await prisma.socialPostQueueItem.updateMany({
    where: { id: edit.id, status: { notIn: ["PUBLISHING", "PUBLISHED", "ARCHIVED"] } },
    data: {
      scheduledAt,
      autoApproved: true,
      lastError: "",
      status: nextStatus,
    },
  });
  if (updated.count === 0) {
    throw new ConflictError("Bu satır zamanlanamaz. Durum değişti; yenileyip tekrar deneyin.");
  }
  return {
    id: edit.id,
    scheduledAt: scheduledAt.toISOString(),
    autoApproved: true,
  };
}

/** Cron için: onaylı + zamanı gelmiş satırlar (yeniden deneme penceresi dahil). */
export async function listDueSocialPublishIds(
  limit: number,
  switches?: SocialSwitches,
): Promise<string[]> {
  const take = Math.max(0, Math.min(limit, 20));
  if (take === 0) {
    return [];
  }
  const now = new Date();
  const rows = await getPrisma().socialPostQueueItem.findMany({
    where: {
      autoApproved: true,
      scheduledAt: { lte: now },
      status: { in: ["DRAFT", "FAILED", "PARTIAL", "BLOCKED", "RETRY"] },
      attempts: { lt: SOCIAL_MAX_PUBLISH_ATTEMPTS },
      OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
    },
    // `PARTIAL` sonra gelir: kısmi yayının eksik parçaları yeni satırı aç bırakmasın.
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
    take,
    select: { id: true, status: true, platform: true, attempts: true },
  });
  const publishableRows = rows.filter((row) => row.attempts < SOCIAL_MAX_PUBLISH_ATTEMPTS);
  // Kanal şalteri kapalıysa satır turdan **düşer**: ağ çağrısı yok, durum bozulmaz.
  // Filtre sorguda değil burada: şalter okuması zaten tek yerde (`readSocialSwitches`).
  if (!switches) {
    return publishableRows.map((row) => row.id);
  }
  return publishableRows.filter((row) => isSocialPlatformEnabled(row.platform, switches)).map((row) => row.id);
}

export async function publishSocialQueueItem(
  edit: SocialEdit,
  options: SocialPublishOptions = {},
): Promise<{
  published: boolean;
  status: SocialPostStatus;
  reason: string;
  externalPostId: string | null;
  nextRetryAt?: string | null;
}> {
  const prisma = getPrisma();
  const requestId = options.requestId;
  const row = await prisma.socialPostQueueItem.findUnique({ where: { id: edit.id } });
  if (!row) {
    throw new NotFoundError("Taslak yok.");
  }
  if (row.status === "PUBLISHED" || row.status === "PARTIAL") {
    // Ağ yeniden denemesi veya çift tık: ikinci platform çağrısı yapılmaz.
    // Kısmi yayında kalan parçalar varsa `resumeExternalId` ile devam edilir.
    const resume = row.platform === "X" ? row.externalPostId : null;
    const remaining = row.status === "PARTIAL" && row.platform === "X" && resume;
    if (!remaining) {
      return {
        published: row.status === "PUBLISHED",
        status: row.status as SocialPostStatus,
        reason:
          row.status === "PUBLISHED"
            ? "Bu satır zaten yayında."
            : "Kısmi yayın kayıtlı. Eksik parça yok veya platform devamı desteklemiyor.",
        externalPostId: row.externalPostId,
      };
    }
  }
  if (row.status === "PUBLISHING") {
    const ageMs = Date.now() - row.updatedAt.getTime();
    if (ageMs < STALE_PUBLISHING_MS) {
      throw new ConflictError("Bu satır şu an yayınlanıyor.");
    }
  }

  const issue = publishTextIssue(row.platform, edit.body);
  if (issue) {
    await prisma.socialPostQueueItem.update({
      where: { id: edit.id },
      data: {
        title: edit.title,
        body: edit.body,
        imageUrl: edit.imageUrl,
        imagePrompt: edit.imagePrompt,
        targetUrl: edit.targetUrl,
        lastError: issue,
      },
    });
    throw new BadRequestError(issue);
  }

  if (row.platform === "INSTAGRAM" && !edit.imageUrl && edit.imagePrompt.trim().length < 8) {
    const reason =
      "Instagram görsel ister. Görsel URL veya görsel üretim açıklaması girin; görselsiz paylaşım yazılmaz.";
    await prisma.socialPostQueueItem.update({
      where: { id: edit.id },
      data: {
        title: edit.title,
        body: edit.body,
        imageUrl: edit.imageUrl,
        imagePrompt: edit.imagePrompt,
        targetUrl: edit.targetUrl,
        lastError: reason,
      },
    });
    return { published: false, status: row.status as SocialPostStatus, reason, externalPostId: null };
  }

  if (row.attempts >= SOCIAL_MAX_PUBLISH_ATTEMPTS) {
    // Kök hata ezilmez: önceki `lastError` (son platform hatası) terminal mesajın
    // ekine taşınır. İkinci girişte tekrar önek eklenmez.
    const prior = row.lastError.trim();
    const alreadyTerminal = prior.startsWith(`En fazla ${SOCIAL_MAX_PUBLISH_ATTEMPTS}`);
    const reason = (
      prior && !alreadyTerminal
        ? `En fazla ${SOCIAL_MAX_PUBLISH_ATTEMPTS} yayın denemesi aşıldı — Son hata: ${prior}`
        : prior || `En fazla ${SOCIAL_MAX_PUBLISH_ATTEMPTS} yayın denemesi aşıldı.`
    ).slice(0, 500);
    await prisma.socialPostQueueItem.update({
      where: { id: edit.id },
      data: { status: "FAILED", lastError: reason, nextRetryAt: null },
    });
    logPublishAttempt({
      requestId,
      platform: row.platform,
      status: "FAILED",
      published: false,
      attempted: false,
      reason,
    });
    return { published: false, status: "FAILED", reason, externalPostId: row.externalPostId };
  }

  // Anahtar yok / deneme yapılmadıysa bu duruma geri döner (PUBLISHING asla kalmaz).
  const fallbackStatus: SocialPostStatus =
    row.status === "PARTIAL"
      ? "PARTIAL"
      : row.status === "FAILED" || row.status === "PUBLISHING" || row.status === "RETRY"
        ? "FAILED"
        : "DRAFT";
  const resumeExternalId =
    row.platform === "X" && (row.status === "PARTIAL" || Boolean(row.externalPostId))
      ? row.externalPostId
      : null;

  // Kanal şalteri kapalıysa ağa **hiç** çıkılmaz; durum ve deneme sayacı korunur.
  // Şalter açıldığında satır yayınlanabilir kalır (sahte başarı yazılmaz).
  // Kapı, takılı `PUBLISHING` süpürücüsünden **önce** durur: gereksiz yazma yok.
  const switches = options.switches ?? (await readSocialSwitches());
  if (!isSocialPlatformEnabled(row.platform, switches)) {
    const reason = `${row.platform} kanalı şalterde kapalı. Yayın denenmedi.`;
    await prisma.socialPostQueueItem.update({
      where: { id: edit.id },
      data: {
        title: edit.title,
        body: edit.body,
        imageUrl: edit.imageUrl,
        imagePrompt: edit.imagePrompt,
        targetUrl: edit.targetUrl,
        lastError: reason,
      },
    });
    logPublishAttempt({
      requestId,
      platform: row.platform,
      status: fallbackStatus,
      published: false,
      attempted: false,
      reason: "channel_disabled",
    });
    return {
      published: false,
      status: fallbackStatus,
      reason,
      externalPostId: resumeExternalId,
    };
  }

  // Takılı PUBLISHING → FAILED (güvenli toparlanma), sonra claim.
  const staleBefore = new Date(Date.now() - STALE_PUBLISHING_MS);
  await prisma.socialPostQueueItem.updateMany({
    where: { id: edit.id, status: "PUBLISHING", updatedAt: { lt: staleBefore } },
    data: {
      status: "FAILED",
      lastError: "Yayın takılı kaldı (zaman aşımı). Tekrar denenebilir.",
    },
  });

  const creds = readSocialCredentials(loadMergedSocialEnv());
  const health = await verifyConnection(row.platform, creds);
  if (!health.ok) {
    const reason = health.reason.slice(0, 500);
    const status: SocialPostStatus = health.attempted ? "BLOCKED" : fallbackStatus;
    const nextAttempts = row.attempts + 1;
    await prisma.socialPostQueueItem.update({
      where: { id: edit.id },
      data: {
        title: edit.title,
        body: edit.body,
        imageUrl: edit.imageUrl,
        imagePrompt: edit.imagePrompt,
        targetUrl: edit.targetUrl,
        status,
        lastError: reason,
        lastAttemptAt: new Date(),
        attempts: nextAttempts,
      },
    });
    logPublishAttempt({
      requestId,
      platform: row.platform,
      status,
      published: false,
      attempted: health.attempted,
      reason,
    });
    return { published: false, status, reason, externalPostId: resumeExternalId };
  }

  if (options.enforcePlatformHourlyLimit) {
    const hourly = await countPlatformPublishedSince(row.platform, socialHourStartUtc());
    if (hourly >= socialPlatformHourlyLimit()) {
      const reason = "Platform saatlik tavan doldu. Yayın ertelendi.";
      const nextRetryAt = new Date(Date.now() + 60 * 60 * 1000);
      await prisma.socialPostQueueItem.update({
        where: { id: edit.id },
        data: {
          lastError: reason,
          nextRetryAt,
          lastAttemptAt: new Date(),
          status: "RETRY",
        },
      });
      logPublishAttempt({
        requestId,
        platform: row.platform,
        status: "RETRY",
        published: false,
        attempted: false,
        reason: "platform_hourly_limit_reached",
      });
      return {
        published: false,
        status: "RETRY",
        reason: "platform_hourly_limit_reached",
        externalPostId: resumeExternalId,
        nextRetryAt: nextRetryAt.toISOString(),
      };
    }
  }

  const claimed = await prisma.socialPostQueueItem.updateMany({
    where: {
      id: edit.id,
      status: { in: [...SOCIAL_PUBLISHABLE_STATUSES] },
    },
    data: {
      status: "PUBLISHING",
      title: edit.title,
      body: edit.body,
      imageUrl: edit.imageUrl,
      imagePrompt: edit.imagePrompt,
      targetUrl: edit.targetUrl,
      lastError: "",
      lastAttemptAt: new Date(),
      attempts: { increment: 1 },
      nextRetryAt: null,
    },
  });
  if (claimed.count === 0) {
    const current = await prisma.socialPostQueueItem.findUnique({ where: { id: edit.id } });
    if (!current) {
      throw new NotFoundError("Taslak yok.");
    }
    if (current.status === "PUBLISHED") {
      throw new ConflictError("Bu satır zaten yayında.");
    }
    if (current.status === "PUBLISHING") {
      throw new ConflictError("Bu satır şu an yayınlanıyor.");
    }
    throw new ConflictError("Bu satır yayın için uygun değil.");
  }

  const attemptNumber = row.attempts + 1;
  let publishImageUrl = edit.imageUrl;
  let imageNote = "";
  // Instagram görselsiz yayınlanmaz. imagePrompt varsa görsel üretilip kovaya yazılır.
  if (row.platform === "INSTAGRAM" && !publishImageUrl) {
    if (!switches.channels.GEMINI) {
      // Gemini şalteri kapalıyken görsel üretimi hiç denenmez (SM-08): satır net
      // BLOCKED + açık mesajla insan müdahalesine düşer, sessiz model çağrısı yok.
      const reason =
        "Gemini şalteri kapalı; Instagram görseli üretilemez. Görselsiz Instagram yayını yazılmaz — şalteri aç veya görsel URL gir.";
      await prisma.socialPostQueueItem.updateMany({
        where: { id: edit.id, status: "PUBLISHING" },
        data: {
          status: "BLOCKED",
          lastError: reason,
          nextRetryAt: null,
        },
      });
      logPublishAttempt({
        requestId,
        platform: row.platform,
        status: "BLOCKED",
        published: false,
        attempted: false,
        reason: "instagram_image_gemini_disabled",
      });
      return { published: false, status: "BLOCKED", reason, externalPostId: resumeExternalId };
    }
    const generated = await generateSocialImage({
      prompt: edit.imagePrompt,
      // Otonom yayında kullanıcı kimliği yoktur: sahte `social-desk` kimliği FK
      // ihlaliyle kullanım kaydını kaybettiriyordu. `null` FK-güvenli (SM-11).
      actorId: options.actorUserId ?? process.env.SUPER_ADMIN_USER_ID ?? null,
    });
    if (!generated.ok) {
      const reason = generated.reason.slice(0, 500);
      await prisma.socialPostQueueItem.updateMany({
        where: { id: edit.id, status: "PUBLISHING" },
        data: {
          status: "BLOCKED",
          lastError: reason,
          nextRetryAt: null,
        },
      });
      logPublishAttempt({
        requestId,
        platform: row.platform,
        status: "BLOCKED",
        published: false,
        attempted: generated.attempted,
        reason: "instagram_image_unavailable",
      });
      return { published: false, status: "BLOCKED", reason, externalPostId: resumeExternalId };
    }
    publishImageUrl = generated.imageUrl;
    imageNote = ` Görsel üretildi (${generated.model}).`;
    // Görsel URL platform publish'ten **önce** kalıcı yazılır (SM-08): publish
    // throw ederse retry ikinci kez görsel üretmez — maliyet ve hız tavanı korunur.
    await prisma.socialPostQueueItem.updateMany({
      where: { id: edit.id, status: "PUBLISHING" },
      data: { imageUrl: publishImageUrl },
    });
  }

  let outcome: SocialPublishOutcome;
  try {
    outcome = await publishSocialDraft(
      {
        platform: row.platform,
        title: edit.title,
        body: edit.body,
        imageUrl: publishImageUrl,
        targetUrl: edit.targetUrl,
        existingExternalPostIds: resumeExternalId,
      },
      creds,
    );
  } catch {
    const reason = "Yayın çağrısı tamamlanamadı.";
    await prisma.socialPostQueueItem.updateMany({
      where: { id: edit.id, status: "PUBLISHING" },
      data: {
        status: "FAILED",
        lastError: reason,
        externalPostId: resumeExternalId,
      },
    });
    logPublishAttempt({
      requestId,
      platform: row.platform,
      status: "FAILED",
      published: false,
      attempted: true,
      reason,
    });
    return { published: false, status: "FAILED", reason, externalPostId: resumeExternalId };
  }

  if (outcome.ok) {
    await prisma.socialPostQueueItem.updateMany({
      where: { id: edit.id, status: "PUBLISHING" },
      data: {
        status: "PUBLISHED",
        externalPostId: outcome.externalPostId,
        imageUrl: publishImageUrl,
        lastError: "",
        publishedAt: new Date(),
        nextRetryAt: null,
      },
    });
    logPublishAttempt({
      requestId,
      platform: row.platform,
      status: "PUBLISHED",
      published: true,
      attempted: outcome.attempted,
      reason: "",
    });
    const actorUserId = options.actorUserId?.trim() ?? "";
    const autoActor = process.env.SUPER_ADMIN_USER_ID?.trim() ?? "";
    if (actorUserId) {
      await sealSocialAudit({
        actorUserId,
        action: "social.publish",
        target: edit.id,
        detail: `platform=${row.platform}; externalPostId=${outcome.externalPostId ?? ""}`,
      });
    } else if (autoActor) {
      // Otonom cron actor vermez; env tanımlıysa ayrı eylemle iz satırı açılır (sahte manuel yayın değil).
      await sealSocialAudit({
        actorUserId: autoActor,
        action: "social.publish.auto",
        target: edit.id,
        detail: `platform=${row.platform}; externalPostId=${outcome.externalPostId ?? ""}`,
      });
    }
    return {
      published: true,
      status: "PUBLISHED",
      reason: "",
      externalPostId: outcome.externalPostId,
    };
  }

  if (outcome.partial && outcome.externalPostId) {
    await prisma.socialPostQueueItem.updateMany({
      where: { id: edit.id, status: "PUBLISHING" },
      data: {
        status: "PARTIAL",
        lastError: outcome.reason.slice(0, 500),
        externalPostId: outcome.externalPostId,
        publishedAt: row.publishedAt ?? new Date(),
        nextRetryAt: outcome.rateLimited
          ? new Date(Date.now() + (outcome.retryAfterMs ?? defaultBackoffMs(attemptNumber)))
          : null,
      },
    });
    logPublishAttempt({
      requestId,
      platform: row.platform,
      status: "PARTIAL",
      published: false,
      attempted: outcome.attempted,
      reason: outcome.reason,
    });
    return {
      published: false,
      status: "PARTIAL",
      reason: outcome.reason,
      externalPostId: outcome.externalPostId,
    };
  }

  // Kalıcı izin/kimlik/obje hatası (400/401/403): otomatik retry anlamsızdır —
  // satır BLOCKED olur, `nextRetryAt` yazılmaz, insan müdahalesi gerekir (SM-20).
  if (outcome.permanent) {
    const reason = `${outcome.reason.slice(0, 400)}${imageNote}`.slice(0, 500);
    await prisma.socialPostQueueItem.updateMany({
      where: { id: edit.id, status: "PUBLISHING" },
      data: {
        status: "BLOCKED",
        lastError: reason,
        externalPostId: outcome.externalPostId ?? resumeExternalId,
        imageUrl: publishImageUrl,
        nextRetryAt: null,
      },
    });
    logPublishAttempt({
      requestId,
      platform: row.platform,
      status: "BLOCKED",
      published: false,
      attempted: outcome.attempted,
      reason: outcome.reason,
    });
    return {
      published: false,
      status: "BLOCKED",
      reason,
      externalPostId: outcome.externalPostId ?? resumeExternalId,
    };
  }

  if (outcome.rateLimited && attemptNumber < SOCIAL_MAX_PUBLISH_ATTEMPTS) {
    const retryAfterMs = outcome.retryAfterMs ?? defaultBackoffMs(attemptNumber);
    const nextRetryAt = new Date(Date.now() + retryAfterMs);
    await prisma.socialPostQueueItem.updateMany({
      where: { id: edit.id, status: "PUBLISHING" },
      data: {
        status: "RETRY",
        lastError: `${outcome.reason.slice(0, 400)}${imageNote}`.slice(0, 500),
        externalPostId: outcome.externalPostId ?? resumeExternalId,
        imageUrl: publishImageUrl,
        nextRetryAt,
      },
    });
    logPublishAttempt({
      requestId,
      platform: row.platform,
      status: "RETRY",
      published: false,
      attempted: outcome.attempted,
      reason: outcome.reason,
    });
    return {
      published: false,
      status: "RETRY",
      reason: outcome.reason,
      externalPostId: outcome.externalPostId ?? resumeExternalId,
      nextRetryAt: nextRetryAt.toISOString(),
    };
  }

  const status: SocialPostStatus = outcome.attempted ? "FAILED" : fallbackStatus;
  await prisma.socialPostQueueItem.updateMany({
    where: { id: edit.id, status: "PUBLISHING" },
    data: {
      status,
      lastError: `${outcome.reason.slice(0, 400)}${imageNote}`.slice(0, 500),
      externalPostId: outcome.externalPostId ?? resumeExternalId,
      imageUrl: publishImageUrl,
      nextRetryAt: null,
    },
  });
  logPublishAttempt({
    requestId,
    platform: row.platform,
    status,
    published: false,
    attempted: outcome.attempted,
    reason: outcome.reason,
  });
  return {
    published: false,
    status,
    reason: outcome.reason,
    externalPostId: outcome.externalPostId ?? resumeExternalId,
  };
}

/**
 * Inngest tekil adım: kuyruk satırını mevcut metinle otonom yayınlar.
 * Kanal şalteri kapalıysa `channel_disabled` ile temiz çıkar (ağ çağrısı yok).
 */
export async function publishDueSocialQueueItem(
  id: string,
  options: { switches?: SocialSwitches } = {},
): Promise<{
  published: boolean;
  status: SocialPostStatus;
  reason: string;
  externalPostId: string | null;
  skipped?: string;
  nextRetryAt?: string | null;
}> {
  const row = await getPrisma().socialPostQueueItem.findUnique({ where: { id } });
  if (!row) {
    return {
      published: false,
      status: "FAILED",
      reason: "Taslak yok.",
      externalPostId: null,
      skipped: "not_found",
    };
  }
  if (row.attempts >= SOCIAL_MAX_PUBLISH_ATTEMPTS) {
    return {
      published: false,
      status: row.status as SocialPostStatus,
      reason: `En fazla ${SOCIAL_MAX_PUBLISH_ATTEMPTS} yayın denemesi aşıldı.`,
      externalPostId: row.externalPostId,
      skipped: "publish_attempts_exhausted",
    };
  }
  if (!row.autoApproved || !row.scheduledAt || row.scheduledAt.getTime() > Date.now()) {
    return {
      published: false,
      status: row.status as SocialPostStatus,
      reason: "Henüz zamanı gelmedi.",
      externalPostId: row.externalPostId,
      skipped: "not_due",
    };
  }
  if (row.nextRetryAt && row.nextRetryAt.getTime() > Date.now()) {
    return {
      published: false,
      status: row.status as SocialPostStatus,
      reason: "Yeniden deneme penceresi bekleniyor.",
      externalPostId: row.externalPostId,
      skipped: "retry_wait",
      nextRetryAt: row.nextRetryAt.toISOString(),
    };
  }
  // Kanal şalteri kapalıysa otonom tur **hiç** başlamaz: günlük slot yakılmaz,
  // satır durumu bozulmaz. Şalter açılınca aynı satır yayınlanabilir kalır.
  const switches = options.switches ?? (await readSocialSwitches());
  if (!isSocialPlatformEnabled(row.platform, switches)) {
    return {
      published: false,
      status: row.status as SocialPostStatus,
      reason: `${row.platform} kanalı şalterde kapalı. Yayın denenmedi.`,
      externalPostId: row.externalPostId,
      skipped: "channel_disabled",
    };
  }
  // Günlük tavan tekil adımda yeniden okunur: cron listesi ile yayın arasında
  // diğer adımlar tavanı doldurabilir.
  const dailyLimit = socialDailyLimit();
  const publishedToday = await countPublishedToday();
  if (publishedToday >= dailyLimit) {
    return {
      published: false,
      status: row.status as SocialPostStatus,
      reason: "Günlük tavan doldu. Yayın ertelendi.",
      externalPostId: row.externalPostId,
      skipped: "daily_limit_reached",
    };
  }
  // Atomik rezervasyon: iki eşzamanlı tekil adım aynı slotu yakamaz.
  const reservation = await reserveSocialDailyPublish(dailyLimit);
  if (!reservation.allowed) {
    return {
      published: false,
      status: row.status as SocialPostStatus,
      reason: "Günlük tavan doldu. Yayın ertelendi.",
      externalPostId: row.externalPostId,
      skipped: "daily_limit_reached",
    };
  }
  const outcome = await publishSocialQueueItem(
    {
      id: row.id,
      title: row.title,
      body: row.body,
      imageUrl: row.imageUrl,
      imagePrompt: row.imagePrompt,
      targetUrl: row.targetUrl,
    },
    { enforcePlatformHourlyLimit: true, requestId: `autopublish:${id}`, switches },
  );
  // Deneme platforma hiç çıkmadıysa (anahtar yok, metin reddi, kilit) slot yakılmaz.
  if (!outcome.published && outcome.status !== "PARTIAL" && outcome.status !== "PUBLISHED") {
    await releaseSocialDailyPublish();
  }
  return outcome;
}

export async function countPublishedToday(): Promise<number> {
  return getPrisma().socialPostQueueItem.count({
    where: {
      status: { in: ["PUBLISHED", "PARTIAL"] },
      publishedAt: { gte: socialDayStartUtc() },
    },
  });
}

/**
 * Günlük tavan rezervasyonu — **atomik** ve kuyruktan bağımsız.
 *
 * Neden kuyruk satırı yetmez: arşiv/silme `PUBLISHED` sayımını düşürür, yani
 * tavan bir UI eylemle geri açılır. `funnel_daily_counters` `(day, step)` birincil
 * anahtarı tek `INSERT … ON CONFLICT DO UPDATE … WHERE count < limit` ile
 * yarışsız artırılır; tavan dolunca hiçbir satır yazılmaz.
 */
export async function reserveSocialDailyPublish(limit: number): Promise<{ allowed: boolean; used: number }> {
  const prisma = getPrisma();
  const day = socialDayStartUtc();
  try {
    const rows = await prisma.$queryRaw<Array<{ count: number }>>`
      INSERT INTO "funnel_daily_counters" ("day", "step", "count")
      VALUES (${day}::date, ${SOCIAL_PUBLISH_REQUESTED_COUNT_KEY}, 1)
      ON CONFLICT ("day", "step") DO UPDATE
        SET "count" = "funnel_daily_counters"."count" + 1
        WHERE "funnel_daily_counters"."count" < ${limit}
      RETURNING "count"
    `;
    const used = rows[0] ? Number(rows[0].count) : 0;
    // Çakışma + WHERE false → hiç satır dönmez; o an tavan doludur.
    return { allowed: rows.length > 0 && used <= limit, used };
  } catch (error) {
    // Sayaç yazılamazsa fail-closed: otonom yayın yapılmaz (uydurma izin yok).
    logEvent({
      level: "error",
      event: "social.publish.reserve_failed",
      errorName: error instanceof Error ? error.name : "Error",
      reason: "daily_cap_unavailable",
    });
    return { allowed: false, used: 0 };
  }
}

/** Rezervasyon sayacı bugünkü değeri. Okuma düşerse 0 döner (fail-open değil: tavan yine kuyruktan okunur). */
export async function readSocialDailyReservations(): Promise<number> {
  try {
    const row = await getPrisma().funnelDailyCounter.findUnique({
      where: {
        day_step: { day: socialDayStartUtc(), step: SOCIAL_PUBLISH_REQUESTED_COUNT_KEY },
      },
      select: { count: true },
    });
    return row?.count ?? 0;
  } catch {
    return 0;
  }
}

/** Rezervasyonu geri ver: deneme platforma hiç çıkmadıysa gün yakılmaz. */
export async function releaseSocialDailyPublish(): Promise<void> {
  try {
    await getPrisma().$executeRaw`
      UPDATE "funnel_daily_counters"
         SET "count" = GREATEST("count" - 1, 0)
       WHERE "day" = ${socialDayStartUtc()}::date
         AND "step" = ${SOCIAL_PUBLISH_REQUESTED_COUNT_KEY}
    `;
  } catch {
    // Geri verme hatası yayını düşürmez; gün bir slot eksik kalır (güvenli taraf).
  }
}

/** Platform saatlik tavan sayacı — otonom üretim "tavan dolu mu" diye sorar. */
export async function countSocialPlatformPublishedSinceHour(
  platform: SocialPlatform,
): Promise<number> {
  return countPlatformPublishedSince(platform, socialHourStartUtc());
}

/**
 * Üretim freni: terminal olmayan kuyruk satırı sayısı.
 * DRAFT/PUBLISHING/RETRY/PARTIAL/BLOCKED aktiftir; FAILED ise deneme hakkı
 * kaldıysa hâlâ insan/otomasyon ilgisi ister. Tek satır bile varsa yeni otonom
 * üretim yapılmaz — önce insan onayı/temizliği (SM-03).
 */
export async function countActiveSocialQueueRows(): Promise<number> {
  const prisma = getPrisma();
  const [openRows, retryableFailures] = await Promise.all([
    prisma.socialPostQueueItem.count({
      where: {
        status: { in: ["DRAFT", "PUBLISHING", "RETRY", "PARTIAL", "BLOCKED"] },
      },
    }),
    prisma.socialPostQueueItem.count({
      where: {
        status: "FAILED",
        attempts: { lt: SOCIAL_MAX_PUBLISH_ATTEMPTS },
      },
    }),
  ]);
  return openRows + retryableFailures;
}

/**
 * Günlük **üretim** tavanı sayacı — yayın sayısından bağımsız.
 * Bugün (TRT) açılan kuyruk satırlarının tekil modül sayısı; özel gün mühürlü
 * satırlar modül paketi sayımına girmez (rotasyon imleciyle aynı ayrım).
 * Migration'sız yaklaşım: `createdAt` + gün başlangıcı + tekil modül.
 */
export async function countProducedModulePackagesToday(): Promise<number> {
  const rows = await getPrisma().socialPostQueueItem.findMany({
    where: {
      createdAt: { gte: socialDayStartUtc() },
      module: { in: ["AI_TEZGAH", "COMMERCE", "TUBITAK_1507", "WEB_TETKIK", "CAREER_COACH"] },
      NOT: { imagePrompt: { contains: SOCIAL_SPECIAL_DAY_SEAL_PREFIX } },
    },
    select: { module: true },
  });
  return new Set(rows.map((row) => row.module)).size;
}

async function countPlatformPublishedSince(
  platform: string,
  since: Date,
): Promise<number> {
  return getPrisma().socialPostQueueItem.count({
    where: {
      platform: platform as "LINKEDIN" | "INSTAGRAM" | "FACEBOOK" | "X",
      status: { in: ["PUBLISHED", "PARTIAL"] },
      publishedAt: { gte: since },
    },
  });
}

function logPublishAttempt(input: {
  requestId?: string;
  platform: string;
  status: SocialPostStatus;
  published: boolean;
  attempted: boolean;
  reason: string;
}): void {
  logEvent({
    level: input.published ? "info" : "warn",
    event: input.published ? "social.publish.ok" : "social.publish.failed",
    requestId: input.requestId,
    action: input.platform,
    purpose: input.status,
    applied: input.attempted,
    reason: input.reason.slice(0, 200) || undefined,
  });
}

async function sealSocialAudit(input: {
  actorUserId: string;
  action: "social.publish" | "social.publish.auto" | "social.edit" | "social.archive";
  target: string;
  detail: string;
}): Promise<void> {
  const sealed = await writeSuperAdminAudit(bindSuperAdminAuditWriter(getPrisma()), input);
  if (!sealed) {
    throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
  }
}
