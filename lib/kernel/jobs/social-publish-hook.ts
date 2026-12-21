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
import { isSupabaseUserId } from "@/lib/kernel/auth/ids";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import { ensureSpecialDayDrafts } from "@/lib/kernel/admin/social-special-day-produce";
import { ensureAutonomousModuleDrafts } from "@/lib/kernel/admin/social-autopublish-produce";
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
 * Kuyruk `actor_user_id` CHECK'i yalnız süper yönetici UUID'si kabul eder
 * (`social-engine` gibi etiketler Postgres 23514 → P2039 ile reddedilir).
 * Cron aktörü `SUPER_ADMIN_USER_ID`'den gelir; tanımsız/geçersizse üretim
 * fail-closed durur — sahte aktörle satır yazılmaz.
 */
function cronActorUserId(): string | null {
  const id = process.env.SUPER_ADMIN_USER_ID?.trim() ?? "";
  return isSupabaseUserId(id) ? id : null;
}

/**
 * Zamanlı yayın turundan önce: aktif özel gün + şalter açıksa taslak sağlanır.
 * `autopilot` açıkken (cron) satırlar onaylı + zamanı gelmiş yazılır — aynı turda
 * yayınlanır; panel tek tık çağrısı `autopilot` vermez, taslak insan onayında kalır.
 * Mükerrer mühür varsa sessizce çıkar. Actor: `SUPER_ADMIN_USER_ID` (cron).
 */
export async function ensureSpecialDayDraftsForAutopublish(): Promise<{
  applied: boolean;
  reason: string;
}> {
  const actorUserId = cronActorUserId();
  if (!actorUserId) {
    return { applied: false, reason: "actor_unconfigured" };
  }
  const result = await ensureSpecialDayDrafts({
    actorUserId,
    autopilot: true,
  });
  if (result.status === "created") {
    return { applied: true, reason: result.day.id };
  }
  return { applied: false, reason: result.reason };
}

/**
 * Tam Otonom üretim adımı: vadesi gelen onaylı gönderi yokken rotasyondan
 * sıradaki modül için paket üretir. Doğrulamayı geçen satırlar `autoApproved` +
 * `scheduledAt=now` yazılır; aynı turun liste adımı onları yakalayıp yayınlar.
 * Şalter kapalıysa / tavan doluysa / kanal yoksa sessizce çıkar.
 */
export async function ensureAutonomousModuleDraftsForAutopublish(): Promise<{
  applied: boolean;
  reason: string;
  module: string | null;
  created: number;
  autoApproved: number;
}> {
  const actorUserId = cronActorUserId();
  if (!actorUserId) {
    return { applied: false, reason: "actor_unconfigured", module: null, created: 0, autoApproved: 0 };
  }
  const switches = await readSocialSwitches();
  const result = await ensureAutonomousModuleDrafts({
    actorUserId,
    switches,
  });
  return {
    applied: result.status === "created" && result.autoApproved > 0,
    reason: result.reason,
    module: result.module,
    created: result.created,
    autoApproved: result.autoApproved,
  };
}

export async function notifySocialPublishSingle(id: string): Promise<SocialPublishSingleView> {
  return publishDueSocialQueueItem(id, { switches: await readSocialSwitches() });
}
