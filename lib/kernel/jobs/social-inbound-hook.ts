/**
 * X mention poller kancası.
 * Inngest cron yalnız bu kancayı çağırır. Bearer yoksa ağ çağrısı yok.
 */

import {
  pollXMentions,
  readXBearerToken,
  type XMentionsPollResult,
} from "@/lib/kernel/admin/social-x-mentions";

export type SocialXMentionsSkipReason = "x_bearer_missing" | "database_unconfigured";

export function socialXMentionsPreflight(): SocialXMentionsSkipReason | null {
  if (!readXBearerToken()) {
    return "x_bearer_missing";
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return "database_unconfigured";
  }
  return null;
}

export function socialXMentionsSkippedResult(
  reason: SocialXMentionsSkipReason,
): XMentionsPollResult {
  return { ok: true, skipped: reason, created: 0, replayed: 0, fetched: 0 };
}

export async function runSocialXMentionsPoll(): Promise<XMentionsPollResult> {
  const skipped = socialXMentionsPreflight();
  if (skipped) {
    return socialXMentionsSkippedResult(skipped);
  }
  return pollXMentions();
}
