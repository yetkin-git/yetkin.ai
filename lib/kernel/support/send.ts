/**
 * Destek L1 otomatik gönderim + L2 admin uyarı postası.
 * Admin onaylı gönderim `write.ts` içinde kalır.
 */

import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import { sendAuthHtmlMail } from "@/lib/kernel/auth/confirmation-mail";
import { getPrisma } from "@/lib/kernel/db";
import {
  SUPPORT_AI_DISCLAIMER,
  supportMailFrom,
} from "@/lib/kernel/support/policy";
import {
  SUPPORT_OUTBOUND_HEADERS,
  SUPPORT_TEXT_BODY_MAX,
  type SupportThreadStatus,
} from "@/lib/kernel/support/types";

function clip(value: string): string {
  return value.replace(/\u0000/g, "").trim().slice(0, SUPPORT_TEXT_BODY_MAX);
}

function outboundExternalId(threadId: string): string {
  const salt = randomBytes(8).toString("hex");
  const digest = createHash("sha256")
    .update(`ai|${threadId}|${salt}|${Date.now()}`, "utf8")
    .digest("hex")
    .slice(0, 40);
  return `ai-out:${digest}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function withDisclaimer(body: string): string {
  const trimmed = clip(body);
  if (trimmed.includes(SUPPORT_AI_DISCLAIMER)) {
    return trimmed;
  }
  return `${trimmed}\n\n—\n${SUPPORT_AI_DISCLAIMER}`;
}

function mailEnvWithSupportFrom(
  env: Record<string, string | undefined> = process.env,
): Record<string, string | undefined> {
  return {
    ...env,
    AUTH_MAIL_FROM: supportMailFrom(env),
  };
}

/**
 * L1 otomatik yanıt — destek@yetkin.ai üzerinden.
 * Başarıda aiReplyCount=1, status=AI_SENT.
 */
export async function sendAiSupportReply(input: {
  threadId: string;
  reply: string;
  model?: string;
  confidence?: number | null;
  sentiment?: "NEGATIVE" | "NEUTRAL" | "POSITIVE" | null;
}): Promise<{ sent: boolean; reason?: string }> {
  const threadId = input.threadId.trim();
  const body = withDisclaimer(input.reply);
  if (threadId.length < 8 || body.length < 40) {
    return { sent: false, reason: "invalid_payload" };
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
        aiReplyCount: true,
      },
    });
    if (!thread) {
      return null;
    }
    if (
      thread.status === "CLOSED" ||
      thread.status === "IGNORED" ||
      thread.aiReplyCount >= 1
    ) {
      return { blocked: true as const, reason: "not_eligible" };
    }

    const inbound = await tx.supportMessage.findFirst({
      where: { threadId, direction: "INBOUND" },
      orderBy: { receivedAt: "asc" },
      select: { externalId: true },
    });

    const now = new Date();
    const subject = thread.subject.startsWith("Re:")
      ? thread.subject
      : `Re: ${thread.subject}`;

    const created = await tx.supportMessage.create({
      data: {
        threadId,
        direction: "OUTBOUND",
        externalId: outboundExternalId(threadId),
        fromEmail: LEGAL_SUPPORT_EMAIL,
        toEmail: thread.requesterEmail,
        subject,
        textBody: body,
        aiDraft: body,
        aiModel: (input.model ?? "").slice(0, 80),
        aiConfidence:
          typeof input.confidence === "number" && Number.isFinite(input.confidence)
            ? Math.max(0, Math.min(100, Math.round(input.confidence)))
            : null,
        status: "SENDING",
        actor: "AI",
        receivedAt: now,
      },
      select: { id: true },
    });

    return {
      blocked: false as const,
      messageId: created.id,
      to: thread.requesterEmail,
      subject,
      body,
      inReplyTo: inbound?.externalId ?? null,
    };
  });

  if (!prepared) {
    return { sent: false, reason: "not_found" };
  }
  if (prepared.blocked) {
    return { sent: false, reason: prepared.reason };
  }

  const headers: Record<string, string> = {
    ...SUPPORT_OUTBOUND_HEADERS,
    "Reply-To": LEGAL_SUPPORT_EMAIL,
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
      html: `<pre style="font-family:inherit;white-space:pre-wrap;">${escapeHtml(
        prepared.body,
      )}</pre>`,
      replyTo: LEGAL_SUPPORT_EMAIL,
      headers,
      env: mailEnvWithSupportFrom(),
    });
  } catch {
    mailStatus = "failed";
  }

  await prisma.$transaction(async (tx) => {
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
          status: "AI_SENT" satisfies SupportThreadStatus,
          aiReplyCount: 1,
          lastOutboundAt: now,
          escalationReason: "",
          ...(input.sentiment ? { sentiment: input.sentiment } : {}),
        },
      });
      return;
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
  });

  return mailStatus === "sent"
    ? { sent: true }
    : {
        sent: false,
        reason: mailStatus === "unconfigured" ? "mail_unconfigured" : "send_failed",
      };
}

/** L2 eskalasyon — SUPPORT_NOTIFY_EMAIL doluysa kısa uyarı. */
export async function notifySupportAdminDraft(input: {
  threadId: string;
  subject: string;
  requesterEmail: string;
  escalationReason: string;
  summary: string;
  notifyEmail: string;
}): Promise<"sent" | "unconfigured" | "failed"> {
  const to = input.notifyEmail.trim().toLowerCase();
  if (!to.includes("@")) {
    return "unconfigured";
  }
  const text = [
    "Destek masasında yönetici taslağı bekliyor.",
    `Konuşma: ${input.threadId}`,
    `Gönderen: ${input.requesterEmail}`,
    `Konu: ${input.subject}`,
    `Neden: ${input.escalationReason || "none"}`,
    `Özet: ${input.summary}`,
    "Panel: /admin/support",
  ].join("\n");
  try {
    return await sendAuthHtmlMail({
      to,
      subject: `[Destek] Taslak bekliyor — ${input.subject.slice(0, 80)}`,
      text,
      html: `<pre style="font-family:inherit;white-space:pre-wrap;">${escapeHtml(
        text,
      )}</pre>`,
      replyTo: LEGAL_SUPPORT_EMAIL,
      env: mailEnvWithSupportFrom(),
    });
  } catch {
    return "failed";
  }
}
