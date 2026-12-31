import "server-only";

/**
 * Özel gün üretim kapısı.
 *
 * Zamanlı yayın cron'u ve paket üretimi bu kapıyı çağırır. Şalter kapalıysa,
 * bugün özel gün yoksa veya mühür zaten varsa sessizce çıkar.
 */

import {
  enabledSocialPublishPlatforms,
  isSocialGeminiEnabled,
  type SocialSwitches,
} from "@/lib/kernel/admin/social-policy";
import { generateSocialSpecialDayPackage } from "@/lib/kernel/admin/social-generate";
import { pickPrimarySpecialDay } from "@/lib/kernel/admin/social-special-days";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import {
  createSpecialDayDrafts,
  hasSpecialDayDraftToday,
  type SpecialDayDraftCreateResult,
} from "@/lib/kernel/admin/social-write";
import { logEvent } from "@/lib/kernel/observability/log";

export type EnsureSpecialDayResult =
  | SpecialDayDraftCreateResult
  | { status: "skipped"; reason: "no_active_day"; day: null; created: number; disabled: [] };

/**
 * Aktif özel gün varsa ve şalter açıksa taslak üretir.
 * `force` true iken (panel tek tık) şalter yine de okunur; kapalıysa skipped.
 *
 * Sıra bağlayıcıdır (SM-07): mükerrer mühür kontrolü model çağrısından **önce**
 * yapılır — mühür varsa Gemini hiç çağrılmaz.
 */
export async function ensureSpecialDayDrafts(input: {
  actorUserId: string;
  /** true: panel "Özel Gün Taslağı Üret" — gün yoksa da net sonuç. */
  force?: boolean;
  /**
   * Geriye uyum için kabul edilir ancak yayın davranışını değiştirmez: özel gün
   * satırları da insan onayı için `DRAFT` doğar (SM-22).
   */
  autopilot?: boolean;
  /** Cron turu snapshot'ı; verilmezse okunur. */
  switches?: SocialSwitches;
}): Promise<EnsureSpecialDayResult> {
  const switches = input.switches ?? (await readSocialSwitches());
  if (!switches.specialDaysEnabled) {
    return { status: "skipped", reason: "disabled", day: null, created: 0, disabled: [] };
  }
  const day = pickPrimarySpecialDay();
  if (!day) {
    return { status: "skipped", reason: "no_active_day", day: null, created: 0, disabled: [] };
  }
  // Mühür önce: bugün bu gün için satır açılmışsa model hiç çağrılmaz.
  if (!input.force && (await hasSpecialDayDraftToday(day.id))) {
    logEvent({
      level: "info",
      event: "social.special_day.ensure",
      reason: "seal_exists",
      applied: false,
      purpose: input.force ? "panel" : "autonomy",
    });
    return { status: "skipped", reason: "already_exists", day, created: 0, disabled: [] };
  }
  // Yalnız açık kanallar istenir (SM-10): kapalı platform için metin üretmek
  // hem token israfı hem de gereksiz validasyon düşüşü riskidir. Hiç kanal
  // açık değilse üretim çağrısı da yazılmaz.
  const platforms = enabledSocialPublishPlatforms(switches);
  if (platforms.length === 0) {
    return { status: "skipped", reason: "no_channels", day, created: 0, disabled: [] };
  }
  const pack = await generateSocialSpecialDayPackage({
    userId: input.actorUserId,
    day,
    geminiEnabled: isSocialGeminiEnabled(switches),
    platforms,
  });
  if (!pack) {
    return { status: "skipped", reason: "no_active_day", day: null, created: 0, disabled: [] };
  }
  const result = await createSpecialDayDrafts(input.actorUserId, pack.day, pack.drafts, {
    switches,
    autopilot: input.autopilot === true,
  });
  logEvent({
    level: "info",
    event: "social.special_day.ensure",
    reason: result.status === "created" ? pack.day.id : result.reason,
    applied: result.status === "created",
    purpose: input.force ? "panel" : "autonomy",
  });
  return result;
}
