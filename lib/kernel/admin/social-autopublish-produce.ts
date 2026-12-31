import "server-only";

/**
 * Tam Otonom içerik üretimi.
 *
 * `socialPublishDue` cron'u çağırır: vadesi gelen onaylı gönderi yoksa ve
 * günlük/saatlik tavan dolmadıysa rotasyondaki sıradaki modül için paket üretir.
 *
 * Kapılar (hepsi korunur):
 * - `autopublishEnabled` kapalıysa tek satır yazılmaz.
 * - Rotasyon `SOCIAL_AUTOPUBLISH_MODULES` ile sınırlıdır — Junior hiçbir koşulda
 *   girmez; özel gün taslakları `özel-gün:{id}` mührüyle imleç sayımının dışındadır.
 * - Dört üretim freni (SM-03): açık kanal, Gemini şalteri, bekleyen kuyruk yok,
 *   günlük üretim tavanı. Gemini kapalıyken şablonla otomatik üretim yapılmaz.
 * - İnsan onayı şart (SM-22): üretilen her satır `autoApproved: false` / `DRAFT`
 *   doğar. `OVERCLAIM` + `publishTextIssue` notu `lastError` ile taşınır; yayın
 *   yalnız admin zamanlaması/tek tık onayıyla başlar.
 */

import { getPrisma } from "@/lib/kernel/db";
import { generateSocialPackage } from "@/lib/kernel/admin/social-generate";
import {
  enabledSocialPublishPlatforms,
  isSocialPlatformEnabled,
  readSocialEnvSwitches,
  socialDailyProductionLimit,
  socialPlatformHourlyLimit,
  type SocialSwitches,
} from "@/lib/kernel/admin/social-policy";
import {
  nextSocialAutopublishModule,
  publishTextIssue,
  socialCopyIsHonest,
  SOCIAL_AUTOPUBLISH_MODULES,
  type SocialDraft,
  type SocialModule,
  type SocialPlatform,
} from "@/lib/kernel/admin/social-desk";
import { readSocialSwitches } from "@/lib/kernel/admin/social-settings";
import { SOCIAL_SPECIAL_DAY_SEAL_PREFIX } from "@/lib/kernel/admin/social-special-days";
import {
  countActiveSocialQueueRows,
  countProducedModulePackagesToday,
  countSocialPlatformPublishedSinceHour,
  createAutonomousSocialDrafts,
  type AutonomousDraftEntry,
} from "@/lib/kernel/admin/social-write";
import { logEvent } from "@/lib/kernel/observability/log";

/** Kanal şalterinin kapsadığı yayın platformları (META → IG + FB). */
function enabledPublishPlatforms(switches: SocialSwitches): SocialPlatform[] {
  return enabledSocialPublishPlatforms(switches);
}

/**
 * Son üretilen **modül** satırı (özel gün mühürlüler hariç). Rotasyon imleci
 * kuyruk geçmişinden türetilir — ayrı sayaç tablosu yok, arşiv/silme imleci bozmaz
 * (en son satır her zaman geçmişte kalır).
 */
async function lastAutopublishModule(): Promise<SocialModule | null> {
  const row = await getPrisma().socialPostQueueItem.findFirst({
    where: {
      module: { in: [...SOCIAL_AUTOPUBLISH_MODULES] },
      status: { not: "ARCHIVED" },
      NOT: { imagePrompt: { contains: SOCIAL_SPECIAL_DAY_SEAL_PREFIX } },
    },
    orderBy: { createdAt: "desc" },
    select: { module: true },
  });
  return (row?.module as SocialModule | undefined) ?? null;
}

/**
 * OVERCLAIM + `publishTextIssue` kapısı. `null` = satır otonom onay alabilir.
 * İki doğrulama da `social-desk.ts`'te tek kaynaktan gelir; burada tekrarlanmaz.
 */
export function autonomousDraftIssue(draft: SocialDraft): string | null {
  if (!draft.body.includes(draft.targetUrl)) {
    return "Hedef link gövdede yok.";
  }
  if (!socialCopyIsHonest(`${draft.title}\n${draft.body}`)) {
    return "Metin ölçülmemiş sonuç vaadi taşıyor.";
  }
  return publishTextIssue(draft.platform, draft.body);
}

export type EnsureAutonomousModuleResult = {
  status: "created" | "skipped";
  reason: string;
  module: SocialModule | null;
  created: number;
  autoApproved: number;
  disabled: SocialPlatform[];
  source: "gemini" | "template" | null;
  note: string;
};

const SKIPPED = (
  reason: string,
  extra?: Partial<EnsureAutonomousModuleResult>,
): EnsureAutonomousModuleResult => ({
  status: "skipped",
  reason,
  module: null,
  created: 0,
  autoApproved: 0,
  disabled: [],
  source: null,
  note: "",
  ...extra,
});

/**
 * Vadesi gelen onaylı gönderi yokken rotasyondan tek modül paketi üretir.
 * Üretilen her platform satırı ayrı değerlendirilir: kapıdan geçen
 * `autoApproved`+`scheduledAt=now`, kalanı `DRAFT`+`lastError`.
 */
export async function ensureAutonomousModuleDrafts(input: {
  actorUserId: string;
  switches?: SocialSwitches;
  invoke?: Parameters<typeof generateSocialPackage>[0]["invoke"];
  now?: Date;
}): Promise<EnsureAutonomousModuleResult> {
  const switches = input.switches ?? (await readSwitchesSafe());
  if (!switches.autopublishEnabled) {
    return SKIPPED("engine_disabled");
  }

  // ── Üretim frenleri (SM-03): dördü birlikte sağlanmadan model çağrısı yok ──
  // Fren 1: en az bir yayın kanalı açık olmalı.
  const platforms = enabledPublishPlatforms(switches);
  if (platforms.length === 0) {
    return SKIPPED("no_channels");
  }
  // Fren 2: Gemini şalteri kapalıyken şablonla otomatik üretim **yapılmaz**.
  // Şablon paketler marka sesini sulandırır ve yine insan onayında biter; açık log
  // ile atlanır — israf edilen tek çağrı bile yok.
  if (!switches.channels.GEMINI) {
    logEvent({
      level: "info",
      event: "social.autopublish.produce_skipped",
      reason: "gemini_disabled",
      applied: false,
    });
    return SKIPPED("gemini_disabled");
  }
  // Fren 3: bekleyen/aktif kuyruk satırı (DRAFT, RETRY, zamanlanmış, onaylı,
  // BLOCKED, PARTIAL, deneme hakkı kalmış FAILED) varken yeni üretim yığılmaz —
  // önce insan onayı/temizliği.
  const activeRows = await countActiveSocialQueueRows();
  if (activeRows > 0) {
    logEvent({
      level: "info",
      event: "social.autopublish.produce_skipped",
      reason: "pending_queue",
      applied: false,
    });
    return SKIPPED("pending_queue");
  }
  // Fren 4: günlük **üretim** tavanı (yayın sayısından bağımsız). Bugün üretilen
  // tekil modül paketi sayısı `SOCIAL_DAILY_PRODUCTION_LIMIT` (varsayılan 2)
  // dolunca üretim durur; migration'sız sayım `createdAt` + TRT gün başlangıcı.
  const producedToday = await countProducedModulePackagesToday();
  const productionLimit = socialDailyProductionLimit();
  if (producedToday >= productionLimit) {
    logEvent({
      level: "info",
      event: "social.autopublish.produce_skipped",
      reason: "daily_production_limit_reached",
      applied: false,
    });
    return SKIPPED("daily_production_limit_reached");
  }

  // Saatlik tavan: açık olan **her** platform doluysa üretimin anlamı yok —
  // yazılan satırlar zaten RETRY'a düşerdi. En az bir platformun payı varsa üret.
  const hourlyLimit = socialPlatformHourlyLimit();
  const hourlyCounts = await Promise.all(
    platforms.map((platform) => countSocialPlatformPublishedSinceHour(platform)),
  );
  if (hourlyCounts.every((count) => count >= hourlyLimit)) {
    return SKIPPED("hourly_limit_reached");
  }

  const last = await lastAutopublishModule();
  const moduleId = nextSocialAutopublishModule(last);
  const pack = await generateSocialPackage({
    module: moduleId,
    userId: input.actorUserId,
    invoke: input.invoke,
    geminiEnabled: true,
    // Yalnız açık/istenen platformlar için metin istenir: X kapalıyken X metni
    // üretilmez ve X validasyon hatası açık platformları düşürmez (SM-10).
    platforms,
  });

  const entries: AutonomousDraftEntry[] = [];
  const disabled = new Set<SocialPlatform>();
  for (const draft of pack.drafts) {
    if (!isSocialPlatformEnabled(draft.platform, switches)) {
      disabled.add(draft.platform);
      continue;
    }
    const issue = autonomousDraftIssue(draft);
    entries.push({
      draft,
      autoApprove: issue === null,
      lastError: issue ?? "",
    });
  }
  if (entries.length === 0) {
    return SKIPPED("no_channels", { module: moduleId, disabled: [...disabled] });
  }

  const written = await createAutonomousSocialDrafts(input.actorUserId, entries, {
    switches,
    now: input.now,
  });
  logEvent({
    level: "info",
    event: "social.autopublish.produce",
    reason: moduleId,
    applied: written.created > 0,
    purpose: pack.source,
  });
  return {
    status: "created",
    reason: moduleId,
    module: moduleId,
    created: written.created,
    autoApproved: written.autoApproved,
    disabled: [...new Set([...disabled, ...written.disabled])],
    source: pack.source,
    note: pack.note,
  };
}

async function readSwitchesSafe(): Promise<SocialSwitches> {
  try {
    return await readSocialSwitches();
  } catch {
    // Okuma düşerse fail-closed: şalter bilinmiyorsa üretim yapılmaz.
    const env = readSocialEnvSwitches();
    return { ...env, autopublishEnabled: false };
  }
}
