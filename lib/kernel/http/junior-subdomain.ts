/**
 * V2 Halka 6 Paket B — `junior.yetkin.ai` alt alan yönlendirmesi.
 *
 * Yalnız üretim host'larında çalışır: `yetkin.ai` (ve `www.yetkin.ai`) kök
 * vitrin, `junior.yetkin.ai` Junior odası. `localhost` ve diğer host'lar bu
 * dala girmez; yerel geliştirme tek host'ta kalır.
 *
 * - `junior.yetkin.ai` kökü `/junior` vitrinine 308 iner.
 * - Junior kapsamı dışındaki yollar `https://yetkin.ai`'ye 301 döner
 *   (panel, vitrin, kasa, API'ler — hepsi ana domainde yaşar).
 * - `yetkin.ai/junior*` sayfa yolları `junior.yetkin.ai`'ye 308 taşınır;
 *   `/api/junior*` API'leri ana domainde kalır (native istemci orayı kullanır).
 *
 * Saf yol/host çözümlemedir; DB, ağ ve istek nesnesi okumaz.
 */

export const JUNIOR_SUBDOMAIN_HOST = "junior.yetkin.ai" as const;
export const JUNIOR_SUBDOMAIN_ORIGIN = `https://${JUNIOR_SUBDOMAIN_HOST}` as const;
export const MAIN_SITE_HTTPS_ORIGIN = "https://yetkin.ai" as const;

const MAIN_SITE_HOSTS: ReadonlySet<string> = new Set(["yetkin.ai", "www.yetkin.ai"]);

export function normalizeEdgeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.+$/u, "");
}

export function isJuniorSubdomainHost(hostname: string): boolean {
  return normalizeEdgeHostname(hostname) === JUNIOR_SUBDOMAIN_HOST;
}

export function isMainSiteHost(hostname: string): boolean {
  return MAIN_SITE_HOSTS.has(normalizeEdgeHostname(hostname));
}

function normalizeEdgePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname === "" ? "/" : pathname;
}

/** Önek sınırı: `/junior` `/junior/...` tutar; `/juniorism` tutmaz. */
function pathWithin(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * `junior.yetkin.ai` üzerinde aynen hizmet veren yollar.
 *
 * Sayfa: `/junior` vitrin/ders/kasa, kimlik (`/login`, `/register`, `/kayit`,
 * şifre sıfırlama) ve `/auth/*` callback. Yasal yüzey `/legal/*` tümden
 * açıktır: checkout onay bağlantıları (`/legal/mesafeli-satis`) ve veli
 * aydınlatması (`/legal/junior-veli`) alt alanda kesintisiz kalmalı; kanonik
 * etiketler `yetkin.ai`'yi göstermeye devam eder.
 *
 * API: `/api/junior*`, `/api/junior-pilot*`, `/api/v1/junior*` (native hop
 * sözleşmesi), `/api/auth/*` (oturum/kimlik), sağlık ve PayTR bildirim
 * ağızları (host'tan bağımsız HMAC kapısı).
 */
const JUNIOR_HOST_EXACT_PATHS: ReadonlySet<string> = new Set([
  "/login",
  "/register",
  "/kayit",
  "/sifremi-unuttum",
  "/sifre-yenile",
  "/manifest.webmanifest",
  "/api/health",
  "/api/health/live",
  "/api/paytr/callback",
  "/api/payments/webhooks/paytr",
]);

const JUNIOR_HOST_PREFIXES: readonly string[] = [
  "/junior",
  "/api/junior",
  "/api/junior-pilot",
  "/api/v1/junior",
  "/api/v1/junior-pilot",
  "/api/auth",
  "/auth",
  "/legal",
];

export function isJuniorSubdomainAllowedPath(pathname: string): boolean {
  const path = normalizeEdgePath(pathname);
  if (JUNIOR_HOST_EXACT_PATHS.has(path)) {
    return true;
  }
  return JUNIOR_HOST_PREFIXES.some((prefix) => pathWithin(path, prefix));
}

/** `yetkin.ai/junior*` sayfa yolu mu? `/api/junior*` ve `/juniorism` hariç. */
export function isJuniorVitrinePath(pathname: string): boolean {
  const path = normalizeEdgePath(pathname);
  return pathWithin(path, "/junior");
}
