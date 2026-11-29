/**
 * X mention poller kancası.
 * Inngest cron yalnız bu kancayı çağırır. Bearer yoksa ağ çağrısı yok.
 */

import { pollXMentions, type XMentionsPollResult } from "@/lib/kernel/admin/social-x-mentions";

export async function runSocialXMentionsPoll(): Promise<XMentionsPollResult> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { ok: true, skipped: "database_unconfigured", created: 0, replayed: 0, fetched: 0 };
  }
  return pollXMentions();
}
