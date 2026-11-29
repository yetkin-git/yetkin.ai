import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import {
  SUPER_ADMIN_AUDIT_SEAL_MISSED,
  writeSuperAdminAudit,
} from "@/lib/kernel/admin/audit-log";
import { bindSuperAdminAuditWriter } from "@/lib/kernel/admin/prisma-super-admin-audit";
import { sendAuthHtmlMail } from "@/lib/kernel/auth/confirmation-mail";
import { isSupabaseUserId } from "@/lib/kernel/auth/ids";
import { isSuperAdminActor, type SuperAdminActor } from "@/lib/kernel/auth/super-admin";
import { getPrisma } from "@/lib/kernel/db";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/kernel/http/errors";
import { listSupportQueue, type SupportThreadView } from "@/lib/kernel/support/store";
import {
  SUPPORT_OUTBOUND_HEADERS,
  SUPPORT_TEXT_BODY_MAX,
  type SupportThreadStatus,
} from "@/lib/kernel/support/types";

function clipDraft(value: string): string {
  return value.replace(/\u0000/g, "").trim().slice(0, SUPPORT_TEXT_BODY_MAX);
}

function outboundExternalId(threadId: string): string {
  const salt = randomBytes(8).toString("hex");
  const digest = createHash("sha256")
    .update(`${threadId}|${salt}|${Date.now()}`, "utf8")
    .digest("hex")
    .slice(0, 40);
  return `out:${digest}`;
}

function assertAdmin(actor: SuperAdminActor): void {
  if (!isSupabaseUserId(actor.id) || !isSuperAdminActor(actor)) {
    throw new ForbiddenError("Süper yönetici gerekli.");
  }
}

async function loadThreadView(threadId: string): Promise<SupportThreadView> {
  const page = await listSupportQueue({ status: "ALL", page: 1, pageSize: 50 });
  const found = page.items.find((item) => item.id === threadId);
  if (found) {
    return found;
  }
  const prisma = getPrisma();
  const row = await prisma.supportThread.findUnique({
    where: { id: threadId },
    include: {
      messages: {
        orderBy: { receivedAt: "desc" },
        take: 8,
        select: { textBody: true, direction: true, status: true, aiDraft: true },
      },
    },
  });
  if (!row) {
    throw new NotFoundError("Destek konuşması bulunamadı.");
  }
  const inbound = row.messages.find((m) => m.direction === "INBOUND");
  const draft = row.messages.find(
    (m) => m.direction === "OUTBOUND" && (m.status === "DRAFT" || m.status === "FAILED"),
  );
  return {
    id: row.id,
    externalKey: row.externalKey,
    requesterEmail: row.requesterEmail,
    requesterName: row.requesterName,
    subject: row.subject,
    channel: row.channel,
    status: row.status,
    escalationReason: row.escalationReason,
    aiReplyCount: row.aiReplyCount,
    inboundCount: row.inboundCount,
    fingerprint: row.fingerprint,
    lastInboundAt: row.lastInboundAt.toISOString(),
    lastOutboundAt: row.lastOutboundAt?.toISOString() ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    latestInboundBody: inbound?.textBody ?? "",
    latestDraftBody: draft?.aiDraft || draft?.textBody || "",
    messageCount: row.messages.length,
  };
}

export async function draftSupportReply(input: {
  actor: SuperAdminActor;
  threadId: string;
  draft: string;
}): Promise<SupportThreadView> {
  assertAdmin(input.actor);
  const threadId = input.threadId.trim();
  const draft = clipDraft(input.draft);
  if (threadId.length < 8) {
    throw new BadRequestError("Konuşma kimliği geçersiz.");
  }
  if (draft.length < 8) {
    throw new BadRequestError("Taslak en az 8 karakter olmalı.");
  }

  const prisma = getPrisma();
  await prisma.$transaction(async (tx) => {
    const thread = await tx.supportThread.findUnique({
      where: { id: threadId },
      select: { id: true, status: true, subject: true, requesterEmail: true },
    });
    if (!thread) {
      throw new NotFoundError("Destek konuşması bulunamadı.");
    }
    if (thread.status === "CLOSED" || thread.status === "IGNORED") {
      throw new ConflictError("Kapalı veya yok sayılmış konuşmaya taslak yazılmaz.");
    }

    const existing = await tx.supportMessage.findFirst({
      where: {
        threadId,
        direction: "OUTBOUND",
        status: { in: ["DRAFT", "FAILED"] },
      },
      orderBy: { createdAt: "desc" },
    });

    const now = new Date();
    if (existing) {
      await tx.supportMessage.update({
        where: { id: existing.id },
        data: {
          textBody: draft,
          aiDraft: draft,
          status: "DRAFT",
          actor: "ADMIN",
          lastError: "",
          updatedAt: now,
        },
      });
    } else {
      await tx.supportMessage.create({
        data: {
          threadId,
          direction: "OUTBOUND",
          externalId: outboundExternalId(threadId),
          fromEmail: LEGAL_SUPPORT_EMAIL,
          toEmail: thread.requesterEmail,
          subject: thread.subject.startsWith("Re:") ? thread.subject : `Re: ${thread.subject}`,
          textBody: draft,
          aiDraft: draft,
          status: "DRAFT",
          actor: "ADMIN",
          receivedAt: now,
        },
      });
    }

    await tx.supportThread.update({
      where: { id: threadId },
      data: {
        status: "DRAFT_READY",
        assignedAdminUserId: input.actor.id,
      },
    });

    const sealed = await writeSuperAdminAudit(bindSuperAdminAuditWriter(tx), {
      actorUserId: input.actor.id,
      action: "support.draft",
      target: threadId,
      detail: `draft_chars=${draft.length}`,
    });
    if (!sealed) {
      throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
    }
  });
  return loadThreadView(threadId);
}

export async function sendSupportReply(input: {
  actor: SuperAdminActor;
  threadId: string;
  draft?: string;
}): Promise<{ sent: boolean; item: SupportThreadView; reason?: string }> {
  assertAdmin(input.actor);
  const threadId = input.threadId.trim();
  if (threadId.length < 8) {
    throw new BadRequestError("Konuşma kimliği geçersiz.");
  }

  const prisma = getPrisma();
  const prepared = await prisma.$transaction(async (tx) => {
    const thread = await tx.supportThread.findUnique({
      where: { id: threadId },
      select: {
        id: true,
        status: true,
        subject: true,
        requesterEmail: true,
        externalKey: true,
      },
    });
    if (!thread) {
      throw new NotFoundError("Destek konuşması bulunamadı.");
    }
    if (thread.status === "CLOSED" || thread.status === "IGNORED") {
      throw new ConflictError("Kapalı veya yok sayılmış konuşmaya yanıt gönderilmez.");
    }

    let draftRow = await tx.supportMessage.findFirst({
      where: {
        threadId,
        direction: "OUTBOUND",
        status: { in: ["DRAFT", "FAILED"] },
      },
      orderBy: { createdAt: "desc" },
    });

    const override = typeof input.draft === "string" ? clipDraft(input.draft) : "";
    const body = override || draftRow?.textBody || draftRow?.aiDraft || "";
    if (body.length < 8) {
      throw new BadRequestError("Gönderilecek taslak yok.");
    }

    const now = new Date();
    const subject = thread.subject.startsWith("Re:") ? thread.subject : `Re: ${thread.subject}`;

    if (!draftRow) {
      draftRow = await tx.supportMessage.create({
        data: {
          threadId,
          direction: "OUTBOUND",
          externalId: outboundExternalId(threadId),
          fromEmail: LEGAL_SUPPORT_EMAIL,
          toEmail: thread.requesterEmail,
          subject,
          textBody: body,
          aiDraft: body,
          status: "SENDING",
          actor: "ADMIN",
          receivedAt: now,
        },
      });
    } else {
      const claimed = await tx.supportMessage.updateMany({
        where: {
          id: draftRow.id,
          status: { in: ["DRAFT", "FAILED"] },
        },
        data: {
          textBody: body,
          aiDraft: body,
          status: "SENDING",
          actor: "ADMIN",
          lastError: "",
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictError("Taslak başka bir işlemde.");
      }
    }

    const inbound = await tx.supportMessage.findFirst({
      where: { threadId, direction: "INBOUND" },
      orderBy: { receivedAt: "asc" },
      select: { externalId: true },
    });

    return {
      messageId: draftRow.id,
      to: thread.requesterEmail,
      subject,
      body,
      inReplyTo: inbound?.externalId ?? null,
    };
  });

  const headers: Record<string, string> = {
    ...SUPPORT_OUTBOUND_HEADERS,
  };
  if (prepared.inReplyTo) {
    headers["In-Reply-To"] = prepared.inReplyTo;
    headers.References = prepared.inReplyTo;
  }

  let mailStatus: "sent" | "unconfigured" | "failed" = "failed";
  try {
    mailStatus = await sendAuthHtmlMail({
      to: prepared.to,
      subject: prepared.subject,
      text: prepared.body,
      html: `<pre style="font-family:inherit;white-space:pre-wrap;">${prepared.body
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</pre>`,
      replyTo: LEGAL_SUPPORT_EMAIL,
      headers,
    });
  } catch {
    mailStatus = "failed";
  }

  const outcome = await prisma.$transaction(async (tx) => {
    const now = new Date();
    if (mailStatus === "sent") {
      await tx.supportMessage.update({
        where: { id: prepared.messageId },
        data: {
          status: "SENT",
          sentAt: now,
          lastError: "",
        },
      });
      await tx.supportThread.update({
        where: { id: threadId },
        data: {
          status: "SENT" satisfies SupportThreadStatus,
          lastOutboundAt: now,
          assignedAdminUserId: input.actor.id,
        },
      });
      const sealed = await writeSuperAdminAudit(bindSuperAdminAuditWriter(tx), {
        actorUserId: input.actor.id,
        action: "support.send",
        target: threadId,
        detail: `message=${prepared.messageId}`,
      });
      if (!sealed) {
        throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
      }
      return { sent: true as const };
    }

    await tx.supportMessage.update({
      where: { id: prepared.messageId },
      data: {
        status: "FAILED",
        lastError: mailStatus === "unconfigured" ? "mail_unconfigured" : "send_failed",
      },
    });
    await tx.supportThread.update({
      where: { id: threadId },
      data: {
        status: "DRAFT_READY",
        escalationReason: "ai_failed",
      },
    });
    return {
      sent: false as const,
      reason: mailStatus === "unconfigured" ? "mail_unconfigured" : "send_failed",
    };
  });
  const item = await loadThreadView(threadId);
  return outcome.sent
    ? { sent: true, item }
    : { sent: false, item, reason: outcome.reason };
}

export async function closeSupportThread(input: {
  actor: SuperAdminActor;
  threadId: string;
}): Promise<SupportThreadView> {
  assertAdmin(input.actor);
  const threadId = input.threadId.trim();
  if (threadId.length < 8) {
    throw new BadRequestError("Konuşma kimliği geçersiz.");
  }
  const prisma = getPrisma();
  await prisma.$transaction(async (tx) => {
    const existing = await tx.supportThread.findUnique({
      where: { id: threadId },
      select: { id: true, status: true },
    });
    if (!existing) {
      throw new NotFoundError("Destek konuşması bulunamadı.");
    }
    await tx.supportThread.update({
      where: { id: threadId },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        assignedAdminUserId: input.actor.id,
      },
    });
    const sealed = await writeSuperAdminAudit(bindSuperAdminAuditWriter(tx), {
      actorUserId: input.actor.id,
      action: "support.close",
      target: threadId,
      detail: `${existing.status}→CLOSED`,
    });
    if (!sealed) {
      throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
    }
  });
  return loadThreadView(threadId);
}

export async function ignoreSupportThread(input: {
  actor: SuperAdminActor;
  threadId: string;
  reason?: string;
}): Promise<SupportThreadView> {
  assertAdmin(input.actor);
  const threadId = input.threadId.trim();
  if (threadId.length < 8) {
    throw new BadRequestError("Konuşma kimliği geçersiz.");
  }
  const reason = (input.reason ?? "loop").trim().slice(0, 80) || "loop";
  const prisma = getPrisma();
  await prisma.$transaction(async (tx) => {
    const existing = await tx.supportThread.findUnique({
      where: { id: threadId },
      select: { id: true, status: true },
    });
    if (!existing) {
      throw new NotFoundError("Destek konuşması bulunamadı.");
    }
    await tx.supportThread.update({
      where: { id: threadId },
      data: {
        status: "IGNORED",
        escalationReason: reason,
        closedAt: new Date(),
        assignedAdminUserId: input.actor.id,
      },
    });
    await tx.supportMessage.updateMany({
      where: {
        threadId,
        status: { in: ["RECEIVED", "DRAFT", "FAILED"] },
      },
      data: {
        status: "IGNORED",
        ignoreReason: reason,
      },
    });
    const sealed = await writeSuperAdminAudit(bindSuperAdminAuditWriter(tx), {
      actorUserId: input.actor.id,
      action: "support.ignore",
      target: threadId,
      detail: reason,
    });
    if (!sealed) {
      throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
    }
  });
  return loadThreadView(threadId);
}
