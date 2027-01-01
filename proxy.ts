import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { collectSupabaseAuthCookieRefresh } from "./lib/kernel/auth/refresh-edge-cookies";
import { buildCitizenLoginHref } from "./lib/kernel/auth/redirects";
import {
  applyRailV1Cors,
  canonicalApiPathname,
  decideRailApiVersion,
  isApiV1Pathname,
  RAIL_API_VERSION_LABEL,
  RAIL_API_VERSION_REQUEST_HEADER,
  RAIL_MIN_VERSION_HEADER,
  railEdgeFailResponse,
  railV1FailResponse,
} from "./lib/kernel/http/api-v1";
import { decideRailV1HopGate } from "./lib/kernel/http/v1-hop-gate";
import {
  decideEdgeApiAuth,
  frozenRoomApiDenial,
  isFrozenRoomApi,
} from "./lib/kernel/security/edge-api-auth";
import {
  applyEdgeSecurityHeaders,
  attachEdgeNonceRequestHeaders,
  createEdgeNonce,
  hasSupabaseAuthCookieHint,
  decideEdgeAction,
  isObviousExploitProbePath,
  RAIL_PATHNAME_HEADER,
  RAIL_REQUEST_METHOD_HEADER,
  RAIL_SEARCH_HEADER,
} from "./lib/kernel/security/edge-guard";
import { resolveEdgeSessionState } from "./lib/kernel/security/edge-jwt";
import {
  applyHttpRateLimit,
  matchEdgeRateLimit,
  rateLimitedJsonResponse,
} from "./lib/kernel/security/http-rate-limit";
import { decideWebOriginGuard } from "./lib/kernel/security/origin-guard";
import { renderFrozenRoomGoneHtml } from "./lib/kernel/http/frozen-410-html";
import { renderNotFoundHtml } from "./lib/kernel/http/not-found-html";
import { missingPublicSurfacePath } from "./lib/academy/public-surface-gate";
import {
  kurumsalJobSlugFromPath,
  resolveKurumsalJobEdgeVerdict,
} from "./lib/sales/kurumsal-job-edge-gate";
import {
  publicTalentIdFromPath,
  resolvePublicTalentEdgeVerdict,
} from "./lib/academy/public-vize-edge-gate";
import {
  publicTetkikIdFromPath,
  resolvePublicTetkikEdgeVerdict,
} from "./lib/tezgah/tetkik/public-report-edge-gate";
import { resolveVerifiedCustomDomainSlug } from "./lib/tezgah/hosting/edge-domain";
import { juniorLegacyLessonRedirectPath } from "./lib/junior/lesson-key-alias";
import { isUnknownJuniorLessonPath } from "./lib/junior/lesson-index";
import {
  isSiteMaintenanceActive,
  readProcessSiteMaintenanceEnv,
  resolveRequestHostname,
  shouldInterceptForSiteMaintenance,
  siteMaintenanceNextResponse,
} from "./lib/kernel/http/site-maintenance";
import {
  isJuniorSubdomainAllowedPath,
  isJuniorSubdomainHost,
  isJuniorVitrinePath,
  isMainSiteHost,
  JUNIOR_SUBDOMAIN_ORIGIN,
  MAIN_SITE_HTTPS_ORIGIN,
} from "./lib/kernel/http/junior-subdomain";
import {
  decideAcademyAudioPublicRequest,
  isAcademyAudioPublicPath,
} from "./lib/academy/lesson-audio-grant";

/**
 * Tek edge girişi (Next 16 `proxy.ts`). Kök `middleware.ts` yoktur.
 * İnce mühür: müze 404, `/kayit` 308, oturumsuz Anasayfa ve Kariyer kendi sayfasında kalır,
 * kök `/` marka iniş sayfasıdır (308 kaldırıldı), diğer çekirdek → `/login`,
 * K6 `export const auth` kind, JWKS/HS256 JWT fail-closed, nonce CSP,
 * auth çerez yenileme (0.12 getAll/setAll + Cache-Control; çerezsiz kamu GET atlanır),
 * çerezli web yazmalarında Origin / Sec-Fetch-Site fail-closed,
 * `/api/v1` hop allowlist (`RAIL_V1_HOPS_META`) + sürüm kapısı + soyma rewrite
 * (kopya handler ağacı yok; sicil dışı v1 yol 404, kanonik handler'a düşmez).
 * `LIVE_BROADCAST_SHUTDOWN` veya `SITE_MAINTENANCE_FREEZE=true|1` iken ürün 503;
 * health, `/legal`, `/iletisim`, robots ve sitemap geçer. `NODE_ENV=development`
 * ve localhost yok sayılır. Canlı yayın kapatma açıkken PayTR Bildirim URL
 * (`/api/paytr/callback`, `/api/payments/webhooks/paytr`) 503'dür. Kilit kapalıyken
 * bu ağızlar JWT / Origin / rate-limit / bakım kenarını atlar; HMAC handler'dadır.
 */
const PAYTR_NOTIFICATION_EDGE_PATHS = new Set([
  "/api/payments/webhooks/paytr",
  "/api/paytr/callback",
]);

function isPaytrNotificationEdgePath(pathname: string): boolean {
  return PAYTR_NOTIFICATION_EDGE_PATHS.has(canonicalApiPathname(pathname));
}

function academyAudioGateResponse(decision: "forbidden" | "revoked"): NextResponse {
  const revoked = decision === "revoked";
  return new NextResponse(revoked ? "Bu kayıt yayında değil." : "Bu ders sesi satın alma sonrası açılır.", {
    status: revoked ? 404 : 403,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isAcademyAudioPublicPath(pathname)) {
    const decision = await decideAcademyAudioPublicRequest(request.nextUrl);
    if (decision !== "allow") {
      return academyAudioGateResponse(decision);
    }
    return NextResponse.next();
  }
  const nonce = createEdgeNonce();
  const v1 = isApiV1Pathname(pathname);

  // `/.env`, PHP/WordPress ve VCS taramaları uygulama ağacına hiç düşmez.
  // Erken kesme custom-domain DB okumasını, oturum/JWT işini ve RSC render'ını atlar.
  if (isObviousExploitProbePath(pathname)) {
    const missing = new NextResponse(renderNotFoundHtml(), {
      status: 404,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "x-robots-tag": "noindex",
      },
    });
    applyEdgeSecurityHeaders(missing, { nonce, pathname });
    return missing;
  }

  const maintenanceEnv = readProcessSiteMaintenanceEnv();
  const hostname = resolveRequestHostname(request);
  const maintenanceActive = isSiteMaintenanceActive(
    maintenanceEnv,
    hostname,
  );
  if (
    shouldInterceptForSiteMaintenance(
      pathname,
      maintenanceActive,
      request,
      maintenanceEnv,
    )
  ) {
    const maintenance = siteMaintenanceNextResponse(request, pathname);
    if (v1) {
      applyRailV1Cors(maintenance, request);
    }
    applyEdgeSecurityHeaders(maintenance, { nonce, pathname });
    return maintenance;
  }

  // V2 Halka 6 Paket B — `junior.yetkin.ai` alt alanı (yalnız prod host'ları;
  // localhost ve custom domain'ler bu dala girmez). Junior kapsamı dışındaki
  // her yol ana vitrine 301 döner; izinli yollar normal hatta (oturum, rate
  // limit, CSP, çerez yenileme) devam eder. `yetkin.ai/junior*` sayfa yolları
  // 308 ile alt alana taşınır; `/api/junior*` ana domainde kalır.
  if (isJuniorSubdomainHost(hostname)) {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/junior";
      const response = NextResponse.redirect(url, 308);
      applyEdgeSecurityHeaders(response, { nonce, pathname });
      return response;
    }
    // Junior alt alanı özel kullanımdır: tarayıcıya kapalı robots, sitemap yok.
    if (pathname === "/robots.txt") {
      const response = new NextResponse("User-agent: *\nDisallow: /\n", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
      applyEdgeSecurityHeaders(response, { nonce, pathname });
      return response;
    }
    if (pathname === "/sitemap.xml") {
      const response = new NextResponse(null, { status: 404 });
      applyEdgeSecurityHeaders(response, { nonce, pathname });
      return response;
    }
    if (!isJuniorSubdomainAllowedPath(pathname)) {
      const target = new URL(`${pathname}${request.nextUrl.search}`, MAIN_SITE_HTTPS_ORIGIN);
      const response = NextResponse.redirect(target, 301);
      applyEdgeSecurityHeaders(response, { nonce, pathname });
      return response;
    }
  } else if (isMainSiteHost(hostname) && isJuniorVitrinePath(pathname)) {
    const target = new URL(`${pathname}${request.nextUrl.search}`, JUNIOR_SUBDOMAIN_ORIGIN);
    const response = NextResponse.redirect(target, 308);
    applyEdgeSecurityHeaders(response, { nonce, pathname });
    return response;
  }

  // Faz 2 — doğrulanmış özel alan adı: `yetkin.ai`, `www.yetkin.ai`, `localhost` dışındaki
  // `Host` kayıtlı bir `custom_domain` ile eşleşirse kök `/v/[slug]` rotasına yeniden yazılır.
  // Eşleşen alan adında başka yol veya yazma yöntemi yoktur: gerçek 404 (API ve panel
  // kullanıcının alan adı üzerinden açılmaz). Yayın kapısı (aktif + abonelik) sayfadadır.
  const customDomainSlug = await resolveVerifiedCustomDomainSlug(resolveRequestHostname(request));
  if (customDomainSlug !== null) {
    const readMethod = request.method === "GET" || request.method === "HEAD";
    if (!readMethod || pathname !== "/") {
      const missing = new NextResponse(renderNotFoundHtml(), {
        status: 404,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "x-robots-tag": "noindex",
        },
      });
      applyEdgeSecurityHeaders(missing, { nonce, pathname });
      return missing;
    }
    const target = `/v/${customDomainSlug}`;
    const requestHeaders = new Headers(request.headers);
    requestHeaders.delete(RAIL_PATHNAME_HEADER);
    requestHeaders.set(RAIL_PATHNAME_HEADER, target);
    requestHeaders.set(RAIL_REQUEST_METHOD_HEADER, request.method);
    requestHeaders.delete(RAIL_SEARCH_HEADER);
    attachEdgeNonceRequestHeaders(requestHeaders, nonce, process.env, target);
    const url = request.nextUrl.clone();
    url.pathname = target;
    url.search = "";
    const rewritten = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    applyEdgeSecurityHeaders(rewritten, { nonce, pathname: target });
    return rewritten;
  }

  if (isPaytrNotificationEdgePath(pathname)) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.delete(RAIL_PATHNAME_HEADER);
    requestHeaders.set(RAIL_PATHNAME_HEADER, pathname);
    requestHeaders.set(RAIL_REQUEST_METHOD_HEADER, request.method);
    requestHeaders.delete(RAIL_SEARCH_HEADER);
    attachEdgeNonceRequestHeaders(requestHeaders, nonce, process.env, pathname);
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    applyEdgeSecurityHeaders(response, { nonce, pathname });
    return response;
  }

  const canonicalPath = canonicalApiPathname(pathname);
  const refreshed =
    v1 || !hasSupabaseAuthCookieHint(request.cookies.getAll())
      ? { applyTo(_response: NextResponse) {} }
      : await collectSupabaseAuthCookieRefresh(request);
  const seal = (response: NextResponse) => {
    if (v1) {
      applyRailV1Cors(response, request);
    }
    applyEdgeSecurityHeaders(response, { nonce, pathname });
    refreshed.applyTo(response);
    return response;
  };

  const session = await resolveEdgeSessionState({
    pathname,
    method: request.method,
    authorizationHeader: request.headers.get("authorization"),
    cookies: v1 ? [] : request.cookies.getAll(),
  });
  const decision = decideEdgeAction(pathname, session.verified);

  if (decision.kind === "museum-404") {
    return seal(new NextResponse(null, { status: 404 }));
  }

  if (decision.kind === "kayit-308") {
    const url = request.nextUrl.clone();
    url.pathname = "/register";
    return seal(NextResponse.redirect(url, 308));
  }

  if (decision.kind === "verify-301") {
    const url = request.nextUrl.clone();
    url.pathname = decision.to;
    url.search = "";
    return seal(NextResponse.redirect(url, 301));
  }

  // Kapalı kayıt (`academy` dahil) ve donmuş disk `decideEdgeAction` içinde 410 olur.
  if (decision.kind === "frozen-410") {
    return seal(
      new NextResponse(renderFrozenRoomGoneHtml(pathname), {
        status: 410,
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
    );
  }

  const legacyLesson = juniorLegacyLessonRedirectPath(pathname);
  if (legacyLesson) {
    const url = request.nextUrl.clone();
    url.pathname = legacyLesson;
    return seal(NextResponse.redirect(url, 308));
  }

  if (isUnknownJuniorLessonPath(pathname)) {
    return seal(
      new NextResponse(renderNotFoundHtml(), {
        status: 404,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "x-robots-tag": "noindex",
        },
      }),
    );
  }

  // Soft 404 onarımı — gövde akmadan önce varlık kapısı.
  // `notFound()` kök `app/loading.tsx` sınırının altında 200 akar; durum kodu
  // burada kesilir. Adres haritası saf veridir (DB/disk yok).
  const missingPublic = missingPublicSurfacePath(pathname);
  if (missingPublic) {
    return seal(
      new NextResponse(renderNotFoundHtml(), {
        status: 404,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "x-robots-tag": "noindex",
        },
      }),
    );
  }

  // F1.4 / Y-05 — kapalı, süresi dolmuş veya hiç var olmamış ilan gerçek **HTTP 404**.
  // `missingPublicSurfacePath` yalnız adres **biçimini** bilir; biçimi geçerli ama
  // kaydı olmayan/kapanmış ilan oraya takılmaz ve sayfaya düşer. Sayfadaki
  // `notFound()` ise kök `app/loading.tsx` sınırı yüzünden 200 akar (ölçüldü).
  // Varlık burada, gövde akmadan kesilir. DB okunamazsa `unknown` → fail-open.
  const ilanSlug = kurumsalJobSlugFromPath(pathname);
  if (ilanSlug !== null) {
    const verdict = await resolveKurumsalJobEdgeVerdict(ilanSlug);
    if (verdict === "missing") {
      return seal(
        new NextResponse(renderNotFoundHtml(), {
          status: 404,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "x-robots-tag": "noindex",
          },
        }),
      );
    }
  }

  // Faz 1 Tedavi — `/tetkik/[id]` soft-404 yerine gerçek 404. Biçim kapısı
  // (`missingPublicSurfacePath`) yalnız 22 karakterlik rapor kimliğini keser;
  // desene uyan ama `tetkik_reports`'ta olmayan id buraya düşer. DB okunamazsa
  // `unknown` → fail-open, sayfa dürüst gövde basar.
  const tetkikId = publicTetkikIdFromPath(pathname);
  if (tetkikId !== null) {
    const verdict = await resolvePublicTetkikEdgeVerdict(tetkikId);
    if (verdict === "missing") {
      return seal(
        new NextResponse(renderNotFoundHtml(), {
          status: 404,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "x-robots-tag": "noindex",
          },
        }),
      );
    }
  }

  // Tedavi #5 — `/vize/[id]` soft-404 yerine gerçek 404. Biçim kapısı
  // (`missingPublicSurfacePath`) yalnız desen dışı id'yi keser; biçimi geçerli
  // ama kaydı olmayan kart (sınav mührü, akademi kanıtı, damga) buraya düşer.
  // DB okunamazsa `unknown` → fail-open, sayfa dürüst gövde basar.
  const publicTalentId = publicTalentIdFromPath(pathname);
  if (publicTalentId !== null) {
    const verdict = await resolvePublicTalentEdgeVerdict(publicTalentId);
    if (verdict === "missing") {
      return seal(
        new NextResponse(renderNotFoundHtml(), {
          status: 404,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "x-robots-tag": "noindex",
          },
        }),
      );
    }
  }

  const juniorActor = session.verified
    ? {
        id: session.userId,
        email: session.email,
        emailConfirmedAt: session.emailConfirmedAt,
      }
    : null;

  // Donmuş oda API + Freelancer kamu kilidi (`FREELANCER_PUBLIC_SURFACE_LOCKED`):
  // `/api/freelancer/*`, `/api/client/jobs/*` ve soyulmuş `/api/v1/freelancer/*` 410.
  // Junior profil masası ve seçmeli: misafir 410. Oturumlu veli handler'a düşer;
  // geçerli yıllık paket handler'da okunur. Kasa ve sınıf bu koldan açılmaz.
  // Kasa, bayrak kapalıyken veya oturum yokken 410. Açık kasada doğrulanmış veli 410 yemez.
  if (isFrozenRoomApi(canonicalPath, juniorActor)) {
    const denial = frozenRoomApiDenial(canonicalPath);
    return seal(railEdgeFailResponse(request, denial.error, denial.status));
  }

  const hopGate = decideRailV1HopGate({
    pathname,
    method: request.method,
  });
  if (hopGate.kind === "fail") {
    return seal(railV1FailResponse(request, hopGate.error, hopGate.status));
  }

  const versionGate = decideRailApiVersion({
    pathname,
    method: request.method,
    minVersionHeader: request.headers.get(RAIL_MIN_VERSION_HEADER),
    apiVersionHeader: request.headers.get(RAIL_API_VERSION_REQUEST_HEADER),
  });
  if (versionGate.kind === "fail") {
    return seal(railV1FailResponse(request, versionGate.error, versionGate.status));
  }

  if (v1 && request.method.toUpperCase() === "OPTIONS") {
    return seal(new NextResponse(null, { status: 204 }));
  }

  const originDecision = decideWebOriginGuard({
    pathname,
    method: request.method,
    originHeader: request.headers.get("origin"),
    secFetchSite: request.headers.get("sec-fetch-site"),
    cookies: request.cookies.getAll(),
    requestUrl: request.nextUrl,
  });
  if (originDecision.kind === "deny") {
    return seal(railEdgeFailResponse(request, originDecision.error, 403));
  }

  const rateLimitConfig = matchEdgeRateLimit(canonicalPath, request.method);
  if (rateLimitConfig) {
    const limited = await applyHttpRateLimit(request, rateLimitConfig);
    if (!limited.allowed) {
      const denied = rateLimitedJsonResponse(limited, request);
      return seal(denied);
    }
  }

  const apiDecision = decideEdgeApiAuth({
    pathname: canonicalPath,
    method: request.method,
    sessionHint: session.verified,
    sessionUserId: session.userId,
    sessionEmail: session.email,
    sessionEmailConfirmedAt: session.emailConfirmedAt,
    authorizationHeader: request.headers.get("authorization"),
  });
  if (apiDecision.kind === "deny") {
    return seal(railEdgeFailResponse(request, apiDecision.error, apiDecision.status));
  }

  if (decision.kind === "alias-308") {
    const url = request.nextUrl.clone();
    url.pathname = decision.to;
    url.search = "";
    return seal(NextResponse.redirect(url, 308));
  }

  if (decision.kind === "alias-307") {
    const url = request.nextUrl.clone();
    url.pathname = decision.to;
    url.search = "";
    return seal(NextResponse.redirect(url, 307));
  }

  if (decision.kind === "auth-307") {
    const url = request.nextUrl.clone();
    /**
     * Köprü ön-doldurması: kenar `next`'e yalnız yolu değil **sanitize edilmiş
     * köprü sorgusunu** da taşır. `buildCitizenLoginHref` serbest sorguyu
     * taşımaz (açık yön savunması); yalnız `kaynak` / `pozisyon` / `konu`
     * anahtarları allowlist'li değerleriyle geçer.
     */
    const target = decision.next ?? `${pathname}${request.nextUrl.search}`;
    const login = new URL(buildCitizenLoginHref(target), url.origin);
    url.pathname = login.pathname;
    url.search = login.search;
    return seal(NextResponse.redirect(url, 307));
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(RAIL_PATHNAME_HEADER);
  requestHeaders.set(RAIL_PATHNAME_HEADER, pathname);
  requestHeaders.set(RAIL_REQUEST_METHOD_HEADER, request.method);
  /**
   * Sayfa oturum kapısı (`requirePageSession`) dönüş adresini kurarken köprü
   * ön-doldurmasını taşısın diye sorgu mühürlü başlıkla yazılır. İstemcinin
   * gönderdiği değer önce silinir; sonra yalnız `nextUrl.search` yazılır.
   * Değerin kendisi sanitize edilmez — `buildCitizenLoginHref` allowlist +
   * `sanitizeBridgeSearch` uygular. Burada ham taşınması güvenli, çünkü başlık
   * yalnız sunucu içinde okunur ve asla istemciye geri yazılmaz.
   */
  requestHeaders.delete(RAIL_SEARCH_HEADER);
  requestHeaders.set(RAIL_SEARCH_HEADER, request.nextUrl.search);
  attachEdgeNonceRequestHeaders(requestHeaders, nonce, process.env, pathname);
  if (v1) {
    requestHeaders.set(RAIL_API_VERSION_REQUEST_HEADER, RAIL_API_VERSION_LABEL);
    const url = request.nextUrl.clone();
    url.pathname = canonicalPath;
    return seal(NextResponse.rewrite(url, { request: { headers: requestHeaders } }));
  }

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  return seal(response);
}

export const config = {
  // Akademi sesi ayrı eşleşir: imzasız istek 403, iptal kaset 404. Oturum sorgusu yok.
  // Diğer /media, hash’li ikon, cinema kapak ve font kenar worker’a düşmesin.
  matcher: [
    "/",
    "/media/academy/audio/:path*",
    "/((?!_next/static|_next/image|favicon.ico|media/|academy/cinema/|icon.svg|apple-icon.png|.*\\.(?:ico|png|jpg|jpeg|gif|webp|avif|svg|woff|woff2|ttf|otf|mp3|mp4|wav|webm)$).*)",
  ],
};
