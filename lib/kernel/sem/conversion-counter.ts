import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { logEvent } from "@/lib/kernel/observability/log";
import {
  normalizeAnonymousConversionPayload,
  type AnonymousConversionEventInput,
  type NormalizedAnonymousConversionEventInput,
} from "@/lib/kernel/sem/conversion-counter-contract";

let counterWarningWritten = false;

function normalized(input: AnonymousConversionEventInput): NormalizedAnonymousConversionEventInput | null {
  const parsed = normalizeAnonymousConversionPayload(input);
  return parsed.ok ? parsed.value : null;
}

/**
 * Günlük UTC anonim dönüşüm sayacı +1.
 *
 * Fail-open: migration henüz canlıda yoksa, DB kapalıysa veya yazım hatası olursa
 * çağıran ürün akışı etkilenmez. IP, User-Agent, kullanıcı kimliği, oturum, çerez,
 * e-posta ve serbest metin yazılmaz. Rate-limit güvenlik kovası ayrıdır ve bu
 * tabloya aktarılmaz.
 */
export async function recordAnonymousConversionEvent(input: AnonymousConversionEventInput): Promise<void> {
  const value = normalized(input);
  if (!value || !process.env.DATABASE_URL?.trim()) {
    return;
  }
  try {
    const prisma = getPrisma();
    await prisma.$executeRaw`
      INSERT INTO conversion_daily_counters (day_utc, event_name, surface, plan_slug, count)
      VALUES ((NOW() AT TIME ZONE 'UTC')::date, ${value.eventName}, ${value.surface}, ${value.planSlug}, 1)
      ON CONFLICT (day_utc, event_name, surface, plan_slug)
      DO UPDATE SET count = conversion_daily_counters.count + 1
    `;
  } catch (error) {
    if (!counterWarningWritten) {
      counterWarningWritten = true;
      logEvent({
        level: "warn",
        event: "sem.conversion_counter.failed",
        reason: "counter_failed",
        errorName: error instanceof Error ? error.name : "unknown",
      });
    }
  }
}
