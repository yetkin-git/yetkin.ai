/**
 * İnce kenar mühürleri (K3). Müze 400 satır kopyalanmaz.
 * Korumalı sayfa ve session API: JWT imzası kenarda fail-closed doğrulanır (`edge-jwt.ts`).
 * K6 kind okuma: `edge-api-auth.ts` (`export const auth` = session | admin | public | webhook | cron).
 * CSP: istek başına *script* nonce; üretimde script `unsafe-eval` yok.
 * `style-src` nonce taşımaz — CSP2+ nonce varken `'unsafe-inline'` yok sayılır
 * ve React/Next `styleTagTransform` / font-styles / react-dom CSSOM enjeksiyonu
 * giriş formunu kilitler. XSS kilidi `script-src` nonce + `strict-dynamic`'tedir.
 */

import { academyCourseOffersFreePreview } from "@/lib/kernel/catalog-ids/free-preview";
import { canEnterJunior } from "@/lib/kernel/security/junior-gate";
import {
  ga4ConnectSrcExtra,
  ga4ImgSrcExtra,
  ga4ScriptSrcExtra,
  storefrontPixelConnectSrcExtra,
  storefrontPixelImgSrcExtra,
  storefrontPixelScriptSrcExtra,
} from "@/lib/kernel/telemetry/csp";
import { isGa4PrivatePath } from "@/lib/kernel/telemetry/ga4-privacy";
import { readMediaPublicBaseUrl } from "@/lib/media/public-url";
import { isFrozenShellPagePath } from "../compliance/circuit-breakers";
import {
  EDGE_HSTS_VALUE,
  edgeFrameAncestorsDirective,
  edgeSecurityHeaderEntriesForPath,
  isPaytrFrameSrcWidePath,
} from "./edge-security-headers";

export {
  EDGE_HSTS_VALUE,
  EDGE_JUNIOR_PERMISSIONS_POLICY_VALUE,
  EDGE_PERMISSIONS_POLICY_VALUE,
  EDGE_SECURITY_HEADER_ENTRIES,
  edgePermissionsPolicyForPath,
  edgeSecurityHeaderEntriesForPath,
  isJuniorMicrophonePath,
} from "./edge-security-headers";

export const CITIZEN_LOGIN_PATH = "/login";

/**
 * Oturumsuz `/admin` ve `/admin/catalog` girişten sonra bu adrese döner.
 * Diğer `/admin/*` yolları vatandaş dönüş listesinde durmaz.
 */
export const ADMIN_CATALOG_LOGIN_NEXT = "/admin/catalog";

/** Kenarın yazdığı istek yolu — istemci başlığı güvenilmez, proxy üzerine yazar. */
export const RAIL_PATHNAME_HEADER = "x-rail-pathname";
export const RAIL_REQUEST_METHOD_HEADER = "x-rail-request-method";
/**
 * Kenarın yazdığı **sorgu dizesi** (`?` dahil, yoksa boş). `requirePageSession`
 * gibi sunucu tarafı oturum kapıları dönüş adresini kurarken köprü
 * ön-doldurmasını (`?pozisyon=…`) kaybetmesin diye taşınır. İstemci başlığı
 * güvenilmez: proxy değeri silip yeniden yazar, ve `buildCitizenLoginHref`
 * yalnız allowlist'li köprü anahtarlarını geçirir.
 */
export const RAIL_SEARCH_HEADER = "x-rail-search";

export const PROTECTED_KERNEL_PATHS = [
  "/dashboard",
  "/cuzdan",
  "/profil",
  "/pasaport",
  "/career",
  "/admin",
  "/magazam",
  // E-Ticaret kokpiti panel altındadır. `/e-ticaret` kamu vitrinidir; korumalı değildir.
  "/panel/e-ticaret",
  // Hibe kokpiti panel altındadır. `/hibe` kamu vitrinidir; korumalı değildir.
  "/panel/hibe",
  // Kurumsal İK kokpiti. `/kurumsal` kamu satış vitrinidir; korumalı değildir.
  "/kurumsal/ilanlar",
] as const;

/**
 * Super Admin sayfa sığınağı. Kenar bu yolları müze 404 yapmaz.
 * `/admin` öneki alt yolları da oturum ister; katalog sayfası ayrıca yazılıdır.
 */
export const ADMIN_SHELTER_PATHS = ["/admin", "/admin/catalog"] as const;

export function isAdminShelterPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  return ADMIN_SHELTER_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Dikey yazma kabukları — SEO vitrin (akademi katalog, açık ilan) açık kalır.
 * Donmuş oda yolları burada yoktur: kenar `frozen-410` auth-307'den önce basar.
 * Kenar JWT doğrular; sayfa `requirePageSession` gerçek getUser yapar.
 */
export const PROTECTED_WRITE_PATHS = [
  "/freelancer/new",
  "/freelancer/contracts",
] as const;

/**
 * PayTR iFrame + 3D Secure ACS.
 * SMS sonrası iFrame src bankanın sanal POS kökenine (ör. sanalpos.kuveytturk.com.tr)
 * döner; karttan karta host değişir. `https:` yalnız ödeme iFrame'i taşıyan ve
 * dönüş köprüsü olan yollarda açılır.
 */
export const EDGE_CSP_PAYTR_FRAME_HOST_SRC =
  "https://www.paytr.com https://*.paytr.com https://*.bkm.com.tr";
export const EDGE_CSP_PAYTR_FRAME_SRC = `${EDGE_CSP_PAYTR_FRAME_HOST_SRC} https:`;
/** iframeResizer.min.js?v2 — CSP2 allowlist; CSP3 `strict-dynamic` child script. */
export const EDGE_CSP_PAYTR_SCRIPT_SRC = "https://www.paytr.com";
export const EDGE_CSP_SUPABASE_CONNECT_SRC = "https://*.supabase.co wss://*.supabase.co";
export const EDGE_CSP_FRAME_SRC_BASE = `'self' ${EDGE_CSP_PAYTR_FRAME_HOST_SRC}`;
export function edgeCspFrameSrcDirective(pathname?: string | null): string {
  return `frame-src ${EDGE_CSP_FRAME_SRC_BASE}${isPaytrFrameSrcWidePath(pathname) ? " https:" : ""}`;
}
export const EDGE_CSP_CONNECT_SRC_DIRECTIVE =
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.paytr.com https://*.paytr.com";
/** Ders blob URL, aynı köken, Supabase, R2 imzalı okuma ve (tanımlıysa) kamu medya CDN kökü. */
export const EDGE_CSP_R2_MEDIA_ORIGIN = "https://*.r2.cloudflarestorage.com";
export const EDGE_CSP_MEDIA_SRC_DIRECTIVE = `media-src 'self' blob: https://*.supabase.co ${EDGE_CSP_R2_MEDIA_ORIGIN}`;

type EdgeCspEnv = {
  NODE_ENV?: string;
  NEXT_PUBLIC_MEDIA_BASE_URL?: string;
  NEXT_PUBLIC_GA_ID?: string;
};

/**
 * Geçerli CDN kökü CSP'ye eklenir.
 * Açık env nesnesi bu anahtarı taşımazsa süreç ortamına düşülmez; test mühürü bozulmaz.
 */
function mediaCdnCspOrigin(env: EdgeCspEnv): string | null {
  if (env !== process.env && !("NEXT_PUBLIC_MEDIA_BASE_URL" in env)) {
    return null;
  }
  const raw = env === process.env ? process.env.NEXT_PUBLIC_MEDIA_BASE_URL : env.NEXT_PUBLIC_MEDIA_BASE_URL;
  const origin = readMediaPublicBaseUrl(raw);
  if (!origin || /[\s;]/u.test(origin)) {
    return null;
  }
  return origin;
}
/**
 * React/Next istemci stil enjeksiyonu (styleTagTransform, font-styles, CSSOM).
 * Nonce buraya yazılmaz: nonce + `'unsafe-inline'` birlikte gelince tarayıcı
 * `'unsafe-inline'`ı düşürür ve giriş tıklaması CSP ihlaline takılır.
 */
export const EDGE_CSP_STYLE_SRC_DIRECTIVE = "style-src 'self' 'unsafe-inline'";
export const EDGE_CSP_STYLE_SRC_ATTR_DIRECTIVE = "style-src-attr 'unsafe-inline'";
export const EDGE_NONCE_HEADER = "x-nonce";

/** Supabase SSR: `sb-<ref>-auth-token` ve parçalı `sb-<ref>-auth-token.N`. */
export const SUPABASE_AUTH_COOKIE_NAME = /^sb-.+-auth-token(?:\.\d+)?$/;

/**
 * Eski alias → oturum odası.
 * next.config bu yolları ara adrese 308 ile bırakırsa ikinci hop kenar 307 olur.
 * `/kariyer` tek hop `/career` sayfasına iner. Kenar tek hop basar.
 */
export const AUTH_PATH_ALIASES = {
  "/kariyer": "/career",
  "/profile": "/profil",
  "/passport": "/pasaport",
  "/genel-bakis": "/dashboard",
  "/magazam": "/panel/e-ticaret",
} as const;

export type EdgeDecision =
  | { kind: "museum-404" }
  | { kind: "kayit-308" }
  | { kind: "verify-301"; to: string }
  | { kind: "frozen-410" }
  | { kind: "auth-307"; to: typeof CITIZEN_LOGIN_PATH; next?: string }
  | { kind: "alias-307"; to: string }
  | { kind: "alias-308"; to: string }
  | { kind: "next" };

const RETIRED_ACADEMY_VERIFY = /^\/academy\/dogrula\/([a-f0-9]{64})$/;

/**
 * Basılı sertifika adresi. Geçerli SHA-256 `/vize/:hash` adresine iner.
 * Biçimsiz parça 410'da kalır; uydurma hash vizeye taşınmaz.
 * `next.config` aynı çifti 301 yazar. Kenar önce çalışırsa 410 yutmasın.
 */
export function retiredAcademyVerifyPath(pathname: string): string | null {
  const path = normalizePathname(pathname).toLowerCase();
  const hash = RETIRED_ACADEMY_VERIFY.exec(path)?.[1];
  return hash ? `/vize/${hash}` : null;
}

export function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

const BOT_PROBE_DOT_SEGMENTS = new Set([".git", ".svn", ".hg", ".aws", ".ssh"]);
const BOT_PROBE_PATH_PREFIXES = [
  "/wp-admin",
  "/wp-content",
  "/wp-includes",
  "/wordpress",
  "/phpmyadmin",
  "/adminer",
  "/cgi-bin",
  "/vendor/phpunit",
] as const;
const BOT_PROBE_EXACT_PATHS = new Set([
  "/composer.json",
  "/composer.lock",
  "/package.json",
  "/package-lock.json",
  "/server-status",
]);

function hasPathPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Next uygulamasında hiç var olmayan klasik exploit taraması. Bu adresler
 * RSC/not-found akışına düşmeden kenarda 404 olur; `.well-known` gibi meşru
 * nokta segmentleri bilinçli olarak kapsam dışındadır.
 */
export function isObviousExploitProbePath(pathname: string): boolean {
  let path = normalizePathname(pathname).toLowerCase();
  for (let round = 0; round < 2; round += 1) {
    try {
      const decoded = decodeURIComponent(path);
      if (decoded === path) {
        break;
      }
      path = decoded;
    } catch {
      // Bozuk yüzde kodlaması o turdaki ham haliyle değerlendirilir.
      break;
    }
  }
  const segments = path.split("/").filter(Boolean);
  if (
    segments.some(
      (segment) =>
        segment === ".env" ||
        segment.startsWith(".env.") ||
        BOT_PROBE_DOT_SEGMENTS.has(segment) ||
        segment.endsWith(".php"),
    )
  ) {
    return true;
  }
  return (
    BOT_PROBE_EXACT_PATHS.has(path) ||
    BOT_PROBE_PATH_PREFIXES.some((prefix) => hasPathPrefix(path, prefix))
  );
}

export function isMuseumPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  return path === "/yetkin.ai" || path.startsWith("/yetkin.ai/");
}

export function isKayitPath(pathname: string): boolean {
  return normalizePathname(pathname) === "/kayit";
}

/**
 * Junior oda yolu. `/juniorism` bu kapıya girmez.
 * Ders listesi, ders sayfası ve kasa adresi ziyaretçiye açıktır.
 * Eski `/junior/ebeveyn` arşivdedir; donmuş oda 410 kalır.
 * Tahsilat, anlatış kaydı ve konu testi sayfa içinde kilitlidir. Kenar ders adresini 410 yapmaz.
 */
export function isJuniorRoomPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  if (path === "/junior/ebeveyn" || path.startsWith("/junior/ebeveyn/")) {
    return false;
  }
  return path === "/junior" || path.startsWith("/junior/");
}

/** @deprecated `isJuniorRoomPath` */
export function isJuniorClosedPilotPath(pathname: string): boolean {
  return isJuniorRoomPath(pathname);
}

export function authPathAliasTarget(pathname: string): string | null {
  const path = normalizePathname(pathname);
  if (path in AUTH_PATH_ALIASES) {
    return AUTH_PATH_ALIASES[path as keyof typeof AUTH_PATH_ALIASES];
  }
  return null;
}

function matchesPathPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedKernelPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  if (isAdminShelterPath(path)) {
    return true;
  }
  return PROTECTED_KERNEL_PATHS.some((prefix) => matchesPathPrefix(path, prefix));
}

export function isProtectedWritePath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  return PROTECTED_WRITE_PATHS.some((prefix) => matchesPathPrefix(path, prefix));
}

/** SETTLED sonrası müfredat oynatıcısı — katalog kamu kalır. */
export function isAcademyCurriculumPlayerPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  return /^\/academy\/[^/]+\/oyna$/.test(path);
}

/**
 * Ücretsiz vitrin oynatıcısı. Oturum istemez.
 * Sınav yolu olan her kursun ilk dersi açıktır; ders 2+ kilitlidir.
 */
export function isAcademyFreePreviewPlayerPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  const match = /^\/academy\/([^/]+)\/oyna$/.exec(path);
  const slug = match?.[1];
  if (!slug) {
    return false;
  }
  return academyCourseOffersFreePreview(decodeURIComponent(slug));
}

/** Sertifikalarım sığınağı — katalog ve kamu `/academy/dogrula` açık kalır. */
export function isAcademyCertificatesPath(pathname: string): boolean {
  return normalizePathname(pathname) === "/academy/certificates";
}

/**
 * Anasayfa ve Kariyer herkese açıktır. Alt yollar sığınak kalır —
 * tek istisna: YetkinCV kamu yetenek vitrini (`/career/vitrin`).
 * Kenar bu adresleri kataloğa veya girişe düşürmez.
 */
export function isPublicKernelVitrinePath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  return (
    path === "/dashboard" ||
    path === "/career" ||
    path === "/career/vitrin" ||
    path === "/career/opengraph-image" ||
    path === "/career/twitter-image"
  );
}

export function isProtectedCitizenPath(pathname: string): boolean {
  if (isAcademyFreePreviewPlayerPath(pathname) || isPublicKernelVitrinePath(pathname)) {
    return false;
  }
  return (
    isProtectedKernelPath(pathname) ||
    isProtectedWritePath(pathname) ||
    isAcademyCurriculumPlayerPath(pathname) ||
    isAcademyCertificatesPath(pathname)
  );
}

export function hasBearerSessionHint(authorizationHeader: string | null | undefined): boolean {
  return /^Bearer\s+\S+/i.test(authorizationHeader?.trim() ?? "");
}

export function hasSupabaseAuthCookieHint(
  cookies: ReadonlyArray<{ name: string; value?: string | null }>,
): boolean {
  return cookies.some(
    (cookie) =>
      SUPABASE_AUTH_COOKIE_NAME.test(cookie.name) &&
      typeof cookie?.value === "string" &&
      cookie.value.trim().length > 0,
  );
}

export function hasEdgeSessionHint(input: {
  authorizationHeader?: string | null;
  cookies?: ReadonlyArray<{ name: string; value?: string | null }>;
}): boolean {
  if (hasBearerSessionHint(input.authorizationHeader)) {
    return true;
  }
  return hasSupabaseAuthCookieHint(input.cookies ?? []);
}

export function decideEdgeAction(pathname: string, sessionVerified: boolean): EdgeDecision {
  if (isMuseumPath(pathname)) {
    return { kind: "museum-404" };
  }
  if (isKayitPath(pathname)) {
    return { kind: "kayit-308" };
  }
  // Kök adres markayı anlatan iniş sayfasıdır (`app/(public)/page.tsx`, index:true).
  // Eski CEO kilidi (308 → /academy) kaldırıldı. `/academy` kayıtta kapalıdır
  // (`lib/dronlar/kayit.ts`, kenar 410). Yönlendirme geri istenirse `edge-guard`
  // ve `next.config` birlikte yazılmalıdır.
  // Anayasa B6: liste ve ilk konu ziyaretçiye açık. 410 bütün adresi yutmaz.
  if (isJuniorRoomPath(pathname) && canEnterJunior(null, null, { intent: "vitrine" }).allow) {
    return { kind: "next" };
  }
  const retiredVerify = retiredAcademyVerifyPath(pathname);
  if (retiredVerify) {
    return { kind: "verify-301", to: retiredVerify };
  }
  if (isFrozenShellPagePath(pathname)) {
    return { kind: "frozen-410" };
  }
  const aliasTarget = authPathAliasTarget(pathname);
  if (aliasTarget) {
    if (!sessionVerified && isProtectedCitizenPath(aliasTarget)) {
      return { kind: "auth-307", to: CITIZEN_LOGIN_PATH, next: aliasTarget };
    }
    if (normalizePathname(pathname) === "/kariyer") {
      return { kind: "alias-308", to: aliasTarget };
    }
    return { kind: "alias-307", to: aliasTarget };
  }
  if (isProtectedCitizenPath(pathname) && !sessionVerified) {
    const path = normalizePathname(pathname);
    if (path === "/admin" || path === ADMIN_CATALOG_LOGIN_NEXT) {
      return { kind: "auth-307", to: CITIZEN_LOGIN_PATH, next: ADMIN_CATALOG_LOGIN_NEXT };
    }
    return { kind: "auth-307", to: CITIZEN_LOGIN_PATH };
  }
  return { kind: "next" };
}

export function createEdgeNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}

export function buildEdgeCsp(
  nonce: string,
  env: EdgeCspEnv = process.env,
  pathname?: string | null,
): string {
  const isDev = env.NODE_ENV === "development";
  const scriptEval = isDev ? " 'unsafe-eval'" : "";
  const upgrade = env.NODE_ENV === "production" ? "; upgrade-insecure-requests" : "";
  const cdn = mediaCdnCspOrigin(env);
  const omitGa = pathname != null && isGa4PrivatePath(pathname);
  const onStorefront = pathname != null && pathname.startsWith("/magaza/");
  const gaScript = omitGa ? "" : ga4ScriptSrcExtra(env);
  const gaConnect = omitGa ? "" : ga4ConnectSrcExtra(env);
  const gaImg = omitGa ? "" : ga4ImgSrcExtra(env);
  const storeScript = onStorefront ? storefrontPixelScriptSrcExtra() : "";
  const storeConnect = onStorefront ? storefrontPixelConnectSrcExtra() : "";
  const storeImg = onStorefront ? storefrontPixelImgSrcExtra() : "";
  const imgSrc = cdn
    ? `img-src 'self' data: blob: ${cdn} ${EDGE_CSP_R2_MEDIA_ORIGIN}${gaImg}${storeImg}`
    : `img-src 'self' data: blob: ${EDGE_CSP_R2_MEDIA_ORIGIN}${gaImg}${storeImg}`;
  const mediaSrc = cdn ? `${EDGE_CSP_MEDIA_SRC_DIRECTIVE} ${cdn}` : EDGE_CSP_MEDIA_SRC_DIRECTIVE;
  return (
    "default-src 'self'; " +
    "base-uri 'self'; " +
    "form-action 'self'; " +
    `${edgeFrameAncestorsDirective(pathname)}; ` +
    "object-src 'none'; " +
    `${imgSrc}; ` +
    `${EDGE_CSP_STYLE_SRC_DIRECTIVE}; ` +
    `${EDGE_CSP_STYLE_SRC_ATTR_DIRECTIVE}; ` +
    // Cloudflare Email Obfuscation `/cdn-cgi/scripts/.../email-decode.min.js` basar.
    // Nonce + strict-dynamic host allowlist'i yok sayar; script allowlist'e eklenmez.
    // Ham `user@host` HTML'de durmaz (JSON-LD \\u0040, mailto %40, etiket parçalı).
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${scriptEval} ${EDGE_CSP_PAYTR_SCRIPT_SRC}${gaScript}${storeScript}; ` +
    `${EDGE_CSP_CONNECT_SRC_DIRECTIVE}${gaConnect}${storeConnect}; ` +
    `${mediaSrc}; ` +
    edgeCspFrameSrcDirective(pathname) +
    upgrade
  );
}

export function attachEdgeNonceRequestHeaders(
  headers: Headers,
  nonce: string,
  env: EdgeCspEnv = process.env,
  pathname?: string | null,
): void {
  const csp = buildEdgeCsp(nonce, env, pathname);
  headers.set(EDGE_NONCE_HEADER, nonce);
  headers.set("Content-Security-Policy", csp);
}

export function applyEdgeSecurityHeaders(
  response: { headers: { set(name: string, value: string): void } },
  input: { nonce: string; env?: EdgeCspEnv; pathname?: string | null },
): void {
  const env = input.env ?? process.env;
  response.headers.set("Content-Security-Policy", buildEdgeCsp(input.nonce, env, input.pathname));
  for (const [key, value] of edgeSecurityHeaderEntriesForPath(input.pathname)) {
    response.headers.set(key, value);
  }
  if (input.pathname && isGa4PrivatePath(input.pathname)) {
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  if (env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", EDGE_HSTS_VALUE);
  }
}

export function readCspNonce(csp: string | null | undefined): string | null {
  const match = csp?.match(/'nonce-([^']+)'/);
  return match?.[1] ?? null;
}
