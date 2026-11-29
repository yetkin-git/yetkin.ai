/**
 * Destek karar tablosu — fail-closed.
 * Listede olmayan / şüpheli her durum → await_admin. Otomatik gönderim dar kapı.
 */

import {
  SUPPORT_AUTO_REPLY_CONFIDENCE_DEFAULT,
  type SupportDecideInput,
  type SupportDecideResult,
} from "@/lib/kernel/support/types";

/**
 * §2.6 karar tablosu.
 * - triage ignore → ignore
 * - triage escalate → await_admin
 * - aiReplyCount >= 1 → await_admin (followup)
 * - fingerprint tekrarı → await_admin
 * - sentiment NEGATIVE → await_admin
 * - confidence < floor → await_admin
 * - autoReplyEnabled + ilk temas + güven yeterli → auto_send
 * - aksi → await_admin (fail-closed)
 */
export function decideSupportReply(input: SupportDecideInput): SupportDecideResult {
  const triage = input.triage;

  if (triage.kind === "ignore") {
    return {
      action: "ignore",
      escalationReason: triage.reason,
      detail: triage.detail,
    };
  }

  if (triage.kind === "escalate") {
    return {
      action: "await_admin",
      escalationReason: triage.reason,
      detail: triage.detail,
    };
  }

  if (input.aiReplyCount >= 1) {
    return {
      action: "await_admin",
      escalationReason: "followup",
      detail: "ai_reply_count",
    };
  }

  if (
    input.previousFingerprint &&
    input.previousFingerprint === input.inboundFingerprint
  ) {
    return {
      action: "await_admin",
      escalationReason: "followup",
      detail: "fingerprint_repeat",
    };
  }

  if (input.sentiment === "NEGATIVE") {
    return {
      action: "await_admin",
      escalationReason: "sentiment",
      detail: "negative_sentiment",
    };
  }

  const floor = input.confidenceFloor ?? SUPPORT_AUTO_REPLY_CONFIDENCE_DEFAULT;
  const confidence = input.confidence;
  if (confidence == null || !Number.isFinite(confidence) || confidence < floor) {
    return {
      action: "await_admin",
      escalationReason: "low_confidence",
      detail: "confidence_below_floor",
    };
  }

  if (!input.autoReplyEnabled) {
    return {
      action: "await_admin",
      escalationReason: "none",
      detail: "auto_reply_disabled",
    };
  }

  return {
    action: "auto_send",
    escalationReason: "none",
    detail: "first_contact_confident",
  };
}
