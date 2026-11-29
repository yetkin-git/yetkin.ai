import { NextResponse } from "next/server";
import {
  parseMetaCommentWebhook,
  verifyMetaHubChallenge,
  verifyMetaHubSignature,
} from "@/lib/kernel/admin/social-inbound";
import { queueSocialInboundAutoReply } from "@/lib/kernel/admin/social-inbound-queue";
import { upsertSocialInboundMessages } from "@/lib/kernel/admin/social-inbound-write";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import { loadMergedSocialEnv } from "@/lib/kernel/admin/social-env";
import { jsonFail, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { logEvent } from "@/lib/kernel/observability/log";

export const auth = "webhook" as const;

/** Meta abonelik doğrulaması — hub.challenge düz metin döner. */
export async function GET(request: Request) {
  const requestId = resolveRequestId(request);
  const url = new URL(request.url);
  const env = loadMergedSocialEnv();
  const verified = verifyMetaHubChallenge({
    mode: url.searchParams.get("hub.mode"),
    verifyToken: url.searchParams.get("hub.verify_token"),
    challenge: url.searchParams.get("hub.challenge"),
    expectedToken: env.META_WEBHOOK_VERIFY_TOKEN ?? null,
  });
  if (!verified.ok) {
    logEvent({
      level: "warn",
      event: "social.meta.webhook.verify_failed",
      requestId,
      reason: verified.reason,
      applied: false,
    });
    return jsonFail("Yetkisiz.", 403, requestId, request);
  }
  return new NextResponse(verified.challenge, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** İmzalı yorum bildirimi. İmzasız gövde 403. */
export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return jsonFail("İstek geçersiz.", 400, requestId, request);
  }
  if (raw.length < 2 || raw.length > 200_000) {
    return jsonFail("İstek geçersiz.", 400, requestId, request);
  }

  const env = loadMergedSocialEnv();
  const appSecret = env.META_APP_SECRET?.trim() ?? "";
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  if (!verifyMetaHubSignature(raw, signature, appSecret)) {
    logEvent({
      level: "warn",
      event: "social.meta.webhook.signature_rejected",
      requestId,
      applied: false,
    });
    return jsonFail("Yetkisiz.", 403, requestId, request);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw) as unknown;
  } catch {
    return jsonFail("İstek geçersiz.", 400, requestId, request);
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return jsonFail("Veritabanı yapılandırılmamış.", 503, requestId, request);
  }

  try {
    const selfIds = [env.META_PAGE_ID, env.META_INSTAGRAM_USER_ID].filter(
      (value): value is string => Boolean(value),
    );
    const seeds = parseMetaCommentWebhook(payload, { selfIds });
    const result = await upsertSocialInboundMessages(seeds);

    // L1 kapısı: kanal şalteri ve Gemini şalteri açıksa yeni kayıtlar kuyruğa düşer.
    // Kapalıyken hiçbir model çağrısı yapılmaz; satır /admin/social kuyruğunda (L2) bekler.
    let queued = 0;
    if (result.created > 0) {
      const switches = await readSocialSwitches();
      const geminiOn = switches.channels.GEMINI;
      const metaOn = switches.channels.META;
      if (geminiOn && metaOn) {
        const created = await listNewInboundIds(result.created);
        for (const id of created) {
          const queue = await queueSocialInboundAutoReply({ id, requestId });
          if (queue.queued) {
            queued += 1;
          }
        }
      } else {
        logEvent({
          level: "info",
          event: "social.meta.webhook.l1_skipped",
          requestId,
          reason: !metaOn ? "meta_channel_disabled" : "gemini_auto_reply_disabled",
          applied: false,
        });
      }
    }

    logEvent({
      level: "info",
      event: "social.meta.webhook.ok",
      requestId,
      reason: `created=${result.created} replayed=${result.replayed} queued=${queued}`,
      applied: result.created > 0,
    });
    return jsonOk(
      {
        created: result.created,
        replayed: result.replayed,
        accepted: seeds.length,
        queued,
      },
      200,
      requestId,
      request,
    );
  } catch {
    return jsonFail("Gelen kutu yazılamadı.", 503, requestId, request);
  }
}

/**
 * Bu teslimde açılan `NEW` satırların kimlikleri. `created` sayısı kadar en yeni
 * kayıt alınır; `SENT`/`DRAFT` satırlar kuyruğa tekrar atılmaz (idempotent işleyici).
 */
async function listNewInboundIds(limit: number): Promise<string[]> {
  try {
    const { getPrisma } = await import("@/lib/kernel/db");
    const rows = await getPrisma().socialInboundMessage.findMany({
      where: { status: "NEW", autoReplied: false },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 25),
      select: { id: true },
    });
    return rows.map((row) => row.id);
  } catch {
    return [];
  }
}
