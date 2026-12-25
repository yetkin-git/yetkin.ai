import "server-only";

import { SUPER_ADMIN_AUDIT_SEAL_MISSED, writeSuperAdminAudit } from "@/lib/kernel/admin/audit-log";
import { bindSuperAdminAuditWriter } from "@/lib/kernel/admin/prisma-super-admin-audit";
import { isSupabaseUserId } from "@/lib/kernel/auth/ids";
import { isSuperAdminActor, type SuperAdminActor } from "@/lib/kernel/auth/super-admin";
import { getPrisma } from "@/lib/kernel/db";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/kernel/http/errors";
import type { PublicLeadAdminRow } from "@/lib/kernel/admin/public-lead-parse";
import { summarizePublicLeadContext } from "@/lib/kernel/admin/public-lead-parse";
import {
  isPublicLeadSource,
  isPublicLeadStatus,
  type PublicLeadStatus,
} from "@/lib/kernel/public-lead";

export { parsePublicLeadPatchBody } from "@/lib/kernel/admin/public-lead-parse";

export async function patchPublicLeadStatus(input: {
  actor: SuperAdminActor;
  id: string;
  status: PublicLeadStatus;
}): Promise<PublicLeadAdminRow> {
  if (!isSupabaseUserId(input.actor.id) || !isSuperAdminActor(input.actor)) {
    throw new ForbiddenError("Süper yönetici gerekli.");
  }
  const id = input.id.trim();
  if (!/^[A-Za-z0-9_-]{8,40}$/u.test(id)) {
    throw new BadRequestError("Lead kimliği geçersiz.");
  }
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.publicLead.findUnique({
      where: { id },
      select: { id: true, status: true, source: true },
    });
    if (!existing) {
      throw new NotFoundError("Lead bulunamadı.");
    }
    const row = await tx.publicLead.update({
      where: { id },
      data: { status: input.status },
      select: {
        id: true,
        email: true,
        source: true,
        status: true,
        marketingConsent: true,
        contextJson: true,
        createdAt: true,
      },
    });
    if (!isPublicLeadSource(row.source) || !isPublicLeadStatus(row.status)) {
      throw new ConflictError("Lead kaydı beklenen whitelist dışında.");
    }
    const sealed = await writeSuperAdminAudit(bindSuperAdminAuditWriter(tx), {
      actorUserId: input.actor.id,
      action: "offer_request_status",
      target: `public-lead:${id}`,
      detail: `public_lead · ${existing.source} · ${existing.status}→${input.status}`,
    });
    if (!sealed) {
      throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
    }
    return {
      id: row.id,
      email: row.email,
      source: row.source,
      status: row.status,
      marketingConsent: row.marketingConsent,
      contextSummary: summarizePublicLeadContext(row.contextJson),
      createdAt: row.createdAt.toISOString(),
    };
  });
}
