/**
 * Rızadan bağımsız anonim dönüşüm sayacının tel sözleşmesi.
 * Bu modül istemci ve sunucuda paylaşılır; sunucu yazımı `conversion-counter.ts`'dedir.
 * Yalnız sabit enum değerler kabul edilir. Kullanıcı, oturum, çerez, IP, e-posta veya
 * serbest metin alanı bu sözleşmede yoktur.
 */

export const ANONYMOUS_CONVERSION_EVENT_NAMES = [
  "pricing_view",
  "pricing_cta_click",
  "sign_up",
  "tezgah_first_output",
  "free_tool_result",
  "purchase",
  "generate_lead",
] as const;

export type AnonymousConversionEventName = (typeof ANONYMOUS_CONVERSION_EVENT_NAMES)[number];

/** Kamu POST ucunun kabul ettiği düşük-riskli istemci olayları. Kritik ticari/aktivasyon olayları sunucuda yazılır. */
export const CLIENT_ANONYMOUS_CONVERSION_EVENT_NAMES = [
  "pricing_view",
  "pricing_cta_click",
  "free_tool_result",
  "generate_lead",
] as const satisfies readonly AnonymousConversionEventName[];

export const ANONYMOUS_CONVERSION_SURFACES = [
  "pricing",
  "tezgah",
  "tetkik",
  "hibe",
  "profit-audit",
  "pos-audit",
  "desi-audit",
  "support",
  "kurumsal",
  "auth",
  "checkout",
] as const;

export type AnonymousConversionSurface = (typeof ANONYMOUS_CONVERSION_SURFACES)[number];

export const ANONYMOUS_CONVERSION_PLAN_SLUGS = [
  "free-start",
  "tezgah-pro",
  "tezgah-credit-pack",
  "tezgah-hosted-basit",
  "tezgah-hosted-standart",
  "tezgah-hosted-kurumsal",
  "commerce-starter",
  "commerce-growth",
  "commerce-scale",
  "hibe-grant-dossier",
  "hibe-agency",
  "career-yetkincv-exam",
  "kurumsal-screening",
] as const;

export type AnonymousConversionPlanSlug = (typeof ANONYMOUS_CONVERSION_PLAN_SLUGS)[number];

export type AnonymousConversionEventInput = {
  eventName: AnonymousConversionEventName;
  surface?: AnonymousConversionSurface;
  planSlug?: AnonymousConversionPlanSlug;
};

export type NormalizedAnonymousConversionEventInput = {
  eventName: AnonymousConversionEventName;
  surface: AnonymousConversionSurface | "";
  planSlug: AnonymousConversionPlanSlug | "";
};

export type AnonymousConversionParseResult =
  | { ok: true; value: NormalizedAnonymousConversionEventInput }
  | { ok: false; reason: "shape" | "unexpected_field" | "event_name" | "surface" | "plan_slug" };

const EVENTS = new Set<string>(ANONYMOUS_CONVERSION_EVENT_NAMES);
const SURFACES = new Set<string>(ANONYMOUS_CONVERSION_SURFACES);
const PLAN_SLUGS = new Set<string>(ANONYMOUS_CONVERSION_PLAN_SLUGS);
const PAYLOAD_KEYS = new Set(["eventName", "surface", "planSlug"]);

export function isAnonymousConversionEventName(value: string): value is AnonymousConversionEventName {
  return EVENTS.has(value);
}

export function isClientAnonymousConversionEventName(
  value: AnonymousConversionEventName,
): boolean {
  return (CLIENT_ANONYMOUS_CONVERSION_EVENT_NAMES as readonly string[]).includes(value);
}

export function isAnonymousConversionSurface(value: string): value is AnonymousConversionSurface {
  return SURFACES.has(value);
}

export function isAnonymousConversionPlanSlug(value: string): value is AnonymousConversionPlanSlug {
  return PLAN_SLUGS.has(value);
}

/**
 * API gövdesini daraltır. Bilinmeyen alan reddedilir; böylece gelecekteki bir istemci
 * yanlışlıkla kimlik/e-posta/serbest metin eklediğinde sayaç sessizce kirlenmez.
 */
export function normalizeAnonymousConversionPayload(input: unknown): AnonymousConversionParseResult {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, reason: "shape" };
  }
  const row = input as Record<string, unknown>;
  if (Object.keys(row).some((key) => !PAYLOAD_KEYS.has(key))) {
    return { ok: false, reason: "unexpected_field" };
  }
  if (typeof row.eventName !== "string" || !isAnonymousConversionEventName(row.eventName)) {
    return { ok: false, reason: "event_name" };
  }
  let surface: AnonymousConversionSurface | "" = "";
  if (row.surface !== undefined && row.surface !== null && row.surface !== "") {
    if (typeof row.surface !== "string" || !isAnonymousConversionSurface(row.surface)) {
      return { ok: false, reason: "surface" };
    }
    surface = row.surface;
  }
  let planSlug: AnonymousConversionPlanSlug | "" = "";
  if (row.planSlug !== undefined && row.planSlug !== null && row.planSlug !== "") {
    if (typeof row.planSlug !== "string" || !isAnonymousConversionPlanSlug(row.planSlug)) {
      return { ok: false, reason: "plan_slug" };
    }
    planSlug = row.planSlug;
  }
  return { ok: true, value: { eventName: row.eventName, surface, planSlug } };
}
