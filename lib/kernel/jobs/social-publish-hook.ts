/**
 * Sosyal otonom yayın kancası.
 *
 * Inngest cron yalnız bu kancayı çağırır. Ana şalter **panel satırından** (yoksa env
 * yedeğinden) okunur; kapalıyken platform çağrısı yapılmaz. Kanal şalteri kapalı
 * satırlar turdan düşer. Tavan dolunca `daily_limit_reached` ile temiz çıkar.
 */

import {
  socialDailyLimit,
  socialPlatformHourlyLimit,
  type SocialAutopublishGate,
} from "@/lib/kernel/admin/social-policy";
import {
  readSocialSwitches,
  SOCIAL_SETTINGS_ID,
} from "@/lib/kernel/admin/social-settings";
import { ensureSpecialDayDrafts } from "@/lib/kernel/admin/social-special-day-produce";
import {
  countPublishedToday,
  listDueSocialPublishIds,
  publishDueSocialQueueItem,
  readSocialDailyReservations,
} from "@/lib/kernel/admin/social-write";
import type { SocialPostStatus } from "@/lib/kernel/admin/social-desk";

export type SocialPublishSingleView = {
  published: boolean;
  status: SocialPostStatus;
  reason: string;
  externalPostId: string | null;
  skipped?: string;
};

export async function readSocialAutopublishGate(): Promise<SocialAutopublishGate> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { skip: true, reason: "database_unconfigured" };
  }
  // Kaynak: panel satırı → env yedeği. Panelden kapatılan otonom anında durur.
  const switches = await readSocialSwitches();
  if (!switches.autopublishEnabled) {
    return { skip: true, reason: "engine_disabled" };
  }
  const dailyLimit = socialDailyLimit();
  const publishedToday = await countSocialDailyPublished();
  const remaining = Math.max(0, dailyLimit - publishedToday);
  if (remaining === 0) {
    return { skip: true, reason: "daily_limit_reached" };
  }
  return {
    skip: false,
    dailyLimit,
    remaining,
    platformHourlyLimit: socialPlatformHourlyLimit(),
    // `remaining` kadar aday çekilir; kanal şalteri kapalı satırlar burada elenir.
    enabledChannels: switches.channels,
  };
}

/**
 * Gün içinde yakılmış slot sayısı. Rezervasyon sayacı ile kuyruk sayımının
 * büyüğü alınır: arşiv/silme tavanı geri açamaz.
 */
export async function countSocialDailyPublished(): Promise<number> {
  const [reserved, published] = await Promise.all([
    readSocialDailyReservations(),
    countPublishedToday(),
  ]);
  return Math.max(reserved, published);
}

export async function listDueSocialIdsForAutopublish(limit: number): Promise<string[]> {
  return listDueSocialPublishIds(limit, await readSocialSwitches());
}

/**
 * Zamanlı yayın turundan önce: aktif özel gün + şalter açıksa taslak sağlanır.
 * Mükerrer mühür varsa sessizce çıkar. Actor: ayar satırı kimliği (cron).
 */
export async function ensureSpecialDayDraftsForAutopublish(): Promise<{
  applied: boolean;
  reason: string;
}> {
  const result = await ensureSpecialDayDrafts({ actorUserId: SOCIAL_SETTINGS_ID });
  if (result.status === "created") {
    return { applied: true, reason: result.day.id };
  }
  return { applied: false, reason: result.reason };
}

export async function notifySocialPublishSingle(id: string): Promise<SocialPublishSingleView> {
  return publishDueSocialQueueItem(id, { switches: await readSocialSwitches() });
}
