/**
 * Sosyal otonom yayın kancası.
 *
 * Inngest cron yalnız bu kancayı çağırır. Şalter kapalıyken platform çağrısı
 * yapılmaz; tavan dolunca `daily_limit_reached` ile temiz çıkar.
 */

import {
  isSocialAutopublishEnabled,
  socialDailyLimit,
  socialPlatformHourlyLimit,
  type SocialAutopublishGate,
} from "@/lib/kernel/admin/social-policy";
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
  if (!isSocialAutopublishEnabled()) {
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
  return listDueSocialPublishIds(limit);
}

export async function notifySocialPublishSingle(id: string): Promise<SocialPublishSingleView> {
  return publishDueSocialQueueItem(id);
}
