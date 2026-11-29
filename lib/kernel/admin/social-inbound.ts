/**
 * Sosyal gelen kutu — saf kurallar.
 * Webhook imzası, Meta/X parse, durum etiketleri. Anahtar değeri dönmez.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import type { SocialModule, SocialPlatform } from "@/lib/kernel/admin/social-desk";

export const SOCIAL_INBOUND_STATUSES = ["NEW", "DRAFT", "SENDING", "SENT", "FAILED"] as const;

export type SocialInboundStatus = (typeof SOCIAL_INBOUND_STATUSES)[number];

export type SocialInboundView = {
  id: string;
  externalId: string;
  platform: SocialPlatform;
  authorHandle: string;
  text: string;
  receivedAt: string;
  status: SocialInboundStatus;
  parentExternalId: string | null;
  replyDraft: string;
  replyModule: SocialModule | null;
  replyExternalId: string | null;
  lastError: string;
};

export type SocialInboundSeed = {
  externalId: string;
  platform: SocialPlatform;
  authorHandle: string;
  /** Yazarın platform kimliği — kendi yanıtımızı ayıklamak için. */
  authorId?: string;
  text: string;
  receivedAt: Date;
  parentExternalId: string | null;
};

/** Meta `X-Hub-Signature-256: sha256=<hex>` doğrulaması. İmzasız gövde reddedilir. */
export function verifyMetaHubSignature(rawBody: string, signatureHeader: string, appSecret: string): boolean {
  const presented = signatureHeader.trim();
  if (!presented || !appSecret || appSecret.length < 8) {
    return false;
  }
  const prefix = "sha256=";
  if (!presented.toLowerCase().startsWith(prefix)) {
    return false;
  }
  const hex = presented.slice(prefix.length).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/u.test(hex)) {
    return false;
  }
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(hex, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Meta abonelik doğrulaması: hub.mode=subscribe + doğrulama jetonu. */
export function verifyMetaHubChallenge(input: {
  mode: string | null;
  verifyToken: string | null;
  challenge: string | null;
  expectedToken: string | null;
}): { ok: true; challenge: string } | { ok: false; reason: string } {
  const mode = (input.mode ?? "").trim();
  const presented = (input.verifyToken ?? "").trim();
  const challenge = (input.challenge ?? "").trim();
  const expected = (input.expectedToken ?? "").trim();
  if (mode !== "subscribe") {
    return { ok: false, reason: "hub.mode subscribe değil." };
  }
  if (!challenge || challenge.length > 512) {
    return { ok: false, reason: "hub.challenge yok." };
  }
  if (!expected || expected.length < 8) {
    return { ok: false, reason: "Doğrulama jetonu yapılandırılmamış." };
  }
  if (!presented || presented.length !== expected.length) {
    return { ok: false, reason: "hub.verify_token uyuşmuyor." };
  }
  const a = Buffer.from(presented, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (!timingSafeEqual(a, b)) {
    return { ok: false, reason: "hub.verify_token uyuşmuyor." };
  }
  return { ok: true, challenge };
}

export function parseMetaCommentWebhook(
  payload: unknown,
  options: { selfIds?: readonly string[] } = {},
): SocialInboundSeed[] {
  if (!isRecord(payload) || !Array.isArray(payload.entry)) {
    return [];
  }
  const selfIds = new Set(
    (options.selfIds ?? []).map((id) => id.trim()).filter((id) => id.length > 0),
  );
  const seeds: SocialInboundSeed[] = [];
  const objectKind = typeof payload.object === "string" ? payload.object : "";
  for (const entry of payload.entry) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) {
      continue;
    }
    const receivedAt = unixMs(entry.time) ?? new Date();
    for (const change of entry.changes) {
      if (!isRecord(change) || !isRecord(change.value)) {
        continue;
      }
      const field = typeof change.field === "string" ? change.field : "";
      const value = change.value;
      const seed = parseMetaChange({ objectKind, field, value, receivedAt });
      // Kendi yanıtımız gelen kutuya düşerse sonsuz yanıt döngüsü açılır.
      if (seed && !(seed.authorId && selfIds.has(seed.authorId))) {
        seeds.push(seed);
      }
    }
  }
  return seeds;
}

export function parseXMentionsPayload(payload: unknown): SocialInboundSeed[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    return [];
  }
  const users = new Map<string, string>();
  if (isRecord(payload.includes) && Array.isArray(payload.includes.users)) {
    for (const user of payload.includes.users) {
      if (!isRecord(user)) {
        continue;
      }
      const id = typeof user.id === "string" ? user.id.trim() : "";
      const username = typeof user.username === "string" ? user.username.trim() : "";
      if (id && username) {
        users.set(id, username.startsWith("@") ? username : `@${username}`);
      }
    }
  }
  const seeds: SocialInboundSeed[] = [];
  for (const row of payload.data) {
    if (!isRecord(row)) {
      continue;
    }
    const id = typeof row.id === "string" ? row.id.trim() : "";
    const text = typeof row.text === "string" ? row.text.trim() : "";
    if (!id || id.length > 200 || text.length < 1) {
      continue;
    }
    const authorId = typeof row.author_id === "string" ? row.author_id.trim() : "";
    const created = typeof row.created_at === "string" ? new Date(row.created_at) : new Date();
    const receivedAt = Number.isFinite(created.getTime()) ? created : new Date();
    seeds.push({
      externalId: `x:mention:${id}`,
      platform: "X",
      authorHandle: users.get(authorId) ?? (authorId ? `id:${authorId}` : ""),
      authorId: authorId || undefined,
      text: text.slice(0, 4000),
      receivedAt,
      parentExternalId: id,
    });
  }
  return seeds;
}

function parseMetaChange(input: {
  objectKind: string;
  field: string;
  value: Record<string, unknown>;
  receivedAt: Date;
}): SocialInboundSeed | null {
  const value = input.value;
  const isInstagram = input.objectKind === "instagram";
  // Instagram `field: comments` / `text`; Facebook yorumu `field: feed` / `message`.
  // İki alan adı da kabul edilir; platform `object` ile belirlenir, alan adıyla değil.
  if ((isInstagram || input.field === "comments" || input.field === "feed") && isCommentValue(value)) {
    const id = stringId(value.id) ?? stringId(value.comment_id);
    const text =
      (typeof value.text === "string" && value.text.trim()) ||
      (typeof value.message === "string" && value.message.trim()) ||
      "";
    if (!id || !text) {
      return null;
    }
    const from = isRecord(value.from) ? value.from : null;
    const handle =
      (typeof from?.username === "string" && from.username.trim()) ||
      (typeof from?.name === "string" && from.name.trim()) ||
      (typeof from?.id === "string" && from.id.trim()) ||
      "";
    return {
      externalId: isInstagram ? `meta:ig:${id}` : `meta:fb:${id}`,
      platform: isInstagram ? "INSTAGRAM" : "FACEBOOK",
      authorHandle: handle.slice(0, 120),
      authorId: typeof from?.id === "string" ? from.id : undefined,
      text: text.slice(0, 4000),
      receivedAt: input.receivedAt,
      parentExternalId:
        stringId(value.media_id) ?? stringId(value.post_id) ?? stringId(value.parent_id),
    };
  }
  return null;
}

/** `feed` alanı etkileşim de olabilir; yalnız yorum şekli kabul edilir. */
function isCommentValue(value: Record<string, unknown>): boolean {
  if (typeof value.item === "string") {
    const verb = typeof value.verb === "string" ? value.verb : "add";
    return value.item === "comment" && (verb === "add" || verb === "edited");
  }
  return true;
}

function stringId(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 200 ? trimmed : null;
}

function unixMs(value: unknown): Date | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  const ms = value > 1_000_000_000_000 ? value : value * 1000;
  const date = new Date(ms);
  return Number.isFinite(date.getTime()) ? date : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
