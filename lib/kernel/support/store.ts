import "server-only";

import { createHash } from "node:crypto";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import { getPrisma } from "@/lib/kernel/db";
import { supportOwnAddresses } from "@/lib/kernel/support/policy";
import {
  buildWebMessageExternalId,
  buildWebSupportExternalKey,
  extractEmailAddress,
  fingerprintSupportBody,
  normalizeSupportEmail,
  triageSupportInbound,
} from "@/lib/kernel/support/triage";
import {
  SUPPORT_EMAIL_MAX,
  SUPPORT_NAME_MAX,
  SUPPORT_SUBJECT_MAX,
  SUPPORT_TEXT_BODY_MAX,
  type SupportChannel,
  type SupportEscalationReason,
  type SupportInboundHeaders,
  type SupportThreadStatus,
} from "@/lib/kernel/support/types";

export type SupportThreadView = {
  id: string;
  externalKey: string;
  requesterEmail: string;
  requesterName: string;
  subject: string;
  channel: SupportChannel;
  status: SupportThreadStatus;
  escalationReason: string;
  aiReplyCount: number;
  inboundCount: number;
  fingerprint: string;
  lastInboundAt: string;
  lastOutboundAt: string | null;
  closedAt: string | null;
  createdAt: string;
  latestInboundBody: string;
  latestDraftBody: string;
  messageCount: number;
};

export type SupportQueuePage = {
  items: SupportThreadView[];
  page: number;
  pageSize: number;
  total: number;
};

const DEFAULT_PAGE_SIZE = 20;
const OPEN_STATUSES: SupportThreadStatus[] = [
  "NEW",
  "AI_SENT",
  "AWAITING_ADMIN",
  "DRAFT_READY",
  "SENT",
];

function clip(value: string, max: number): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function mapThreadView(
  row: {
    id: string;
    externalKey: string;
    requesterEmail: string;
    requesterName: string;
    subject: string;
    channel: SupportChannel;
    status: SupportThreadStatus;
    escalationReason: string;
    aiReplyCount: number;
    inboundCount: number;
    fingerprint: string;
    lastInboundAt: Date;
    lastOutboundAt: Date | null;
    closedAt: Date | null;
    createdAt: Date;
    messages: { textBody: string; direction: string; status: string; aiDraft: string }[];
  },
): SupportThreadView {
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

export async function createWebSupportContact(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<{ threadId: string; status: SupportThreadStatus; duplicate: boolean }> {
  const email = normalizeSupportEmail(input.email).slice(0, SUPPORT_EMAIL_MAX);
  const name = clip(input.name, SUPPORT_NAME_MAX);
  const subject = clip(input.subject, SUPPORT_SUBJECT_MAX) || "Web destek talebi";
  const textBody = clip(input.message, SUPPORT_TEXT_BODY_MAX);
  const now = new Date();
  const nowMs = now.getTime();
  const fingerprint = fingerprintSupportBody(textBody);

  const triage = triageSupportInbound({
    fromEmail: email,
    subject,
    textBody,
    nowMs,
  });

  let status: SupportThreadStatus = "NEW";
  let escalationReason = "";
  if (triage.kind === "ignore") {
    status = "IGNORED";
    escalationReason = triage.reason;
  } else if (triage.kind === "escalate") {
    status = "AWAITING_ADMIN";
    escalationReason = triage.reason;
  } else {
    // AI işleyici kuyruğa alınır → L1 auto_send veya L2 DRAFT_READY
    status = "NEW";
    escalationReason = "";
  }

  const externalKey = buildWebSupportExternalKey(email, subject, nowMs);
  const messageExternalId = buildWebMessageExternalId(externalKey, nowMs);
  const prisma = getPrisma();

  const recent = await prisma.supportThread.findFirst({
    where: {
      requesterEmail: email,
      fingerprint,
      createdAt: { gte: new Date(nowMs - 24 * 60 * 60_000) },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true },
  });
  if (recent) {
    return { threadId: recent.id, status: recent.status, duplicate: true };
  }

  const created = await prisma.supportThread.create({
    data: {
      externalKey,
      requesterEmail: email,
      requesterName: name,
      subject,
      channel: "WEB",
      status,
      escalationReason,
      fingerprint,
      aiReplyCount: 0,
      inboundCount: 1,
      lastInboundAt: now,
      messages: {
        create: {
          direction: "INBOUND",
          externalId: messageExternalId,
          fromEmail: email,
          toEmail: LEGAL_SUPPORT_EMAIL,
          subject,
          textBody,
          status: status === "IGNORED" ? "IGNORED" : "RECEIVED",
          actor: "SYSTEM",
          ignoreReason: triage.kind === "ignore" ? triage.reason : "",
          receivedAt: now,
        },
      },
    },
    select: { id: true, status: true },
  });

  return { threadId: created.id, status: created.status, duplicate: false };
}

export async function listSupportQueue(input: {
  page?: number;
  status?: SupportThreadStatus | "OPEN" | "ALL";
  pageSize?: number;
}): Promise<SupportQueuePage> {
  const pageSize = Math.min(50, Math.max(1, input.pageSize ?? DEFAULT_PAGE_SIZE));
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const status = input.status ?? "OPEN";
  const where =
    status === "ALL"
      ? {}
      : status === "OPEN"
        ? { status: { in: OPEN_STATUSES } }
        : { status };

  const prisma = getPrisma();
  const [total, rows] = await Promise.all([
    prisma.supportThread.count({ where }),
    prisma.supportThread.findMany({
      where,
      orderBy: [{ lastInboundAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        messages: {
          orderBy: { receivedAt: "desc" },
          take: 8,
          select: {
            textBody: true,
            direction: true,
            status: true,
            aiDraft: true,
          },
        },
      },
    }),
  ]);

  return {
    items: rows.map((row) => mapThreadView(row)),
    page,
    pageSize,
    total,
  };
}

export type SupportEscalationWrite = SupportEscalationReason | "";

function clipMessageId(raw: string | null | undefined): string {
  return (raw ?? "").replace(/[\u0000\s]/g, "").slice(0, 200);
}

function buildEmailExternalKey(input: {
  messageId: string | null;
  inReplyTo: string | null;
  fromEmail: string;
  subject: string;
}): string {
  const messageId = clipMessageId(input.messageId);
  if (messageId) {
    return `mid:${messageId.slice(0, 190)}`;
  }
  const inReplyTo = clipMessageId(input.inReplyTo);
  if (inReplyTo) {
    return `mid:${inReplyTo.slice(0, 190)}`;
  }
  const digest = createHash("sha256")
    .update(
      `${normalizeSupportEmail(input.fromEmail)}|${input.subject.trim().toLocaleLowerCase("tr-TR")}`,
      "utf8",
    )
    .digest("hex")
    .slice(0, 40);
  return `email:${digest}`;
}

function buildEmailMessageExternalId(input: {
  messageId: string | null;
  emailId: string;
}): string {
  const messageId = clipMessageId(input.messageId);
  if (messageId) {
    return messageId.slice(0, 200);
  }
  return `resend:${input.emailId.trim().slice(0, 180)}`;
}

export type CreateEmailSupportInboundResult = {
  threadId: string;
  status: SupportThreadStatus;
  duplicate: boolean;
  ignored: boolean;
  shouldQueue: boolean;
};

/**
 * Resend inbound e-posta kaydı. `externalId` unique → tekrar teslim satır açmaz.
 * Döngü / sistem → IGNORED + shouldQueue=false.
 */
export async function createEmailSupportInbound(input: {
  emailId: string;
  messageId?: string | null;
  inReplyTo?: string | null;
  references?: string | null;
  fromEmail: string;
  fromName?: string;
  toEmail?: string;
  subject: string;
  textBody: string;
  headers?: SupportInboundHeaders;
}): Promise<CreateEmailSupportInboundResult> {
  const emailId = input.emailId.trim();
  const fromEmail = normalizeSupportEmail(input.fromEmail).slice(0, SUPPORT_EMAIL_MAX);
  const fromName = clip(input.fromName ?? "", SUPPORT_NAME_MAX);
  const subject = clip(input.subject, SUPPORT_SUBJECT_MAX) || "(konu yok)";
  const textBody = clip(input.textBody, SUPPORT_TEXT_BODY_MAX);
  const toEmail =
    normalizeSupportEmail(input.toEmail ?? LEGAL_SUPPORT_EMAIL).slice(0, SUPPORT_EMAIL_MAX) ||
    LEGAL_SUPPORT_EMAIL;
  const now = new Date();
  const fingerprint = fingerprintSupportBody(textBody);
  const messageExternalId = buildEmailMessageExternalId({
    messageId: input.messageId ?? null,
    emailId,
  });
  const prisma = getPrisma();

  const existingMessage = await prisma.supportMessage.findUnique({
    where: { externalId: messageExternalId },
    select: { threadId: true, status: true, thread: { select: { status: true } } },
  });
  if (existingMessage) {
    return {
      threadId: existingMessage.threadId,
      status: existingMessage.thread.status,
      duplicate: true,
      ignored: existingMessage.status === "IGNORED",
      shouldQueue: false,
    };
  }

  const inReplyTo = clipMessageId(input.inReplyTo ?? null);
  let parentThreadId: string | null = null;
  if (inReplyTo) {
    const parentMsg = await prisma.supportMessage.findFirst({
      where: {
        OR: [
          { externalId: inReplyTo },
          { externalId: inReplyTo.replace(/^<|>$/g, "") },
        ],
      },
      select: { threadId: true },
    });
    parentThreadId = parentMsg?.threadId ?? null;
    if (!parentThreadId) {
      const byKey = await prisma.supportThread.findFirst({
        where: {
          OR: [
            { externalKey: `mid:${inReplyTo.slice(0, 190)}` },
            { externalKey: `mid:${inReplyTo.replace(/^<|>$/g, "").slice(0, 190)}` },
          ],
        },
        select: { id: true },
      });
      parentThreadId = byKey?.id ?? null;
    }
  }

  const parent = parentThreadId
    ? await prisma.supportThread.findUnique({
        where: { id: parentThreadId },
        select: {
          id: true,
          status: true,
          aiReplyCount: true,
          fingerprint: true,
          lastOutboundAt: true,
          inboundCount: true,
        },
      })
    : null;

  const triage = triageSupportInbound({
    fromEmail,
    subject,
    textBody,
    headers: input.headers,
    ownAddresses: supportOwnAddresses(),
    aiReplyCount: parent?.aiReplyCount ?? 0,
    previousFingerprint: parent?.fingerprint || undefined,
    lastOutboundAtMs: parent?.lastOutboundAt?.getTime() ?? null,
    nowMs: now.getTime(),
  });

  if (triage.kind === "ignore") {
    const externalKey = buildEmailExternalKey({
      messageId: input.messageId ?? null,
      inReplyTo: input.inReplyTo ?? null,
      fromEmail,
      subject,
    });
    if (parent) {
      await prisma.$transaction(async (tx) => {
        await tx.supportMessage.create({
          data: {
            threadId: parent.id,
            direction: "INBOUND",
            externalId: messageExternalId,
            fromEmail,
            toEmail,
            subject,
            textBody,
            status: "IGNORED",
            actor: "SYSTEM",
            ignoreReason: triage.reason,
            receivedAt: now,
          },
        });
        await tx.supportThread.update({
          where: { id: parent.id },
          data: {
            status: "IGNORED",
            escalationReason: triage.reason,
            inboundCount: { increment: 1 },
            lastInboundAt: now,
            closedAt: now,
          },
        });
      });
      return {
        threadId: parent.id,
        status: "IGNORED",
        duplicate: false,
        ignored: true,
        shouldQueue: false,
      };
    }
    const created = await prisma.supportThread.create({
      data: {
        externalKey,
        requesterEmail: fromEmail,
        requesterName: fromName,
        subject,
        channel: "EMAIL",
        status: "IGNORED",
        escalationReason: triage.reason,
        fingerprint,
        aiReplyCount: 0,
        inboundCount: 1,
        lastInboundAt: now,
        closedAt: now,
        messages: {
          create: {
            direction: "INBOUND",
            externalId: messageExternalId,
            fromEmail,
            toEmail,
            subject,
            textBody,
            status: "IGNORED",
            actor: "SYSTEM",
            ignoreReason: triage.reason,
            receivedAt: now,
          },
        },
      },
      select: { id: true },
    });
    return {
      threadId: created.id,
      status: "IGNORED",
      duplicate: false,
      ignored: true,
      shouldQueue: false,
    };
  }

  let status: SupportThreadStatus = "NEW";
  let escalationReason = "";
  if (triage.kind === "escalate") {
    status = "AWAITING_ADMIN";
    escalationReason = triage.reason;
  }

  if (parent) {
    await prisma.$transaction(async (tx) => {
      await tx.supportMessage.create({
        data: {
          threadId: parent.id,
          direction: "INBOUND",
          externalId: messageExternalId,
          fromEmail,
          toEmail,
          subject,
          textBody,
          status: "RECEIVED",
          actor: "SYSTEM",
          receivedAt: now,
        },
      });
      await tx.supportThread.update({
        where: { id: parent.id },
        data: {
          status: parent.aiReplyCount >= 1 ? "AWAITING_ADMIN" : status,
          escalationReason:
            parent.aiReplyCount >= 1 ? "followup" : escalationReason,
          fingerprint,
          inboundCount: { increment: 1 },
          lastInboundAt: now,
          closedAt: null,
        },
      });
    });
    return {
      threadId: parent.id,
      status: parent.aiReplyCount >= 1 ? "AWAITING_ADMIN" : status,
      duplicate: false,
      ignored: false,
      shouldQueue: true,
    };
  }

  const externalKey = buildEmailExternalKey({
    messageId: input.messageId ?? null,
    inReplyTo: input.inReplyTo ?? null,
    fromEmail,
    subject,
  });

  try {
    const created = await prisma.supportThread.create({
      data: {
        externalKey,
        requesterEmail: fromEmail,
        requesterName: fromName,
        subject,
        channel: "EMAIL",
        status,
        escalationReason,
        fingerprint,
        aiReplyCount: 0,
        inboundCount: 1,
        lastInboundAt: now,
        messages: {
          create: {
            direction: "INBOUND",
            externalId: messageExternalId,
            fromEmail,
            toEmail,
            subject,
            textBody,
            status: "RECEIVED",
            actor: "SYSTEM",
            receivedAt: now,
          },
        },
      },
      select: { id: true, status: true },
    });
    return {
      threadId: created.id,
      status: created.status,
      duplicate: false,
      ignored: false,
      shouldQueue: true,
    };
  } catch {
    // externalKey çakışması — mevcut konuşmaya bağlan
    const existing = await prisma.supportThread.findUnique({
      where: { externalKey },
      select: { id: true, status: true, aiReplyCount: true },
    });
    if (!existing) {
      throw new Error("support_inbound_write_failed");
    }
    try {
      await prisma.supportMessage.create({
        data: {
          threadId: existing.id,
          direction: "INBOUND",
          externalId: messageExternalId,
          fromEmail,
          toEmail,
          subject,
          textBody,
          status: "RECEIVED",
          actor: "SYSTEM",
          receivedAt: now,
        },
      });
      await prisma.supportThread.update({
        where: { id: existing.id },
        data: {
          status: existing.aiReplyCount >= 1 ? "AWAITING_ADMIN" : status,
          escalationReason:
            existing.aiReplyCount >= 1 ? "followup" : escalationReason,
          fingerprint,
          inboundCount: { increment: 1 },
          lastInboundAt: now,
          closedAt: null,
        },
      });
    } catch {
      return {
        threadId: existing.id,
        status: existing.status,
        duplicate: true,
        ignored: false,
        shouldQueue: false,
      };
    }
    return {
      threadId: existing.id,
      status: existing.aiReplyCount >= 1 ? "AWAITING_ADMIN" : status,
      duplicate: false,
      ignored: false,
      shouldQueue: true,
    };
  }
}

/** Test / teşhis: e-posta adresini normalize eder. */
export function normalizeInboundFrom(raw: string): string {
  return extractEmailAddress(raw);
}
