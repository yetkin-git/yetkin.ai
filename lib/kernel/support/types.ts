/** Destek çekirdeği — saf tip sözleşmesi. Ağ / DB yok. */

export const SUPPORT_CHANNELS = ["EMAIL", "WEB"] as const;
export type SupportChannel = (typeof SUPPORT_CHANNELS)[number];

export const SUPPORT_THREAD_STATUSES = [
  "NEW",
  "AI_SENT",
  "AWAITING_ADMIN",
  "DRAFT_READY",
  "SENT",
  "CLOSED",
  "IGNORED",
] as const;
export type SupportThreadStatus = (typeof SUPPORT_THREAD_STATUSES)[number];

export const SUPPORT_SENTIMENTS = ["NEGATIVE", "NEUTRAL", "POSITIVE"] as const;
export type SupportSentiment = (typeof SUPPORT_SENTIMENTS)[number];

export const SUPPORT_DIRECTIONS = ["INBOUND", "OUTBOUND"] as const;
export type SupportDirection = (typeof SUPPORT_DIRECTIONS)[number];

export const SUPPORT_MESSAGE_STATUSES = [
  "RECEIVED",
  "DRAFT",
  "SENDING",
  "SENT",
  "FAILED",
  "IGNORED",
] as const;
export type SupportMessageStatus = (typeof SUPPORT_MESSAGE_STATUSES)[number];

export const SUPPORT_ACTORS = ["AI", "ADMIN", "SYSTEM"] as const;
export type SupportActor = (typeof SUPPORT_ACTORS)[number];

export const SUPPORT_ESCALATION_REASONS = [
  "human_request",
  "sensitive",
  "followup",
  "sentiment",
  "low_confidence",
  "ai_failed",
  "sla",
  "loop",
  "loop_suspect",
  "none",
] as const;
export type SupportEscalationReason = (typeof SUPPORT_ESCALATION_REASONS)[number];

export const SUPPORT_LOOP_MARKER = "destek@yetkin.ai" as const;
export const SUPPORT_TEXT_BODY_MAX = 20_000;
export const SUPPORT_SUBJECT_MAX = 300;
export const SUPPORT_NAME_MAX = 120;
export const SUPPORT_EMAIL_MAX = 320;
export const SUPPORT_LOOP_COOLDOWN_MS = 60_000;
export const SUPPORT_AUTO_REPLY_CONFIDENCE_DEFAULT = 80;

/** Giden yanıt başlıkları — döngü ve RFC 3834 mührü. */
export const SUPPORT_OUTBOUND_HEADERS = {
  "Auto-Submitted": "auto-replied",
  "X-Auto-Response-Suppress": "All",
  "X-Loop": SUPPORT_LOOP_MARKER,
} as const;

export type SupportInboundHeaders = {
  autoSubmitted?: string | null;
  precedence?: string | null;
  listId?: string | null;
  listUnsubscribe?: string | null;
  contentType?: string | null;
  xLoop?: string | null;
  returnPath?: string | null;
  from?: string | null;
};

export type SupportTriageInput = {
  fromEmail: string;
  subject: string;
  textBody: string;
  headers?: SupportInboundHeaders;
  /** Kendi gönderen adreslerimiz (LEGAL_SUPPORT + AUTH/NOTICE/OUTREACH from). */
  ownAddresses?: readonly string[];
  nowMs?: number;
  lastOutboundAtMs?: number | null;
};

export type SupportTriageResult =
  | { kind: "ignore"; reason: SupportEscalationReason; detail: string }
  | {
      kind: "escalate";
      reason: Extract<
        SupportEscalationReason,
        "human_request" | "sensitive" | "followup" | "loop_suspect"
      >;
      detail: string;
    }
  | { kind: "continue"; fingerprint: string };

export type SupportDecideInput = {
  triage: SupportTriageResult;
  aiReplyCount: number;
  inboundFingerprint: string;
  previousFingerprint?: string;
  confidence?: number | null;
  sentiment?: SupportSentiment | null;
  autoReplyEnabled: boolean;
  confidenceFloor?: number;
};

export type SupportDecideResult =
  | { action: "ignore"; escalationReason: SupportEscalationReason; detail: string }
  | { action: "await_admin"; escalationReason: SupportEscalationReason; detail: string }
  | { action: "auto_send"; escalationReason: "none"; detail: string };
