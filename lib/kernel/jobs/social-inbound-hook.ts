/**
 * X mention poller kancası.
 * Inngest cron yalnız bu kancayı çağırır. Bearer yoksa ağ çağrısı yok.
 * X kanal şalteri (veya Gemini/L1 şalteri) kapalıysa `/2/users/me` ve mention
 * API'sine hiç çıkılmaz — poller L1 hattını besler, hat kapalıysa okuma israftır.
 */

import {
  pollXMentions,
  readXBearerToken,
  type XMentionsPollResult,
} from "@/lib/kernel/admin/social-x-mentions";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";

export type SocialXMentionsSkipReason =
  | "x_bearer_missing"
  | "database_unconfigured"
  | "x_channel_disabled"
  | "gemini_disabled";

/** Senkron anahtar kontrolü — bearer yoksa DB okumaya bile gerek yok. */
export function socialXMentionsKeyPreflight(): "x_bearer_missing" | "database_unconfigured" | null {
  if (!readXBearerToken()) {
    return "x_bearer_missing";
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return "database_unconfigured";
  }
  return null;
}

/**
 * Tam preflight: anahtar + panel şalterleri. X şalteri kapalıysa dış API'ye
 * hiç çıkılmaz; Gemini/L1 kapalıyken mention'lar yalnız işlenmemiş backlog
 * olacağından okuma da yapılmaz (açık log ile atlanır).
 */
export async function socialXMentionsPreflight(): Promise<SocialXMentionsSkipReason | null> {
  const keySkip = socialXMentionsKeyPreflight();
  if (keySkip) {
    return keySkip;
  }
  try {
    const switches = await readSocialSwitches();
    if (!switches.channels.X) {
      return "x_channel_disabled";
    }
    if (!switches.channels.GEMINI) {
      return "gemini_disabled";
    }
  } catch {
    // Şalter okunamazsa fail-soft: env yedeği okuyan readSocialSwitches fırlatmaz;
    // buraya düşersek beklenmedik hata — poller çalışmasın (güvenli taraf).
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
  const skipped = await socialXMentionsPreflight();
  if (skipped) {
    return socialXMentionsSkippedResult(skipped);
  }
  return pollXMentions();
}
