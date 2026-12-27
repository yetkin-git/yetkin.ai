/**
 * Statik kenar güvenlik başlıkları — next.config.ts CJS yükleme zinciri için
 * bağımlılıksız yaprak. `edge-guard` yeniden dışa aktarır; donmuş-oda /
 * rooms.ssot zincirine bağlanmaz.
 *
 * `X-Frame-Options: DENY` yetkin.ai'nin başkası tarafından çerçevelenmesini
 * keser; PayTR'yi bizim iFrame'de göstermeyi engellemez. PayTR kilidi
 * `frame-src` (CSP) + `payment=(self …)` (Permissions-Policy) + iFrame `allow`.
 * `payment` boş allowlist çapraz köken Payment Request'i kapatır; iFrame `allow` yetmez.
 */

export const EDGE_HSTS_VALUE = "max-age=63072000; includeSubDomains; preload";

const EDGE_PERMISSIONS_POLICY_PAYMENT =
  'payment=(self "https://www.paytr.com" "https://*.paytr.com")';

/** Tüm site. Mikrofon kapalı. */
export const EDGE_PERMISSIONS_POLICY_VALUE = `camera=(), microphone=(), geolocation=(), ${EDGE_PERMISSIONS_POLICY_PAYMENT}`;

/** Yalnız `/junior` ve alt yollar. Mikrofon bu kökenle sınırlıdır. */
export const EDGE_JUNIOR_PERMISSIONS_POLICY_VALUE = `camera=(), microphone=(self), geolocation=(), ${EDGE_PERMISSIONS_POLICY_PAYMENT}`;

function normalizedEdgePath(pathname?: string | null): string | null {
  const bare = (pathname ?? "").split("#")[0]?.split("?")[0] ?? "";
  if (!bare.startsWith("/")) {
    return null;
  }
  return bare.length > 1 && bare.endsWith("/") ? bare.slice(0, -1) : bare;
}

/**
 * Junior kanal yolu. `/junior` ve `/junior/...` evet.
 * `/juniorism` ve `/academy/junior` hayır.
 */
export function isJuniorMicrophonePath(pathname: string): boolean {
  const path = normalizedEdgePath(pathname);
  return path === "/junior" || (path != null && path.startsWith("/junior/"));
}

export function edgePermissionsPolicyForPath(pathname?: string | null): string {
  if (pathname && isJuniorMicrophonePath(pathname)) {
    return EDGE_JUNIOR_PERMISSIONS_POLICY_VALUE;
  }
  return EDGE_PERMISSIONS_POLICY_VALUE;
}

/**
 * PayTR dönüş köprüsü. Üst pencere aynı kökendir; yalnız bu yollar
 * `frame-ancestors 'self'` alır. Sitenin geri kalanı `'none'` kalır.
 * `/fiyatlandirma` misafir PayTR dönüşünün indiği sayfadır (P0-1).
 */
export function isPaytrReturnBridgePath(pathname?: string | null): boolean {
  const path = normalizedEdgePath(pathname);
  return path === "/cuzdan" || path === "/kasa/donus" || path === "/fiyatlandirma";
}

const PAYTR_FRAME_WIDE_STATIC_PATHS = new Set([
  "/career",
  "/junior/checkout",
  "/kasa",
  "/kurumsal/ilanlar",
  "/panel/hibe",
  "/tezgah",
  "/tezgah/sitelerim",
]);

const PAYTR_FRAME_WIDE_DYNAMIC_PATTERNS = [
  new RegExp("^/magaza/[^/]+$"),
  new RegExp("^/magazam/[^/]+/lisans$"),
  new RegExp("^/vize/[^/]+$"),
];

export function isPaytrFrameSrcWidePath(pathname?: string | null): boolean {
  const path = normalizedEdgePath(pathname);
  if (!path) {
    return false;
  }
  return (
    isPaytrReturnBridgePath(path) ||
    PAYTR_FRAME_WIDE_STATIC_PATHS.has(path) ||
    PAYTR_FRAME_WIDE_DYNAMIC_PATTERNS.some((pattern) => pattern.test(path))
  );
}

/** CSP `frame-ancestors`. Dönüş köprüsü kendi kökende çerçevelenir. */
export function edgeFrameAncestorsDirective(pathname?: string | null): string {
  return isPaytrReturnBridgePath(pathname) ? "frame-ancestors 'self'" : "frame-ancestors 'none'";
}

/**
 * `X-Frame-Options` CSP ile çelişmesin. Dönüş köprüsünde SAMEORIGIN,
 * diğer her yerde DENY.
 */
export function edgeFrameOptionsForPath(pathname?: string | null): "DENY" | "SAMEORIGIN" {
  return isPaytrReturnBridgePath(pathname) ? "SAMEORIGIN" : "DENY";
}

export function isDashboardNoindexPath(pathname?: string | null): boolean {
  const path = normalizedEdgePath(pathname);
  return path === "/dashboard" || (path != null && path.startsWith("/dashboard/"));
}

export function edgeSecurityHeaderEntriesForPath(
  pathname?: string | null,
): ReadonlyArray<readonly [string, string]> {
  const entries: Array<readonly [string, string]> = [
    ["X-Content-Type-Options", "nosniff"],
    ["X-Frame-Options", edgeFrameOptionsForPath(pathname)],
    ["Referrer-Policy", "strict-origin-when-cross-origin"],
    ["Permissions-Policy", edgePermissionsPolicyForPath(pathname)],
  ];
  if (isDashboardNoindexPath(pathname)) {
    entries.push(["X-Robots-Tag", "noindex, nofollow"]);
  }
  return entries;
}

export const EDGE_SECURITY_HEADER_ENTRIES = edgeSecurityHeaderEntriesForPath(null);
