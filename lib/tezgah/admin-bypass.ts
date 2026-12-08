import "server-only";

import { writeSuperAdminAudit } from "@/lib/kernel/admin/audit-log";
import { bindSuperAdminAuditWriter } from "@/lib/kernel/admin/prisma-super-admin-audit";
import { isSuperAdminActor } from "@/lib/kernel/auth/super-admin";
import { getPrisma } from "@/lib/kernel/db";
import { logEvent } from "@/lib/kernel/observability/log";

/**
 * Tezgâh / Hosted Sites ürün muafiyeti.
 * Prisma `role` kolonu yok. Tek kapı `isSuperAdminActor`.
 * Misafir kovası (`guest: true`) ve `guest:` konu anahtarı asla açılmaz.
 */

export type TezgahBypassActor = {
  userId: string;
  guest?: boolean;
  email?: string | null;
  emailConfirmedAt?: string | null;
};

export type TezgahAdminBypassAction =
  | "quota.peek"
  | "quota.consume"
  | "quota.paid"
  | "tetkik.domain"
  | "template.download"
  | "template.paid"
  | "hosting.publish"
  | "hosting.domain"
  | "hosting.revise";

/** Hosted Sites admin yayını — PayTR aboneliği yazılmaz; süre uzak tutulur. */
export const TEZGAH_HOSTING_ADMIN_ENDS_AT = new Date("9999-12-31T00:00:00.000Z");

export function hasTezgahAdminBypass(actor: TezgahBypassActor): boolean {
  if (actor.guest === true) {
    return false;
  }
  const id = actor.userId?.trim() ?? "";
  if (!id || id.startsWith("guest:")) {
    return false;
  }
  return isSuperAdminActor({
    id,
    email: actor.email,
    emailConfirmedAt: actor.emailConfirmedAt,
  });
}

/** Yapılandırılmış ürün bypass günlüğü. E-posta / token yazılmaz. */
export function recordTezgahAdminBypass(input: {
  userId: string;
  action: TezgahAdminBypassAction;
  reason?: string;
}): void {
  logEvent({
    level: "info",
    event: "tezgah.admin_bypass",
    userId: input.userId,
    action: input.action,
    reason: input.reason,
    applied: true,
  });
}

/**
 * Hosting durum yazımları için ek mühür.
 * `SUPER_ADMIN_USER_ID` eşleşmezse satır açılmaz; ürün akışı engellenmez.
 */
export async function sealTezgahHostingAdminAudit(input: {
  actorUserId: string;
  action: "tezgah.hosting.publish" | "tezgah.hosting.domain" | "tezgah.hosting.revise";
  target: string;
  detail: string;
}): Promise<void> {
  recordTezgahAdminBypass({
    userId: input.actorUserId,
    action:
      input.action === "tezgah.hosting.publish"
        ? "hosting.publish"
        : input.action === "tezgah.hosting.domain"
          ? "hosting.domain"
          : "hosting.revise",
    reason: input.detail.slice(0, 120),
  });
  try {
    await writeSuperAdminAudit(bindSuperAdminAuditWriter(getPrisma()), {
      actorUserId: input.actorUserId,
      action: input.action,
      target: input.target,
      detail: input.detail,
    });
  } catch {
    // Mühür yazılamasa da erişim kararı geri alınmaz (ürün muafiyeti, nakit satır yok).
  }
}
