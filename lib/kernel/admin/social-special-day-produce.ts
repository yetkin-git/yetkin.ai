import "server-only";

/**
 * Özel gün üretim kapısı.
 *
 * Zamanlı yayın cron'u ve paket üretimi bu kapıyı çağırır. Şalter kapalıysa,
 * bugün özel gün yoksa veya mühür zaten varsa sessizce çıkar.
 */

import { isSocialGeminiEnabled } from "@/lib/kernel/admin/social-policy";
import { generateSocialSpecialDayPackage } from "@/lib/kernel/admin/social-generate";
import { pickPrimarySpecialDay } from "@/lib/kernel/admin/social-special-days";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import {
  createSpecialDayDrafts,
  type SpecialDayDraftCreateResult,
} from "@/lib/kernel/admin/social-write";
import { logEvent } from "@/lib/kernel/observability/log";

export type EnsureSpecialDayResult =
  | SpecialDayDraftCreateResult
  | { status: "skipped"; reason: "no_active_day"; day: null; created: number; disabled: [] };

/**
 * Aktif özel gün varsa ve şalter açıksa taslak üretir.
 * `force` true iken (panel tek tık) şalter yine de okunur; kapalıysa skipped.
 */
export async function ensureSpecialDayDrafts(input: {
  actorUserId: string;
  /** true: panel "Özel Gün Taslağı Üret" — gün yoksa da net sonuç. */
  force?: boolean;
  /**
   * true: cron/Tam Otonom çağrısı — `autopublishEnabled` açıkken satırlar
   * onaylı + zamanı gelmiş yazılır. Panel çağrısı vermez; taslak insan onayında kalır.
   */
  autopilot?: boolean;
}): Promise<EnsureSpecialDayResult> {
  const switches = await readSocialSwitches();
  if (!switches.specialDaysEnabled) {
    return { status: "skipped", reason: "disabled", day: null, created: 0, disabled: [] };
  }
  const day = pickPrimarySpecialDay();
  if (!day) {
    return { status: "skipped", reason: "no_active_day", day: null, created: 0, disabled: [] };
  }
  const pack = await generateSocialSpecialDayPackage({
    userId: input.actorUserId,
    day,
    geminiEnabled: isSocialGeminiEnabled(switches),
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
