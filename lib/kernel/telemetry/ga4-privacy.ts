/** URL ve başlıklar ölçüm şemasından gelir; tarayıcıdaki değerler doğrudan gitmez. */
const STATIC_PATHS = new Set([
  "/", "/academy", "/career", "/career/vitrin", "/cuzdan", "/dashboard", "/e-ticaret",
  "/fiyatlandirma", "/hakkimizda", "/hibe", "/ilan", "/iletisim", "/junior",
  "/junior/checkout", "/kasa", "/kasa/donus", "/kurumsal", "/legal", "/login",
  "/magazam/yeni", "/panel/e-ticaret", "/panel/hibe", "/pazaryeri-kar-hesaplama",
  "/register", "/rehber", "/sifremi-unuttum", "/sozluk", "/tetkik", "/tezgah", "/vize",
]);

const ROUTE_TEMPLATES = [
  [/^\/academy\/[^/]+(?:\/oyna)?$/u, "/academy/[slug]"],
  [/^\/ilan\/[^/]+$/u, "/ilan/[slug]"],
  [/^\/junior\/ders\/[^/]+$/u, "/junior/ders/[lessonKey]"],
  [/^\/legal\/[^/]+$/u, "/legal/[slug]"],
  [/^\/magaza\/[^/]+$/u, "/magaza/[slug]"],
  [/^\/magazam\/[^/]+(?:\/.*)?$/u, "/magazam/[storeId]"],
  [/^\/rehber\/[^/]+$/u, "/rehber/[slug]"],
  [/^\/sozluk\/[^/]+$/u, "/sozluk/[terim]"],
  [/^\/(?:p|verify|vize)\/[^/]+$/u, "/vize/[id]"],
] as const;

const CAMPAIGN_KEYS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_id", "utm_content", "utm_term",
]);

function normalizedGaPath(pathname: string): string | null {
  if (!pathname.startsWith("/")) return null;
  try {
    const path = decodeURIComponent(pathname).replace(/\\/gu, "/").replace(/\/+/gu, "/");
    return path.replace(/\/$/u, "").toLowerCase() || "/";
  } catch {
    return null;
  }
}

export function isGa4PrivatePath(pathname: string): boolean {
  const path = normalizedGaPath(pathname);
  return path == null ||
    /^\/(?:claim|sifre-yenile|auth)(?:\/|$)/u.test(path) ||
    /^\/ilan\/[^/]+\/aday(?:\/|$)/u.test(path) ||
    /^\/tetkik\//u.test(path);
}

export function ga4RoutePath(pathname: string): string | null {
  if (isGa4PrivatePath(pathname)) return null;
  const path = normalizedGaPath(pathname);
  if (path == null) return null;
  if (STATIC_PATHS.has(path)) return path;
  return ROUTE_TEMPLATES.find(([pattern]) => pattern.test(path))?.[1] ?? "/[other]";
}

export function ga4CampaignQuery(search: string): string {
  const query = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(search)) {
    // Kampanya kimlikleri URL güvenli kısa etiketlerdir; e-posta/URL/serbest metin değil.
    if (CAMPAIGN_KEYS.has(key) && /^[a-z0-9][a-z0-9_.-]{0,79}$/iu.test(value) && !query.has(key)) {
      query.set(key, value);
    }
  }
  return query.size ? `?${query}` : "";
}

export function ga4SafeReferrer(raw: string, origin: string): string {
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (url.origin !== origin) return url.origin;
    const path = ga4RoutePath(url.pathname);
    return path ? `${origin}${path}` : "";
  } catch {
    return "";
  }
}
