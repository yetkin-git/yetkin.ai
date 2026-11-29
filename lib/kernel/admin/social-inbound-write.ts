/**
 * Sosyal gelen kutu yazımı.
 * Tekrar teslimde mükerrer satır açılmaz. Yanıt taslağı onaylanmadan platforma yazılmaz.
 */

import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/kernel/http/errors";
import {
  isSocialModule,
  resolveInboundReplyModule,
  type SocialModule,
  type SocialPlatform,
} from "@/lib/kernel/admin/social-desk";
import { generateSocialReply } from "@/lib/kernel/admin/social-generate";
import {
  type SocialInboundSeed,
  type SocialInboundStatus,
  type SocialInboundView,
} from "@/lib/kernel/admin/social-inbound";
import { loadMergedSocialEnv, readSocialCredentials } from "@/lib/kernel/admin/social-env";
import { publishSocialInboundReply } from "@/lib/kernel/admin/social-inbound-reply";

export type SocialInboundUpsertResult = {
  created: number;
  replayed: number;
};

/** SENDING bu süreden eski ise süpürücü FAILED'a çeker (çökme sonrası kilit açılır). */
export const STALE_INBOUND_SENDING_MS = 5 * 60 * 1000;

export async function upsertSocialInboundMessages(
  seeds: readonly SocialInboundSeed[],
): Promise<SocialInboundUpsertResult> {
  if (seeds.length === 0) {
    return { created: 0, replayed: 0 };
  }
  const prisma = getPrisma();
  let created = 0;
  let replayed = 0;
  for (const seed of seeds) {
    // Okuma-then-yaz yarışı: iki eşzamanlı teslim aynı satırı açmaya çalışır.
    // Tek yol `create` + tekillik hatası; ön okuma yalnız sayaç içindir.
    try {
      await prisma.socialInboundMessage.create({
        data: {
          externalId: seed.externalId,
          platform: seed.platform,
          authorHandle: seed.authorHandle.slice(0, 120),
          text: seed.text.slice(0, 4000),
          receivedAt: seed.receivedAt,
          parentExternalId: seed.parentExternalId,
          status: "NEW",
        },
      });
      created += 1;
    } catch (error) {
      if (isUnique(error)) {
        replayed += 1;
        continue;
      }
      throw error;
    }
  }
  return { created, replayed };
}

/** Gelen mesaj listesi. `SENDING` takılı kalan satırlar görünür kalır (kilit süpürülür). */
export async function listSocialInboundMessages(take = 40): Promise<SocialInboundView[]> {
  await releaseStaleInboundSendings();
  const rows = await getPrisma().socialInboundMessage.findMany({
    orderBy: { receivedAt: "desc" },
    take,
  });
  return rows.map(toView);
}

/** Çöken istek `SENDING` bırakırsa satır kilitli kalır; süre aşımında FAILED'a çekilir. */
async function releaseStaleInboundSendings(): Promise<void> {
  const before = new Date(Date.now() - STALE_INBOUND_SENDING_MS);
  try {
    await getPrisma().socialInboundMessage.updateMany({
      where: { status: "SENDING", updatedAt: { lt: before } },
      data: {
        status: "FAILED",
        lastError: "Gönderim yarıda kaldı (zaman aşımı). Tekrar denenebilir.",
      },
    });
  } catch {
    // Süpürücü hatası listeyi düşürmez; satır yine görünür.
  }
}

export async function draftSocialInboundReply(input: {
  id: string;
  module: SocialModule | null;
  userId: string;
}): Promise<{ view: SocialInboundView; note: string; source: "gemini" | "template" }> {
  const prisma = getPrisma();
  const row = await prisma.socialInboundMessage.findUnique({ where: { id: input.id } });
  if (!row) {
    throw new NotFoundError("Gelen mesaj yok.");
  }
  if (row.status === "SENT") {
    throw new ConflictError("Gönderilmiş yanıt yeniden taslaklanmaz.");
  }
  if (row.status === "SENDING") {
    throw new ConflictError("Yanıt şu an gönderiliyor.");
  }
  const inbound = row.text.trim();
  if (inbound.length < 2) {
    throw new BadRequestError("Gelen metin boş.");
  }
  const socialModule = resolveInboundReplyModule({
    selected: input.module,
    stored: row.replyModule && isSocialModule(row.replyModule) ? row.replyModule : null,
    inbound,
  });
  const reply = await generateSocialReply({
    inbound,
    module: socialModule,
    userId: input.userId,
  });
  const updated = await prisma.socialInboundMessage.update({
    where: { id: row.id },
    data: {
      replyDraft: reply.draft,
      replyModule: socialModule,
      status: "DRAFT",
      lastError: "",
    },
  });
  return { view: toView(updated), note: reply.note, source: reply.source };
}

export async function sendSocialInboundReply(input: {
  id: string;
  draft?: string;
  module?: SocialModule | null;
}): Promise<{
  sent: boolean;
  view: SocialInboundView;
  reason: string;
  attempted: boolean;
  duplicate?: boolean;
}> {
  const prisma = getPrisma();
  const row = await prisma.socialInboundMessage.findUnique({ where: { id: input.id } });
  if (!row) {
    throw new NotFoundError("Gelen mesaj yok.");
  }
  if (row.status === "SENT" && row.replyExternalId) {
    // Çift tık / ağ yeniden denemesi: ikinci platform çağrısı yapılmaz.
    return {
      sent: true,
      view: toView(row),
      reason: "",
      attempted: false,
      duplicate: true,
    };
  }
  if (row.status === "SENDING") {
    throw new ConflictError("Yanıt şu an gönderiliyor.");
  }
  // Onay kapısı: önce taslak üretilmiş olmalı; NEW/boş taslakta platforma yazılmaz.
  const storedDraft = row.replyDraft.trim();
  if (row.status === "NEW" || storedDraft.length < 2) {
    throw new BadRequestError("Önce yanıt taslağı üretin. Taslak onaylanmadan gönderilmez.");
  }
  if (row.status !== "DRAFT" && row.status !== "FAILED") {
    throw new ConflictError("Yanıt gönderilemiyor.");
  }
  const draft = (input.draft ?? row.replyDraft).trim();
  if (draft.length < 2 || draft.length > 4000) {
    throw new BadRequestError("Yanıt taslağı 2–4000 karakter olmalı.");
  }
  const module = resolveInboundReplyModule({
    selected: input.module && isSocialModule(input.module) ? input.module : null,
    stored: row.replyModule && isSocialModule(row.replyModule) ? row.replyModule : null,
    inbound: row.text,
  });

  // Gerçek kilit: koşullu claim. İki eşzamanlı istekten yalnız biri SENDING alır.
  const claim = await prisma.socialInboundMessage.updateMany({
    where: { id: row.id, status: { in: ["DRAFT", "FAILED"] } },
    data: {
      status: "SENDING",
      replyDraft: draft,
      replyModule: module,
      lastError: "",
    },
  });
  if (claim.count === 0) {
    const current = await prisma.socialInboundMessage.findUnique({ where: { id: row.id } });
    if (current?.status === "SENT" && current.replyExternalId) {
      return { sent: true, view: toView(current), reason: "", attempted: false, duplicate: true };
    }
    throw new ConflictError("Yanıt gönderilemiyor.");
  }

  const creds = readSocialCredentials(loadMergedSocialEnv());
  const outcome = await publishSocialInboundReply(
    {
      platform: row.platform as SocialPlatform,
      externalId: row.externalId,
      parentExternalId: row.parentExternalId,
      draft,
    },
    creds,
  );

  if (!outcome.ok) {
    const failed = await prisma.socialInboundMessage.update({
      where: { id: row.id },
      data: {
        status: "FAILED",
        lastError: outcome.reason.slice(0, 500),
        replyDraft: draft,
        replyModule: module,
      },
    });
    return {
      sent: false,
      view: toView(failed),
      reason: outcome.reason,
      attempted: outcome.attempted,
    };
  }

  const sent = await prisma.socialInboundMessage.update({
    where: { id: row.id },
    data: {
      status: "SENT",
      replyDraft: draft,
      replyModule: module,
      replyExternalId: outcome.externalReplyId,
      lastError: "",
    },
  });
  return { sent: true, view: toView(sent), reason: "", attempted: true };
}

function toView(row: {
  id: string;
  externalId: string;
  platform: SocialPlatform | string;
  authorHandle: string;
  text: string;
  receivedAt: Date;
  status: SocialInboundStatus | string;
  parentExternalId: string | null;
  replyDraft: string;
  replyModule: SocialModule | string | null;
  replyExternalId: string | null;
  lastError: string;
}): SocialInboundView {
  return {
    id: row.id,
    externalId: row.externalId,
    platform: row.platform as SocialPlatform,
    authorHandle: row.authorHandle,
    text: row.text,
    receivedAt: row.receivedAt.toISOString(),
    status: row.status as SocialInboundStatus,
    parentExternalId: row.parentExternalId,
    replyDraft: row.replyDraft,
    replyModule: (row.replyModule as SocialModule | null) ?? null,
    replyExternalId: row.replyExternalId,
    lastError: row.lastError,
  };
}

function isUnique(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}
