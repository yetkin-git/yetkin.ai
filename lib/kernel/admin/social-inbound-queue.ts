/**
 * L1 otomatik yanıt kuyruğu — Inngest olayı veya güvenli arka plan adımı.
 * Webhook ACK hızı için LLM burada çağrılmaz. Asla throw etmez.
 */

import "server-only";

import { canSendInngestEvents } from "@/lib/kernel/jobs/inngest-guard";
import { INNGEST_EVENTS, inngest } from "@/lib/kernel/jobs/inngest";
import { processSocialInboundAutoReply } from "@/lib/kernel/admin/social-inbound-write";
import { logEvent } from "@/lib/kernel/observability/log";

export type SocialAutoReplyQueueResult = {
  queued: boolean;
  mode: "inngest" | "background" | "skipped";
  reason?: string;
};

export async function queueSocialInboundAutoReply(input: {
  id: string;
  requestId?: string;
}): Promise<SocialAutoReplyQueueResult> {
  const id = input.id.trim();
  if (id.length < 8) {
    return { queued: false, mode: "skipped", reason: "invalid_id" };
  }

  try {
    if (canSendInngestEvents()) {
      await inngest.send({
        name: INNGEST_EVENTS.SOCIAL_AUTO_REPLY_REQUESTED,
        data: { inboundId: id, requestId: input.requestId ?? "" },
      });
      logEvent({
        level: "info",
        event: "social.reply.queued",
        requestId: input.requestId,
        reason: id,
        applied: true,
      });
      return { queued: true, mode: "inngest" };
    }

    // Geliştirme / Inngest kapalı: ACK sonrası arka plan. Hata yutulur (satır NEW kalır).
    void processSocialInboundAutoReply({ id }).catch((error) => {
      logEvent({
        level: "warn",
        event: "social.reply.background_failed",
        requestId: input.requestId,
        reason: id,
        errorName: error instanceof Error ? error.name : "unknown",
        applied: false,
      });
    });
    logEvent({
      level: "info",
      event: "social.reply.queue_background",
      requestId: input.requestId,
      reason: "inngest_unconfigured",
      applied: true,
    });
    return { queued: true, mode: "background", reason: "inngest_unconfigured" };
  } catch (error) {
    logEvent({
      level: "warn",
      event: "social.reply.queue_failed",
      requestId: input.requestId,
      reason: id,
      errorName: error instanceof Error ? error.name : "unknown",
      applied: false,
    });
    return { queued: false, mode: "skipped", reason: "queue_failed" };
  }
}
