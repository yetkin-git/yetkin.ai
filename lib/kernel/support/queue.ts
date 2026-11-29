/**
 * Destek AI kuyruğu — Inngest event veya güvenli arka plan adımı.
 * Webhook ACK hızı için LLM burada çağrılmaz.
 */

import "server-only";

import { canSendInngestEvents } from "@/lib/kernel/jobs/inngest-guard";
import { INNGEST_EVENTS, inngest } from "@/lib/kernel/jobs/inngest";
import { logEvent } from "@/lib/kernel/observability/log";
import { processSupportReplyRequested } from "@/lib/kernel/support/process";

export type SupportQueueResult = {
  queued: boolean;
  mode: "inngest" | "background" | "skipped";
  reason?: string;
};

/**
 * `support/reply-requested` olayını atar. Inngest yoksa arka planda işler.
 * Asla throw etmez.
 */
export async function queueSupportReplyRequested(input: {
  threadId: string;
  requestId?: string;
}): Promise<SupportQueueResult> {
  const threadId = input.threadId.trim();
  if (threadId.length < 8) {
    return { queued: false, mode: "skipped", reason: "invalid_thread" };
  }

  try {
    if (canSendInngestEvents()) {
      await inngest.send({
        name: INNGEST_EVENTS.SUPPORT_REPLY_REQUESTED,
        data: { threadId, requestId: input.requestId ?? "" },
      });
      logEvent({
        level: "info",
        event: "support.reply.queued",
        requestId: input.requestId,
        reason: threadId,
        applied: true,
      });
      return { queued: true, mode: "inngest" };
    }

    // Geliştirme / Inngest kapalı: ACK sonrası arka plan. Hata yutulur.
    void processSupportReplyRequested({ threadId }).catch((error) => {
      logEvent({
        level: "warn",
        event: "support.reply.background_failed",
        requestId: input.requestId,
        reason: threadId,
        errorName: error instanceof Error ? error.name : "unknown",
        applied: false,
      });
    });
    logEvent({
      level: "info",
      event: "support.reply.queue_background",
      requestId: input.requestId,
      reason: "inngest_unconfigured",
      applied: true,
    });
    return { queued: true, mode: "background", reason: "inngest_unconfigured" };
  } catch (error) {
    logEvent({
      level: "warn",
      event: "support.reply.queue_failed",
      requestId: input.requestId,
      reason: threadId,
      errorName: error instanceof Error ? error.name : "unknown",
      applied: false,
    });
    return { queued: false, mode: "skipped", reason: "queue_failed" };
  }
}
