/**
 * X mention poller — `X_BEARER_TOKEN` ile `GET /2/users/:id/mentions`.
 * Aynı mention.id ikinci kez satır açmaz (external_id tekil).
 */

import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { loadMergedSocialEnv } from "@/lib/kernel/admin/social-env";
import { parseXMentionsPayload } from "@/lib/kernel/admin/social-inbound";
import { queueSocialInboundAutoReply } from "@/lib/kernel/admin/social-inbound-queue";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import { upsertSocialInboundMessages } from "@/lib/kernel/admin/social-inbound-write";
import type { SocialFetch } from "@/lib/kernel/admin/social-publish";

const X_API = "https://api.twitter.com/2";

export type XMentionsPollResult =
  | { ok: true; skipped?: undefined; created: number; replayed: number; fetched: number }
  | { ok: true; skipped: string; created: 0; replayed: 0; fetched: 0 }
  | { ok: false; reason: string; created: 0; replayed: 0; fetched: 0 };

/** Sayfa başına üst sınır (X v2 `max_results` tavanı). */
export const X_MENTIONS_PAGE_SIZE = 100;
/** Tek turda en fazla sayfa — 15 dk'lık dilimde 300 mention yeterli. */
export const X_MENTIONS_MAX_PAGES = 3;
/** Örtüşme penceresi: sınır dakikasında düşen mention kaybolmaz. */
export const X_MENTIONS_OVERLAP_MS = 10 * 60 * 1000;

export async function pollXMentions(fetchImpl: SocialFetch = fetch): Promise<XMentionsPollResult> {
  const bearer = readXBearerToken();
  if (!bearer) {
    return { ok: true, skipped: "x_bearer_missing", created: 0, replayed: 0, fetched: 0 };
  }

  const userId = await resolveXUserId(bearer, fetchImpl);
  if (!userId.ok) {
    return { ok: false, reason: userId.reason, created: 0, replayed: 0, fetched: 0 };
  }

  const startTime = await resolveXStartTime();
  let nextToken: string | null = null;
  let fetched = 0;
  let created = 0;
  let replayed = 0;

  for (let page = 0; page < X_MENTIONS_MAX_PAGES; page += 1) {
    const url = new URL(`${X_API}/users/${encodeURIComponent(userId.id)}/mentions`);
    url.searchParams.set("max_results", String(X_MENTIONS_PAGE_SIZE));
    url.searchParams.set("tweet.fields", "created_at,author_id,conversation_id");
    url.searchParams.set("expansions", "author_id");
    url.searchParams.set("user.fields", "username");
    if (startTime) {
      url.searchParams.set("start_time", startTime);
    }
    if (nextToken) {
      url.searchParams.set("pagination_token", nextToken);
    }

    let payload: unknown;
    try {
      const response = await fetchImpl(url.toString(), {
        method: "GET",
        headers: { Authorization: `Bearer ${bearer}` },
        signal: AbortSignal.timeout(15_000),
      });
      const raw = await response.text();
      if (!response.ok) {
        // İlk sayfa düştüyse tur başarısızdır; sonraki sayfada durmak yeterli.
        if (page === 0) {
          return {
            ok: false,
            reason: `X mentions ${response.status}: ${scrub(raw, bearer).slice(0, 180)}`,
            created: 0,
            replayed: 0,
            fetched: 0,
          };
        }
        break;
      }
      payload = raw ? (JSON.parse(raw) as unknown) : { data: [] };
    } catch {
      if (page === 0) {
        return { ok: false, reason: "X mentions çağrısı tamamlanamadı.", created: 0, replayed: 0, fetched: 0 };
      }
      break;
    }

    const seeds = parseXMentionsPayload(payload);
    fetched += seeds.length;
    const upsert = await upsertSocialInboundMessages(seeds);
    created += upsert.created;
    replayed += upsert.replayed;

    nextToken = readNextToken(payload);
    if (!nextToken || seeds.length === 0) {
      break;
    }
  }

  // L1 hattı: Gemini + X şalteri açıksa bu turda açılan mention'lar
  // `processSocialInboundAutoReply`'a düşer (triage fail-closed; şalter
  // kapalıyken model çağrısı yok, satır admin onayında bekler).
  if (created > 0) {
    await queueNewXInboundAutoReplies(created);
  }

  return { ok: true, created, replayed, fetched };
}

/**
 * Bu turda açılan en yeni `created` kadar X `NEW` satırını L1 kuyruğuna atar.
 * Meta webhook'unun `listNewInboundIds` disipliniyle aynı; platform süzgeci X'tir.
 */
async function queueNewXInboundAutoReplies(created: number): Promise<void> {
  try {
    const switches = await readSocialSwitches();
    if (!switches.channels.GEMINI || !switches.channels.X) {
      return;
    }
    const rows = await getPrisma().socialInboundMessage.findMany({
      where: { platform: "X", status: "NEW", autoReplied: false },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(created, 1), 25),
      select: { id: true },
    });
    for (const row of rows) {
      await queueSocialInboundAutoReply({ id: row.id });
    }
  } catch {
    // Kuyruk hatası poller sonucunu düşürmez; satırlar NEW kalır, admin görür.
  }
}

/**
 * Pencere başlangıcı: kuyruktaki en yeni X mention zamanı eksi örtüşme.
 * Yoksa son 24 saat. `start_time` gelecekte olamaz; üst sınır şimdidir.
 */
async function resolveXStartTime(now: Date = new Date()): Promise<string | null> {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  let newest: Date | null = null;
  try {
    const row = await getPrisma().socialInboundMessage.findFirst({
      where: { platform: "X" },
      orderBy: { receivedAt: "desc" },
      select: { receivedAt: true },
    });
    newest = row?.receivedAt ?? null;
  } catch {
    newest = null;
  }
  const start = newest ? new Date(newest.getTime() - X_MENTIONS_OVERLAP_MS) : dayAgo;
  // X `start_time` geleceği reddeder; en geç şimdi.
  return (start.getTime() > now.getTime() ? now : start).toISOString();
}

function readNextToken(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const meta = (payload as { meta?: unknown }).meta;
  if (!meta || typeof meta !== "object") {
    return null;
  }
  const token = (meta as { next_token?: unknown }).next_token;
  return typeof token === "string" && token.trim() ? token.trim() : null;
}

async function resolveXUserId(
  bearer: string,
  fetchImpl: SocialFetch,
): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
  try {
    const response = await fetchImpl(`${X_API}/users/me`, {
      method: "GET",
      headers: { Authorization: `Bearer ${bearer}` },
      signal: AbortSignal.timeout(12_000),
    });
    const raw = await response.text();
    if (!response.ok) {
      return { ok: false, reason: `X /users/me ${response.status}: ${scrub(raw, bearer).slice(0, 120)}` };
    }
    const parsed = JSON.parse(raw) as { data?: { id?: unknown } };
    const id = typeof parsed.data?.id === "string" ? parsed.data.id.trim() : "";
    if (!id) {
      return { ok: false, reason: "X kullanıcı kimliği dönmedi." };
    }
    return { ok: true, id };
  } catch {
    return { ok: false, reason: "X kullanıcı kimliği alınamadı." };
  }
}

function unwrap(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }
  let value = raw.replace(/^\uFEFF/u, "").trim();
  const quote = value[0];
  if ((quote === '"' || quote === "'") && value.length >= 2 && value.endsWith(quote)) {
    value = value.slice(1, -1).trim();
  }
  return value.length > 0 ? value : null;
}

export function readXBearerToken(
  env: ReturnType<typeof loadMergedSocialEnv> = loadMergedSocialEnv(),
): string | null {
  const bearer = unwrap(env.X_BEARER_TOKEN);
  return bearer && bearer.length >= 8 ? bearer : null;
}

function scrub(raw: string, secret: string): string {
  return raw.split(secret).join("[gizli]").replace(/\s+/gu, " ").trim();
}
