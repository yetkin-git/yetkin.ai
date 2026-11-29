/**
 * Destek AI işleyici — draft → decide → auto_send | admin taslak.
 * Webhook / Inngest bu modülü çağırır; route içinde LLM yok.
 */

import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import { getPrisma } from "@/lib/kernel/db";
import { decideSupportReply } from "@/lib/kernel/support/decide";
import { generateSupportDraft, type SupportDraftJson } from "@/lib/kernel/support/draft";
import {
  isSupportAutoReplyEnabled,
  supportAutoReplyConfidenceFloor,
  supportDailyAutoReplyLimit,
  supportDayStartUtc,
  supportNotifyEmail,
  supportOwnAddresses,
} from "@/lib/kernel/support/policy";
import { notifySupportAdminDraft, sendAiSupportReply } from "@/lib/kernel/support/send";
import {
  fingerprintSupportBody,
  triageSupportInbound,
} from "@/lib/kernel/support/triage";
import type {
  SupportEscalationReason,
  SupportSentiment,
  SupportThreadStatus,
} from "@/lib/kernel/support/types";

export type SupportProcessResult = {
  threadId: string;
  action: "ignore" | "auto_send" | "await_admin" | "skipped";
  escalationReason: string;
  detail: string;
  sent?: boolean;
};

function draftExternalId(threadId: string): string {
  const salt = randomBytes(6).toString("hex");
  const digest = createHash("sha256")
    .update(`draft|${threadId}|${salt}`, "utf8")
    .digest("hex")
    .slice(0, 40);
  return `ai-draft:${digest}`;
}

async function countDailyAiSends(now: Date = new Date()): Promise<number> {
  const prisma = getPrisma();
  const dayStart = supportDayStartUtc(now);
  return prisma.supportMessage.count({
    where: {
      direction: "OUTBOUND",
      actor: "AI",
      status: "SENT",
      sentAt: { gte: dayStart },
    },
  });
}

async function persistAdminDraft(input: {
  threadId: string;
  requesterEmail: string;
  subject: string;
  draft: SupportDraftJson;
  model: string;
  escalationReason: SupportEscalationReason | "";
  status: Extract<SupportThreadStatus, "DRAFT_READY" | "AWAITING_ADMIN">;
}): Promise<void> {
  const prisma = getPrisma();
  const now = new Date();
  const subject = input.subject.startsWith("Re:")
    ? input.subject
    : `Re: ${input.subject}`;

  await prisma.$transaction(async (tx) => {
    const existing = await tx.supportMessage.findFirst({
      where: {
        threadId: input.threadId,
        direction: "OUTBOUND",
        status: { in: ["DRAFT", "FAILED"] },
      },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      await tx.supportMessage.update({
        where: { id: existing.id },
        data: {
          textBody: input.draft.reply,
          aiDraft: input.draft.reply,
          aiModel: input.model.slice(0, 80),
          aiConfidence: input.draft.confidence,
          status: "DRAFT",
          actor: "AI",
          lastError: "",
          updatedAt: now,
        },
      });
    } else {
      await tx.supportMessage.create({
        data: {
          threadId: input.threadId,
          direction: "OUTBOUND",
          externalId: draftExternalId(input.threadId),
          fromEmail: LEGAL_SUPPORT_EMAIL,
          toEmail: input.requesterEmail,
          subject,
          textBody: input.draft.reply,
          aiDraft: input.draft.reply,
          aiModel: input.model.slice(0, 80),
          aiConfidence: input.draft.confidence,
          status: "DRAFT",
          actor: "AI",
          receivedAt: now,
        },
      });
    }

    await tx.supportThread.update({
      where: { id: input.threadId },
      data: {
        status: input.status,
        escalationReason: input.escalationReason,
        sentiment: input.draft.sentiment,
      },
    });
  });
}

/**
 * Thread için AI yanıt döngüsü. Idempotent: AI_SENT / CLOSED / IGNORED atlanır.
 */
export async function processSupportReplyRequested(input: {
  threadId: string;
  invoke?: Parameters<typeof generateSupportDraft>[0]["invoke"];
}): Promise<SupportProcessResult> {
  const threadId = input.threadId.trim();
  if (threadId.length < 8) {
    return {
      threadId,
      action: "skipped",
      escalationReason: "none",
      detail: "invalid_thread",
    };
  }

  const prisma = getPrisma();
  const thread = await prisma.supportThread.findUnique({
    where: { id: threadId },
    include: {
      messages: {
        where: { direction: "INBOUND" },
        orderBy: { receivedAt: "desc" },
        take: 2,
        select: {
          textBody: true,
          fromEmail: true,
          subject: true,
          status: true,
        },
      },
    },
  });

  if (!thread) {
    return {
      threadId,
      action: "skipped",
      escalationReason: "none",
      detail: "not_found",
    };
  }
  if (
    thread.status === "CLOSED" ||
    thread.status === "IGNORED" ||
    thread.status === "AI_SENT" ||
    thread.status === "SENT"
  ) {
    return {
      threadId,
      action: "skipped",
      escalationReason: thread.escalationReason || "none",
      detail: `status_${thread.status}`,
    };
  }

  const inbound = thread.messages[0];
  if (!inbound || inbound.status === "IGNORED") {
    return {
      threadId,
      action: "ignore",
      escalationReason: "loop",
      detail: "no_inbound",
    };
  }

  const inboundFingerprint = fingerprintSupportBody(inbound.textBody);
  const previousInbound = thread.messages[1];
  const previousFingerprint = previousInbound
    ? fingerprintSupportBody(previousInbound.textBody)
    : undefined;

  const triage = triageSupportInbound({
    fromEmail: inbound.fromEmail || thread.requesterEmail,
    subject: inbound.subject || thread.subject,
    textBody: inbound.textBody,
    ownAddresses: supportOwnAddresses(),
    aiReplyCount: thread.aiReplyCount,
    previousFingerprint,
    lastOutboundAtMs: thread.lastOutboundAt?.getTime() ?? null,
  });

  if (triage.kind === "ignore") {
    await prisma.supportThread.update({
      where: { id: threadId },
      data: {
        status: "IGNORED",
        escalationReason: triage.reason,
        closedAt: new Date(),
      },
    });
    return {
      threadId,
      action: "ignore",
      escalationReason: triage.reason,
      detail: triage.detail,
    };
  }

  const generated = await generateSupportDraft({
    threadId,
    subject: thread.subject,
    textBody: inbound.textBody,
    requesterName: thread.requesterName,
    requesterEmail: thread.requesterEmail,
    invoke: input.invoke,
  });
  const draft = generated.draft;

  const dailyCount = await countDailyAiSends();
  const underCap = dailyCount < supportDailyAutoReplyLimit();
  const autoEnabled =
    isSupportAutoReplyEnabled() &&
    underCap &&
    !draft.needsHuman &&
    generated.source === "gemini";

  const effectiveSentiment: SupportSentiment | null =
    draft.needsHuman || draft.escalationReason === "sensitive"
      ? "NEGATIVE"
      : draft.sentiment;

  const decision = decideSupportReply({
    triage,
    aiReplyCount: thread.aiReplyCount,
    inboundFingerprint:
      triage.kind === "continue" ? triage.fingerprint : inboundFingerprint,
    previousFingerprint,
    confidence: generated.source === "gemini" ? draft.confidence : null,
    sentiment: effectiveSentiment,
    autoReplyEnabled: autoEnabled,
    confidenceFloor: supportAutoReplyConfidenceFloor(),
  });

  if (decision.action === "ignore") {
    await prisma.supportThread.update({
      where: { id: threadId },
      data: {
        status: "IGNORED",
        escalationReason: decision.escalationReason,
        closedAt: new Date(),
      },
    });
    return {
      threadId,
      action: "ignore",
      escalationReason: decision.escalationReason,
      detail: decision.detail,
    };
  }

  if (decision.action === "auto_send") {
    const sent = await sendAiSupportReply({
      threadId,
      reply: draft.reply,
      model: generated.model,
      confidence: draft.confidence,
      sentiment: draft.sentiment,
    });
    if (sent.sent) {
      return {
        threadId,
        action: "auto_send",
        escalationReason: "none",
        detail: decision.detail,
        sent: true,
      };
    }
    await persistAdminDraft({
      threadId,
      requesterEmail: thread.requesterEmail,
      subject: thread.subject,
      draft: { ...draft, escalationReason: "ai_failed" },
      model: generated.model,
      escalationReason: "ai_failed",
      status: "DRAFT_READY",
    });
    return {
      threadId,
      action: "await_admin",
      escalationReason: "ai_failed",
      detail: sent.reason ?? "send_failed",
      sent: false,
    };
  }

  const escalationReason: SupportEscalationReason | "" =
    decision.escalationReason === "none" && draft.needsHuman
      ? "human_request"
      : decision.escalationReason === "none"
        ? generated.source === "template"
          ? "ai_failed"
          : ""
        : decision.escalationReason;

  await persistAdminDraft({
    threadId,
    requesterEmail: thread.requesterEmail,
    subject: thread.subject,
    draft,
    model: generated.model,
    escalationReason,
    status: "DRAFT_READY",
  });

  const notify = supportNotifyEmail();
  if (notify) {
    await notifySupportAdminDraft({
      threadId,
      subject: thread.subject,
      requesterEmail: thread.requesterEmail,
      escalationReason: escalationReason || decision.detail,
      summary: draft.summary,
      notifyEmail: notify,
    });
  }

  return {
    threadId,
    action: "await_admin",
    escalationReason: escalationReason || "none",
    detail: decision.detail,
  };
}
