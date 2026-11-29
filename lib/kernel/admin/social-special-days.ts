/**
 * Türkiye özel gün ve haftalar takvimi — saf kurallar.
 *
 * Sabit tarihli ulusal/toplumsal günler, dinamik Pazar hesapları (Anneler/Babalar)
 * ve 2026–2030 Ramazan/Kurban eşlemesi. Marka prompt yönergesi siyasi tartışmadan
 * uzak, birleştirici ve saygılı üslup ister. DB ve LLM çağrısı burada yoktur.
 */

import { SOCIAL_TRT_OFFSET_MS } from "@/lib/kernel/admin/social-policy";

export const SOCIAL_SPECIAL_DAY_TONES = ["celebration", "commemoration", "awareness"] as const;

export type SocialSpecialDayTone = (typeof SOCIAL_SPECIAL_DAY_TONES)[number];

export type SocialSpecialDayKind = "fixed" | "nth-weekday" | "mapped";

/** Takvim kaydı. `id` mükerrer kutlama mührüdür (`özel-gün:{id}`). */
export type SocialSpecialDayDefinition = {
  id: string;
  name: string;
  tone: SocialSpecialDayTone;
  kind: SocialSpecialDayKind;
  /** Marka prompt yönergesi — siyasi tartışma yok, birleştirici ve saygılı. */
  promptGuide: string;
  /** Sabit ay/gün (1-indexed). */
  month?: number;
  day?: number;
  /** Hafta aralığı bitişi (dahil); yalnız `fixed` haftalarda. */
  endDay?: number;
  /** `nth-weekday`: ayın kaçıncı haftası (1–5). */
  nth?: number;
  /** 0 = Pazar … 6 = Cumartesi. */
  weekday?: number;
};

/** Panel ve board’da gösterilen çözülmüş gün. */
export type SocialSpecialDayOccurrence = {
  id: string;
  name: string;
  tone: SocialSpecialDayTone;
  promptGuide: string;
  /** TRT günü `YYYY-MM-DD`. */
  date: string;
  /** Hafta ise bitiş günü; tek günlerde `date` ile aynı. */
  endDate: string;
  /** Bugün bu aralıkta mı? */
  active: boolean;
};

/** imagePrompt / gövde mührü — aynı gün ikinci kutlama yazılmaz. */
export const SOCIAL_SPECIAL_DAY_SEAL_PREFIX = "özel-gün:" as const;

export function specialDaySeal(id: string): string {
  return `${SOCIAL_SPECIAL_DAY_SEAL_PREFIX}${id}`;
}

export function parseSpecialDaySeal(text: string): string | null {
  const match = text.match(/(?:^|\s)özel-gün:([a-z0-9-]+)(?:\s|$)/u);
  return match?.[1] ?? null;
}

/**
 * Sabit ve dinamik tanım kataloğu.
 * Ramazan/Kurban 2026–2030 Diyanet takvim eşlemesiyle `RELIGIOUS_DAY_MAP` içindedir.
 */
export const SOCIAL_SPECIAL_DAY_DEFINITIONS: readonly SocialSpecialDayDefinition[] = [
  {
    id: "new-year",
    name: "Yılbaşı",
    tone: "celebration",
    kind: "fixed",
    month: 1,
    day: 1,
    promptGuide:
      "Yeni yıl dileği. Umut, sağlık ve birlikte çalışma. Siyaset, kutuplaşma ve vaat yok. Kısa, sıcak, marka sakin.",
  },
  {
    id: "valentines-day",
    name: "Sevgililer Günü",
    tone: "celebration",
    kind: "fixed",
    month: 2,
    day: 14,
    promptGuide:
      "Sevgi ve yakınlık günü. Saygılı, abartısız, ticari baskı yok. Siyaset ve ayrımcı dil yok.",
  },
  {
    id: "forest-week",
    name: "Orman Haftası",
    tone: "awareness",
    kind: "fixed",
    month: 3,
    day: 21,
    endDay: 26,
    promptGuide:
      "Orman ve doğa bilinci. Koruma, nefes, ortak sorumluluk. Suçlama ve siyasi tartışma yok.",
  },
  {
    id: "police-week",
    name: "Polis Haftası",
    tone: "commemoration",
    kind: "fixed",
    month: 4,
    day: 10,
    endDay: 16,
    promptGuide:
      "Emniyet mensuplarına saygı ve teşekkür. Güvenlik ve kamu düzeni. Siyasi tartışma ve taraf dili yok.",
  },
  {
    id: "national-sovereignty-children",
    name: "23 Nisan Ulusal Egemenlik ve Çocuk Bayramı",
    tone: "celebration",
    kind: "fixed",
    month: 4,
    day: 23,
    promptGuide:
      "Çocuklar ve ulusal egemenlik bayramı. Neşe, umut, birlik. Siyasi polemik ve vaat yok.",
  },
  {
    id: "labour-day",
    name: "1 Mayıs Emek ve Dayanışma Günü",
    tone: "commemoration",
    kind: "fixed",
    month: 5,
    day: 1,
    promptGuide:
      "Emek ve dayanışma. Çalışanlara saygı, birleştirici dil. Parti/siyaset ve çatışma yok.",
  },
  {
    id: "mothers-day",
    name: "Anneler Günü",
    tone: "celebration",
    kind: "nth-weekday",
    month: 5,
    nth: 2,
    weekday: 0,
    promptGuide:
      "Anneler Günü. Şükran, sevgi, saygı. Ticari abartı ve siyasi dil yok.",
  },
  {
    id: "ataturk-youth-sports",
    name: "19 Mayıs Atatürk'ü Anma, Gençlik ve Spor Bayramı",
    tone: "celebration",
    kind: "fixed",
    month: 5,
    day: 19,
    promptGuide:
      "Gençlik, spor ve Atatürk anması. Enerji, birlik, umut. Siyasi tartışma yok; saygılı kutlama.",
  },
  {
    id: "fathers-day",
    name: "Babalar Günü",
    tone: "celebration",
    kind: "nth-weekday",
    month: 6,
    nth: 3,
    weekday: 0,
    promptGuide:
      "Babalar Günü. Şükran ve saygı. Abartılı vaat ve siyasi dil yok.",
  },
  {
    id: "victory-day",
    name: "30 Ağustos Zafer Bayramı",
    tone: "commemoration",
    kind: "fixed",
    month: 8,
    day: 30,
    promptGuide:
      "Zafer Bayramı. Milli birlik, saygı ve anma. Siyasi polemik ve güncel tartışma yok.",
  },
  {
    id: "republic-day",
    name: "29 Ekim Cumhuriyet Bayramı",
    tone: "celebration",
    kind: "fixed",
    month: 10,
    day: 29,
    promptGuide:
      "Cumhuriyet Bayramı. Birlik, gurur, saygı. Siyasi tartışma ve taraf dili yok.",
  },
  {
    id: "ataturk-memorial",
    name: "10 Kasım Atatürk'ü Anma Günü",
    tone: "commemoration",
    kind: "fixed",
    month: 11,
    day: 10,
    promptGuide:
      "Atatürk'ü anma. Sessiz, saygılı, birleştirici üslup. Kutlama neşesi değil; anma. Siyaset yok.",
  },
  {
    id: "teachers-day",
    name: "24 Kasım Öğretmenler Günü",
    tone: "celebration",
    kind: "fixed",
    month: 11,
    day: 24,
    promptGuide:
      "Öğretmenlere şükran. Eğitim ve rehberlik. Ticari baskı ve siyasi dil yok.",
  },
  {
    id: "ramadan-bayram",
    name: "Ramazan Bayramı",
    tone: "celebration",
    kind: "mapped",
    promptGuide:
      "Ramazan Bayramı. Hayırlı bayramlar, birlik, paylaşım. Mezhep/siyaset yok; saygılı kutlama.",
  },
  {
    id: "kurban-bayram",
    name: "Kurban Bayramı",
    tone: "celebration",
    kind: "mapped",
    promptGuide:
      "Kurban Bayramı. Hayırlı bayramlar, paylaşım, birlik. Siyasi tartışma yok; saygılı kutlama.",
  },
] as const;

/**
 * Diyanet takvim eşlemesi (2026–2030).
 * Değer: TRT `YYYY-MM-DD` başlangıç + kaç gün (dahil aralık).
 */
const RELIGIOUS_DAY_MAP: Record<
  "ramadan-bayram" | "kurban-bayram",
  ReadonlyArray<{ start: string; days: number }>
> = {
  "ramadan-bayram": [
    { start: "2026-03-20", days: 3 },
    { start: "2027-03-10", days: 3 },
    { start: "2028-02-27", days: 3 },
    { start: "2029-02-15", days: 3 },
    { start: "2030-02-05", days: 3 },
  ],
  "kurban-bayram": [
    { start: "2026-05-27", days: 4 },
    { start: "2027-05-17", days: 4 },
    { start: "2028-05-05", days: 4 },
    { start: "2029-04-24", days: 4 },
    { start: "2030-04-14", days: 4 },
  ],
};

/** TRT takvim günü (`YYYY-MM-DD`). */
export function socialTrtDateKey(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + SOCIAL_TRT_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function socialTrtYear(now: Date = new Date()): number {
  return Number(socialTrtDateKey(now).slice(0, 4));
}

/** Ayın n. hafta günü (1-indexed ay). Örn. Mayıs 2. Pazar. */
export function nthWeekdayOfMonth(
  year: number,
  month: number,
  nth: number,
  weekday: number,
): string {
  if (nth < 1 || nth > 5 || weekday < 0 || weekday > 6 || month < 1 || month > 12) {
    throw new Error("nthWeekdayOfMonth aralık dışı.");
  }
  // Ayın 1'inin hafta günü (UTC takvim günü olarak).
  const first = new Date(Date.UTC(year, month - 1, 1));
  const firstWeekday = first.getUTCDay();
  let day = 1 + ((weekday - firstWeekday + 7) % 7) + (nth - 1) * 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) {
    // 5. hafta yoksa 4. haftaya düş (nadir); Anneler/Babalar için 2/3 güvenli.
    day -= 7;
  }
  return formatYmd(year, month, day);
}

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const parts = ymd.split("-").map(Number);
  const y = parts[0] ?? 0;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return formatYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function compareYmd(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function inInclusiveRange(date: string, start: string, end: string): boolean {
  return compareYmd(date, start) >= 0 && compareYmd(date, end) <= 0;
}

function resolveOccurrence(
  def: SocialSpecialDayDefinition,
  year: number,
  today: string,
): SocialSpecialDayOccurrence | null {
  if (def.kind === "fixed" && def.month != null && def.day != null) {
    const start = formatYmd(year, def.month, def.day);
    const end =
      def.endDay != null ? formatYmd(year, def.month, def.endDay) : start;
    return {
      id: def.id,
      name: def.name,
      tone: def.tone,
      promptGuide: def.promptGuide,
      date: start,
      endDate: end,
      active: inInclusiveRange(today, start, end),
    };
  }
  if (
    def.kind === "nth-weekday" &&
    def.month != null &&
    def.nth != null &&
    def.weekday != null
  ) {
    const start = nthWeekdayOfMonth(year, def.month, def.nth, def.weekday);
    return {
      id: def.id,
      name: def.name,
      tone: def.tone,
      promptGuide: def.promptGuide,
      date: start,
      endDate: start,
      active: today === start,
    };
  }
  if (def.kind === "mapped" && (def.id === "ramadan-bayram" || def.id === "kurban-bayram")) {
    const entries = RELIGIOUS_DAY_MAP[def.id];
    const hit = entries.find((entry) => entry.start.startsWith(`${year}-`));
    if (!hit) {
      return null;
    }
    const end = addDaysYmd(hit.start, hit.days - 1);
    return {
      id: def.id,
      name: def.name,
      tone: def.tone,
      promptGuide: def.promptGuide,
      date: hit.start,
      endDate: end,
      active: inInclusiveRange(today, hit.start, end),
    };
  }
  return null;
}

/** Bugün (veya verilen an) aktif olan özel gün/haftalar. */
export function listActiveSpecialDays(now: Date = new Date()): SocialSpecialDayOccurrence[] {
  const today = socialTrtDateKey(now);
  const year = Number(today.slice(0, 4));
  const out: SocialSpecialDayOccurrence[] = [];
  for (const def of SOCIAL_SPECIAL_DAY_DEFINITIONS) {
    const occ = resolveOccurrence(def, year, today);
    if (occ?.active) {
      out.push(occ);
    }
  }
  return out;
}

/** Yaklaşan günler (bugün dahil). `withinDays` TRT gün penceresi. */
export function listUpcomingSpecialDays(
  now: Date = new Date(),
  withinDays = 30,
): SocialSpecialDayOccurrence[] {
  const today = socialTrtDateKey(now);
  const year = Number(today.slice(0, 4));
  const horizon = addDaysYmd(today, Math.max(0, withinDays));
  const out: SocialSpecialDayOccurrence[] = [];
  for (const y of [year, year + 1]) {
    for (const def of SOCIAL_SPECIAL_DAY_DEFINITIONS) {
      const occ = resolveOccurrence(def, y, today);
      if (!occ) {
        continue;
      }
      // Pencere: başlangıç horizon içinde veya aralık bugünü kapsıyor.
      if (
        inInclusiveRange(occ.date, today, horizon) ||
        inInclusiveRange(today, occ.date, occ.endDate)
      ) {
        out.push(occ);
      }
    }
  }
  out.sort((a, b) => compareYmd(a.date, b.date) || a.id.localeCompare(b.id));
  // Aynı id yıl kaymasıyla iki kez düşmesin.
  const seen = new Set<string>();
  return out.filter((row) => {
    const key = `${row.id}:${row.date}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

/** Üretim için tek aktif gün seçimi (öncelik: anma > kutlama > farkındalık, sonra id). */
export function pickPrimarySpecialDay(
  now: Date = new Date(),
): SocialSpecialDayOccurrence | null {
  const active = listActiveSpecialDays(now);
  if (active.length === 0) {
    return null;
  }
  const rank: Record<SocialSpecialDayTone, number> = {
    commemoration: 0,
    celebration: 1,
    awareness: 2,
  };
  return [...active].sort(
    (a, b) => rank[a.tone] - rank[b.tone] || a.id.localeCompare(b.id),
  )[0]!;
}

/** LLM / şablon için güvenli sistem yönergesi. */
export function buildSpecialDayPromptBlock(day: SocialSpecialDayOccurrence): string {
  const toneLabel =
    day.tone === "commemoration"
      ? "anma"
      : day.tone === "awareness"
        ? "farkındalık"
        : "kutlama";
  return [
    `Özel gün: ${day.name} (${day.date}${day.endDate !== day.date ? `–${day.endDate}` : ""}).`,
    `Üslup: ${toneLabel}.`,
    day.promptGuide,
    "Siyasi tartışma, parti, kutuplaşma, dinî/mezhepsel ayrıştırma ve abartılı ticari vaat yok.",
    "yetkin.ai markası sakin, birleştirici ve saygılı kalsın.",
    `Görsel açıklamasının sonuna şu mührü ekle: ${specialDaySeal(day.id)}`,
  ].join(" ");
}
