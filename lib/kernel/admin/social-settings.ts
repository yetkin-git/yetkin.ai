import "server-only";

/**
 * Canlı şalterlerin kalıcı katmanı.
 *
 * Tek satır (`id = "social-engine"`). Satır yoksa env yedeği devreye girer
 * (`social-policy.ts` saf kararı verir). Yazma denetim mührü bırakır: şalter
 * değişimi jetonsuz bir iz bırakır, sessiz geçiş yoktur.
 */

import { getPrisma } from "@/lib/kernel/db";
import {
  SUPER_ADMIN_AUDIT_SEAL_MISSED,
  writeSuperAdminAudit,
} from "@/lib/kernel/admin/audit-log";
import { bindSuperAdminAuditWriter } from "@/lib/kernel/admin/prisma-super-admin-audit";
import {
  readSocialEnvSwitches,
  resolveSocialSwitches,
  type SocialSettingsPatch,
  type SocialSettingsRow,
  type SocialSwitches,
} from "@/lib/kernel/admin/social-policy";
import { ConflictError } from "@/lib/kernel/http/errors";
import { logEvent } from "@/lib/kernel/observability/log";

/** Sabit satır kimliği ve anahtarı. İkinci ayar satırı açılmaz. */
export const SOCIAL_SETTINGS_ID = "social-engine" as const;
export const SOCIAL_SETTINGS_KEY = "SOCIAL_SETTINGS" as const;

/**
 * Şalterleri okur. DB satırı varsa o kazanır; okuma düşerse **env yedeğine** iner
 * (panel kapalı diye zamanlı yayın sessizce susmaz; tersi de olmaz: env kapalıysa kapalı).
 */
export async function readSocialSwitches(): Promise<SocialSwitches> {
  const env = readSocialEnvSwitches();
  try {
    const row = await getPrisma().socialSettings.findUnique({
      where: { id: SOCIAL_SETTINGS_ID },
      select: {
        autopublishEnabled: true,
        metaEnabled: true,
        linkedinEnabled: true,
        xEnabled: true,
        geminiAutoReplyEnabled: true,
        autoReplyConfidenceFloor: true,
        specialDaysEnabled: true,
      },
    });
    return resolveSocialSwitches(row, undefined);
  } catch (error) {
    logEvent({
      level: "warn",
      event: "social.settings.read_fallback",
      errorName: error instanceof Error ? error.name : "Error",
      reason: "env_fallback",
      applied: false,
    });
    return env;
  }
}

/** Yazma. Dönüş: kaydedilmiş satır (istemci tahmini değil, DB'nin gerçeği). Mühür yoksa geri alınır. */
export async function updateSocialSettings(input: {
  actorUserId: string;
  patch: SocialSettingsPatch;
}): Promise<SocialSettingsRow> {
  const prisma = getPrisma();
  const fallback = readSocialEnvSwitches();
  return prisma.$transaction(async (tx) => {
    const saved = await tx.socialSettings.upsert({
      where: { id: SOCIAL_SETTINGS_ID },
      create: {
        id: SOCIAL_SETTINGS_ID,
        key: SOCIAL_SETTINGS_KEY,
        autopublishEnabled: input.patch.autopublishEnabled ?? false,
        metaEnabled: input.patch.metaEnabled ?? true,
        linkedinEnabled: input.patch.linkedinEnabled ?? true,
        xEnabled: input.patch.xEnabled ?? true,
        geminiAutoReplyEnabled: input.patch.geminiAutoReplyEnabled ?? false,
        autoReplyConfidenceFloor:
          input.patch.autoReplyConfidenceFloor ?? fallback.autoReplyConfidenceFloor,
        specialDaysEnabled: input.patch.specialDaysEnabled ?? true,
        updatedBy: input.actorUserId,
      },
      update: {
        ...(input.patch.autopublishEnabled !== undefined
          ? { autopublishEnabled: input.patch.autopublishEnabled }
          : {}),
        ...(input.patch.metaEnabled !== undefined ? { metaEnabled: input.patch.metaEnabled } : {}),
        ...(input.patch.linkedinEnabled !== undefined
          ? { linkedinEnabled: input.patch.linkedinEnabled }
          : {}),
        ...(input.patch.xEnabled !== undefined ? { xEnabled: input.patch.xEnabled } : {}),
        ...(input.patch.geminiAutoReplyEnabled !== undefined
          ? { geminiAutoReplyEnabled: input.patch.geminiAutoReplyEnabled }
          : {}),
        ...(input.patch.autoReplyConfidenceFloor !== undefined
          ? { autoReplyConfidenceFloor: input.patch.autoReplyConfidenceFloor }
          : {}),
        ...(input.patch.specialDaysEnabled !== undefined
          ? { specialDaysEnabled: input.patch.specialDaysEnabled }
          : {}),
        updatedBy: input.actorUserId,
      },
      select: {
        autopublishEnabled: true,
        metaEnabled: true,
        linkedinEnabled: true,
        xEnabled: true,
        geminiAutoReplyEnabled: true,
        autoReplyConfidenceFloor: true,
        specialDaysEnabled: true,
      },
    });

    const detail = [
      `autopublish=${saved.autopublishEnabled ? "on" : "off"}`,
      `linkedin=${saved.linkedinEnabled ? "on" : "off"}`,
      `meta=${saved.metaEnabled ? "on" : "off"}`,
      `x=${saved.xEnabled ? "on" : "off"}`,
      `gemini=${saved.geminiAutoReplyEnabled ? "on" : "off"}`,
      `floor=${saved.autoReplyConfidenceFloor}`,
      `specialDays=${saved.specialDaysEnabled ? "on" : "off"}`,
    ].join(" · ");
    const sealed = await writeSuperAdminAudit(bindSuperAdminAuditWriter(tx), {
      actorUserId: input.actorUserId,
      action: "social.settings",
      target: SOCIAL_SETTINGS_ID,
      detail,
    });
    if (!sealed) {
      throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
    }
    return saved;
  });
}

/** L1/L2 yanıt gönderiminin denetim izi. Jeton ve metin yazılmaz. */
export async function sealSocialReplyAudit(input: {
  actorUserId: string;
  action: "social.reply.auto" | "social.reply.admin";
  target: string;
  detail: string;
}): Promise<void> {
  await sealSocialAudit(input);
}

async function sealSocialAudit(input: {
  actorUserId: string;
  action: "social.settings" | "social.reply.auto" | "social.reply.admin";
  target: string;
  detail: string;
}): Promise<void> {
  const sealed = await writeSuperAdminAudit(bindSuperAdminAuditWriter(getPrisma()), input);
  if (!sealed) {
    throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
  }
}
