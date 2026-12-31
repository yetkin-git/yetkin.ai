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
  type SocialEscalationReason,
  type SocialInboundSeed,
  type SocialInboundStatus,
  type SocialInboundView,
} from "@/lib/kernel/admin/social-inbound";
import { loadMergedSocialEnv, readSocialCredentials } from "@/lib/kernel/admin/social-env";
import { publishSocialInboundReply } from "@/lib/kernel/admin/social-inbound-reply";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import { sealSocialReplyAudit } from "@/lib/kernel/admin/social-settings";
import { decideSocialReply } from "@/lib/kernel/admin/social-triage";
import type { SocialSwitches } from "@/lib/kernel/admin/social-policy";
import { logEvent } from "@/lib/kernel/observability/log";

export type SocialInboundUpsertResult = {
  created: number;
  replayed: number;
  /**
   * Bu teslimde **yeni açılan** satırların kimlikleri (kesin liste).
   * L1 kuyruğu yalnız bunları taşır — "en yeni NEW" taramasına düşmek bayat
   * backlog'u LLM adayı yapıyordu (SM-09).
   */
  createdIds: string[];
};

/** SENDING bu süreden eski ise süpürücü FAILED'a çeker (çökme sonrası kilit açılır). */
export const STALE_INBOUND_SENDING_MS = 5 * 60 * 1000;

export async function upsertSocialInboundMessages(
  seeds: readonly SocialInboundSeed[],
): Promise<SocialInboundUpsertResult> {
  if (seeds.length === 0) {
    return { created: 0, replayed: 0, createdIds: [] };
  }
  const prisma = getPrisma();
  let created = 0;
  let replayed = 0;
  const createdIds: string[] = [];
  for (const seed of seeds) {
    // Okuma-then-yaz yarışı: iki eşzamanlı teslim aynı satırı açmaya çalışır.
    // Tek yol `create` + tekillik hatası; ön okuma yalnız sayaç içindir.
    try {
      const row = await prisma.socialInboundMessage.create({
        data: {
          externalId: seed.externalId,
          platform: seed.platform,
          authorHandle: seed.authorHandle.slice(0, 120),
          text: seed.text.slice(0, 4000),
          receivedAt: seed.receivedAt,
          parentExternalId: seed.parentExternalId,
          status: "NEW",
        },
        select: { id: true },
      });
      created += 1;
      createdIds.push(row.id);
    } catch (error) {
      if (isUnique(error)) {
        replayed += 1;
        continue;
      }
      throw error;
    }
  }
  return { created, replayed, createdIds };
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

/**
 * Gelen mesaj listesi. `SENDING` takılı kalan satırlar görünür kalır (kilit süpürülür).
 * Sıra: bekleyenler (`NEW` → `DRAFT` → `FAILED` → `SENDING` → `SENT`) önce; bu yüzden
 * panel "yorum kuyruğu" gibi okunur — admin onayı bekleyen satır en üstte durur.
 */
export async function listSocialInboundMessages(take = 40): Promise<SocialInboundView[]> {
  await releaseStaleInboundSendings();
  const rows = await getPrisma().socialInboundMessage.findMany({
    orderBy: [{ status: "asc" }, { receivedAt: "desc" }],
    take,
  });
  return rows.map(toView);
}

export async function draftSocialInboundReply(input: {
  id: string;
  module: SocialModule | null;
  userId: string;
  /** Panel şalterleri; verilmezse okunur. Gemini kapalıyken taslak üretilmez. */
  switches?: SocialSwitches;
}): Promise<{
  view: SocialInboundView;
  note: string;
  source: "gemini" | "template";
  confidence: number | null;
  escalationReason: string;
}> {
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
  // Gemini şalteri kapalıyken manuel taslak da model çağırmaz: açık 409 döner,
  // sessiz şablon/Gemini harcaması yok (SM-09).
  const switches = input.switches ?? (await readSocialSwitches());
  if (!switches.channels.GEMINI) {
    throw new ConflictError(
      "Gemini şalteri kapalı. Yanıt taslağı üretilmez; metni elle yazıp onaylayabilirsin.",
    );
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
    geminiEnabled: true,
  });
  // Taslak üretimi eskalasyon nedenini **ezmez**: L2 işareti admin onayına kadar durur.
  const updated = await prisma.socialInboundMessage.update({
    where: { id: row.id },
    data: {
      replyDraft: reply.draft,
      replyModule: socialModule,
      status: "DRAFT",
      lastError: "",
      aiConfidence: reply.confidence,
    },
  });
  return {
    view: toView(updated),
    note: reply.note,
    source: reply.source,
    confidence: reply.confidence,
    escalationReason: row.escalationReason,
  };
}

/**
 * L1 otomatik yanıt işleyici. Webhook / Inngest çağırır; route içinde LLM çalışmaz.
 *
 * Akış (destek masası `process.ts` disiplini):
 * 1. Deterministik triyaj (`decideSocialReply`) → L2 ise **model çağrılmaz**, satır bekler.
 * 2. L1 adayıysa Gemini yanıtı üretilir; güven eşiğin altındaysa tekrar L2.
 * 3. L1 gönderimi başarılıysa `auto_replied` işaretlenir (aynı kayda ikinci AI yanıtı yok).
 * 4. Platform gönderimi düşerse satır `DRAFT`'a iner ve L2'ye düşer: uydurma başarı yok.
 *
 * Idempotent: `SENT` / `DRAFT` / `SENDING` satırlar atlanır; aynı kayda iki kez yanıt gitmez.
 */
export async function processSocialInboundAutoReply(input: {
  id: string;
  switches?: SocialSwitches;
  invoke?: Parameters<typeof generateSocialReply>[0]["invoke"];
  /**
   * `true`: panel "L1 otomatik yanıtı dene" düğmesi — açık admin aksiyonu.
   * Otomatik kuyruk yolunda DRAFT/FAILED satırlar atlanır (ikinci model çağrısı
   * israfı); yeniden üretim yalnız bu bayrakla, yani açık admin aksiyonuyla olur.
   */
  explicitAdminAction?: boolean;
}): Promise<{
  id: string;
  action: "skipped" | "auto_send" | "hold_l2";
  escalationReason: string;
  detail: string;
  sent?: boolean;
}> {
  const prisma = getPrisma();
  const row = await prisma.socialInboundMessage.findUnique({ where: { id: input.id } });
  if (!row) {
    return { id: input.id, action: "skipped", escalationReason: "none", detail: "not_found" };
  }
  // SENT/SENDING/autoReplied her yolda atlanır: çift yanıt riski.
  if (row.status === "SENT" || row.status === "SENDING" || row.autoReplied) {
    return {
      id: row.id,
      action: "skipped",
      escalationReason: row.escalationReason || "none",
      detail: `status_${row.status}`,
    };
  }
  // Otomatik yolda yalnız NEW satırlar işlenir: DRAFT zaten admin onayında bekliyor
  // (üzerine ikinci model çağrısı israftır), FAILED insan müdahalesi ister.
  // Yeniden üretim yalnız açık admin aksiyonuyla (`explicitAdminAction`) olur.
  if (!input.explicitAdminAction && row.status !== "NEW") {
    return {
      id: row.id,
      action: "skipped",
      escalationReason: row.escalationReason || "none",
      detail: `status_${row.status}`,
    };
  }
  const inbound = row.text.trim();
  if (inbound.length < 2) {
    return { id: row.id, action: "skipped", escalationReason: "none", detail: "empty_text" };
  }

  const switches = input.switches ?? (await readSocialSwitches());
  const kind = row.externalId.includes(":dm:") ? "DM" : "COMMENT";

  // Deterministik ön karar: DM / enjeksiyon / hassas / insan / olumsuz duygu → model hiç çağrılmaz.
  const preflight = decideSocialReply({
    text: inbound,
    kind,
    confidence: null,
    source: "template",
    switches,
  });
  if (preflight.action === "hold_l2" && isPreflightStopReason(preflight.reason)) {
    await holdForAdmin(row.id, preflight.reason, preflight.detail, undefined, {
      explicitAdminAction: input.explicitAdminAction === true,
    });
    return {
      id: row.id,
      action: "hold_l2",
      escalationReason: preflight.reason,
      detail: preflight.detail,
    };
  }

  const socialModule = resolveInboundReplyModule({
    selected: null,
    stored: row.replyModule && isSocialModule(row.replyModule) ? row.replyModule : null,
    inbound,
  });
  const generated = await generateSocialReply({
    inbound,
    module: socialModule,
    // Sistem aktörü: sahte `social-inbound:<id>` kullanıcı FK ihlaliyle kullanım
    // kaydını kaybettiriyordu. `null` FK-güvenli; kullanım yine yazılır (SM-11).
    userId: null,
    // Aggregate L1 scope: satır kimliği her mesajda yeni hız tavanı kovası açıyordu.
    rateLimitIdentifier: "social-l1-global",
    geminiEnabled: switches.channels.GEMINI,
    invoke: input.invoke,
  });

  const decision = decideSocialReply({
    text: inbound,
    kind,
    confidence: generated.confidence,
    source: generated.source,
    alreadyAutoReplied: row.autoReplied,
    switches,
  });

  if (decision.action === "hold_l2") {
    // Taslak **yine de** yazılır: admin onayı boş ekrandan değil hazır metinden başlar.
    await holdForAdmin(
      row.id,
      decision.reason,
      decision.detail,
      {
        replyDraft: generated.draft,
        replyModule: socialModule,
        aiConfidence: generated.confidence,
      },
      { explicitAdminAction: input.explicitAdminAction === true },
    );
    return { id: row.id, action: "hold_l2", escalationReason: decision.reason, detail: decision.detail };
  }

  // L1 gönderimi: koşullu claim — iki eşzamanlı adım platforma tek yazma çıkarır.
  // Açık admin aksiyonunda DRAFT/FAILED satır da claim'lenebilir (yeniden deneme
  // yalnız oradan akar); SENT/SENDING her iki yolda da dışarıda kalır.
  const claim = await prisma.socialInboundMessage.updateMany({
    where: input.explicitAdminAction
      ? { id: row.id, status: { in: ["NEW", "DRAFT", "FAILED"] }, autoReplied: false }
      : { id: row.id, status: "NEW", autoReplied: false },
    data: {
      status: "SENDING",
      replyDraft: generated.draft,
      replyModule: socialModule,
      aiConfidence: generated.confidence,
      escalationReason: "",
      lastError: "",
    },
  });
  if (claim.count === 0) {
    return { id: row.id, action: "skipped", escalationReason: "none", detail: "claim_lost" };
  }

  const creds = readSocialCredentials(loadMergedSocialEnv());
  const outcome = await publishSocialInboundReply(
    {
      platform: row.platform as SocialPlatform,
      externalId: row.externalId,
      parentExternalId: row.parentExternalId,
      draft: generated.draft,
    },
    creds,
  );

  if (!outcome.ok) {
    // Gönderim düştü: uydurma başarı yazılmaz. Satır taslak olarak admin onayına düşer.
    await prisma.socialInboundMessage.update({
      where: { id: row.id },
      data: {
        status: "DRAFT",
        lastError: outcome.reason.slice(0, 500),
        replyDraft: generated.draft,
        replyModule: socialModule,
        aiConfidence: generated.confidence,
        escalationReason: outcome.attempted ? "low_confidence" : "none",
      },
    });
    logEvent({
      level: "warn",
      event: "social.reply.auto_failed",
      reason: outcome.reason.slice(0, 160),
      applied: false,
    });
    return {
      id: row.id,
      action: "hold_l2",
      escalationReason: outcome.attempted ? "low_confidence" : "none",
      detail: "platform_failed",
      sent: false,
    };
  }

  await prisma.socialInboundMessage.update({
    where: { id: row.id },
    data: {
      status: "SENT",
      replyExternalId: outcome.externalReplyId,
      autoReplied: true,
      lastError: "",
      escalationReason: "",
    },
  });
  await sealSocialReplyAudit({
    actorUserId: process.env.SUPER_ADMIN_USER_ID?.trim() ?? "",
    action: "social.reply.auto",
    target: row.externalId.slice(0, 180),
    detail: `platform=${row.platform}; replyExternalId=${outcome.externalReplyId ?? ""}`,
  });
  logEvent({
    level: "info",
    event: "social.reply.auto_sent",
    action: row.platform,
    purpose: "L1",
    applied: true,
  });
  return {
    id: row.id,
    action: "auto_send",
    escalationReason: "none",
    detail: decision.detail,
    sent: true,
  };
}

/**
 * Model çağrısından **önce** durduran nedenler (deterministik filtre).
 * `low_confidence` ve `none` burada değildir: onlar için önce taslak üretilir, sonra
 * güven/eşik kapısı bakılır — admin onayı boş ekrandan değil hazır metinden başlar.
 * `auto_reply_disabled` ise durdurucudur: Gemini şalteri kapalıyken model harcaması
 * yapılmaz; satır taslaksız insan onayına düşer.
 */
function isPreflightStopReason(reason: SocialEscalationReason): boolean {
  return (
    reason === "dm_request" ||
    reason === "prompt_injection" ||
    reason === "human_request" ||
    reason === "sensitive" ||
    reason === "sentiment" ||
    reason === "auto_reply_disabled"
  );
}

/** L2: satır admin onayına düşer. Taslak varsa korunur, yoksa boş kalır (admin üretir). */
async function holdForAdmin(
  id: string,
  reason: SocialEscalationReason,
  detail: string,
  draft?: { replyDraft: string; replyModule: SocialModule; aiConfidence: number | null },
  options: { explicitAdminAction?: boolean } = {},
): Promise<void> {
  try {
    await getPrisma().socialInboundMessage.updateMany({
      // Otomatik yol yalnız NEW'den yazar; açık admin aksiyonu DRAFT/FAILED
      // satırın taslağını yenileyebilir (yeniden üretim yalnız oradan akar).
      where: options.explicitAdminAction
        ? { id, status: { in: ["NEW", "DRAFT", "FAILED"] } }
        : { id, status: "NEW" },
      data: {
        ...(draft
          ? {
              status: "DRAFT",
              replyDraft: draft.replyDraft,
              replyModule: draft.replyModule,
              aiConfidence: draft.aiConfidence,
            }
          : {}),
        escalationReason: reason,
        lastError: detail.slice(0, 500),
      },
    });
  } catch {
    // Bekleme yazısı düşerse satır NEW kalır; panelde yine görünür (admin onayı şart).
  }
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
  const inboundModule = resolveInboundReplyModule({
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
      replyModule: inboundModule,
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
        replyModule: inboundModule,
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
      replyModule: inboundModule,
      replyExternalId: outcome.externalReplyId,
      lastError: "",
      escalationReason: "",
    },
  });
  // L2 kararı admin tarafından uygulandı: iz satırı yazılır (metin ve jeton yazılmaz).
  await sealSocialReplyAudit({
    actorUserId: process.env.SUPER_ADMIN_USER_ID?.trim() ?? "",
    action: "social.reply.admin",
    target: row.externalId.slice(0, 180),
    detail: `platform=${row.platform}; replyExternalId=${outcome.externalReplyId ?? ""}`,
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
  autoReplied?: boolean;
  aiConfidence?: number | null;
  escalationReason?: string;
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
    autoReplied: row.autoReplied ?? false,
    aiConfidence: row.aiConfidence ?? null,
    escalationReason: row.escalationReason ?? "",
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
