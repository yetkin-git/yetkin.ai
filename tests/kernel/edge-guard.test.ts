import { describe, expect, it } from "vitest";
import { VERTICAL_ROOMS } from "@/lib/dronlar/kayit";
import {
  applyEdgeSecurityHeaders,
  buildEdgeCsp,
  CITIZEN_LOGIN_PATH,
  createEdgeNonce,
  decideEdgeAction,
  edgeSecurityHeaderEntriesForPath,
  isAdminShelterPath,
  EDGE_CSP_FRAME_SRC_BASE,
  EDGE_CSP_PAYTR_FRAME_SRC,
  EDGE_CSP_PAYTR_SCRIPT_SRC,
  EDGE_CSP_STYLE_SRC_ATTR_DIRECTIVE,
  EDGE_CSP_STYLE_SRC_DIRECTIVE,
  EDGE_CSP_SUPABASE_CONNECT_SRC,
  EDGE_HSTS_VALUE,
  EDGE_JUNIOR_PERMISSIONS_POLICY_VALUE,
  EDGE_PERMISSIONS_POLICY_VALUE,
  isJuniorMicrophonePath,
  isObviousExploitProbePath,
  hasEdgeSessionHint,
  hasSupabaseAuthCookieHint,
  isProtectedCitizenPath,
  isProtectedKernelPath,
  isProtectedWritePath,
  isPublicKernelVitrinePath,
  readCspNonce,
} from "@/lib/kernel/security/edge-guard";

function expectClientStyleCsp(csp: string, nonce: string) {
  expect(csp).toContain(EDGE_CSP_STYLE_SRC_DIRECTIVE);
  expect(csp).toContain(EDGE_CSP_STYLE_SRC_ATTR_DIRECTIVE);
  expect(csp).not.toMatch(/style-src 'self' 'nonce-/);
  expect(csp).toContain(`script-src 'self' 'nonce-${nonce}'`);
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
}

describe("kenar oturum ipucu", () => {
  it("boş cookie ve Bearer yokken oturumsuzdur", () => {
    expect(hasEdgeSessionHint({})).toBe(false);
    expect(hasEdgeSessionHint({ cookies: [], authorizationHeader: null })).toBe(false);
    expect(
      hasEdgeSessionHint({
        cookies: [{ name: "sb-ref-auth-token", value: "   " }],
      }),
    ).toBe(false);
  });

  it("Supabase auth cookie veya Bearer varken ipucu vardır", () => {
    expect(
      hasEdgeSessionHint({
        cookies: [{ name: "sb-abcdef-auth-token", value: "chunk" }],
      }),
    ).toBe(true);
    expect(
      hasEdgeSessionHint({
        cookies: [{ name: "sb-abcdef-auth-token.0", value: "chunk" }],
      }),
    ).toBe(true);
    expect(hasEdgeSessionHint({ authorizationHeader: "Bearer eyJhbGciOi" })).toBe(true);
  });

  it("undefined veya null cookie.value ile TypeError atmaz", () => {
    expect(
      hasSupabaseAuthCookieHint([
        { name: "sb-abcdef-auth-token" },
        { name: "sb-abcdef-auth-token.0", value: undefined },
        { name: "sb-abcdef-auth-token.1", value: null },
      ]),
    ).toBe(false);
    expect(
      hasSupabaseAuthCookieHint([
        { name: "sb-abcdef-auth-token", value: undefined },
        { name: "sb-abcdef-auth-token.0", value: "chunk" },
      ]),
    ).toBe(true);
  });
});

describe("bariz exploit taraması", () => {
  it("dotenv, VCS, PHP ve WordPress probe adreslerini tanır", () => {
    for (const path of [
      "/.env",
      "/.env.local",
      "/api/.env.production",
      "/%2eenv",
      "/%252eenv",
      "/.git/config",
      "/wp-login.php",
      "/wp-admin/users.php",
      "/wordpress/wp-content/themes",
      "/phpmyadmin/index.php",
      "/vendor/phpunit/phpunit/src/Util/PHP/eval-stdin.php",
    ]) {
      expect(isObviousExploitProbePath(path), path).toBe(true);
    }
  });

  it("meşru uygulama ve well-known yollarını probe saymaz", () => {
    for (const path of [
      "/",
      "/fiyatlandirma",
      "/.well-known/security.txt",
      "/rehber/php-guvenligi",
      "/environment",
    ]) {
      expect(isObviousExploitProbePath(path), path).toBe(false);
    }
  });
});

describe("korumalı çekirdek yolları", () => {
  it("/dashboard /cuzdan /profil /pasaport /career /admin ve alt yollarını tanır", () => {
    expect(isProtectedKernelPath("/dashboard")).toBe(true);
    expect(isProtectedKernelPath("/dashboard/")).toBe(true);
    expect(isProtectedKernelPath("/cuzdan/hareket")).toBe(true);
    expect(isProtectedKernelPath("/profil")).toBe(true);
    expect(isProtectedKernelPath("/pasaport")).toBe(true);
    expect(isProtectedKernelPath("/pasaport/vize")).toBe(true);
    expect(isProtectedKernelPath("/career")).toBe(true);
    expect(isProtectedKernelPath("/career/")).toBe(true);
    expect(isProtectedKernelPath("/admin/katalog")).toBe(true);
    expect(isProtectedKernelPath("/admin/catalog")).toBe(true);
    expect(isAdminShelterPath("/admin")).toBe(true);
    expect(isAdminShelterPath("/admin/catalog")).toBe(true);
    expect(isAdminShelterPath("/admin/ops")).toBe(true);
    expect(isAdminShelterPath("/administration")).toBe(false);
  });

  it("kamu ve auth yollarını korumaz", () => {
    expect(isProtectedKernelPath("/")).toBe(false);
    expect(isProtectedKernelPath("/kayit")).toBe(false);
    expect(isProtectedKernelPath("/giris")).toBe(false);
    expect(isProtectedKernelPath("/login")).toBe(false);
    expect(isProtectedKernelPath("/register")).toBe(false);
    expect(isProtectedKernelPath("/academy")).toBe(false);
    expect(isProtectedKernelPath("/administration")).toBe(false);
  });
});

describe("korumalı yazma yolları", () => {
  it("/freelancer/new tezgâhı tanır; donmuş oda yazma listesinde yoktur", () => {
    expect(isProtectedWritePath("/freelancer/new")).toBe(true);
    expect(isProtectedWritePath("/studio/x")).toBe(false);
    expect(isProtectedWritePath("/junior/ebeveyn")).toBe(false);
    expect(isProtectedWritePath("/pazaryeri/tezgah")).toBe(false);
    expect(isProtectedWritePath("/yetkinilan/tezgah")).toBe(false);
    expect(isProtectedWritePath("/freelancer")).toBe(false);
    expect(isProtectedWritePath("/academy")).toBe(false);
    expect(isProtectedCitizenPath("/studio")).toBe(false);
    expect(isPublicKernelVitrinePath("/dashboard")).toBe(true);
    expect(isPublicKernelVitrinePath("/career")).toBe(true);
    expect(isPublicKernelVitrinePath("/career/vitrin")).toBe(true);
    expect(isPublicKernelVitrinePath("/career/opengraph-image")).toBe(true);
    expect(isPublicKernelVitrinePath("/career/twitter-image")).toBe(true);
    expect(isPublicKernelVitrinePath("/dashboard/ek")).toBe(false);
    expect(isProtectedCitizenPath("/dashboard")).toBe(false);
    expect(isProtectedCitizenPath("/dashboard/ek")).toBe(true);
    expect(isProtectedCitizenPath("/academy/python-temel/oyna")).toBe(true);
    expect(isProtectedCitizenPath("/academy/01_office_ai/oyna")).toBe(false);
    expect(isProtectedCitizenPath("/academy/01_office_ai_ileri/oyna")).toBe(false);
    expect(isProtectedCitizenPath("/academy/02_ecommerce_ai/oyna")).toBe(false);
    expect(isProtectedCitizenPath("/academy/03_social_media_ai/oyna")).toBe(false);
    expect(isProtectedCitizenPath("/academy/04_chatbot_nocode/oyna")).toBe(false);
    expect(isProtectedCitizenPath("/academy/05_prompt_practice/oyna")).toBe(false);
    expect(isProtectedCitizenPath("/academy/certificates")).toBe(true);
    expect(isProtectedCitizenPath("/career")).toBe(false);
    expect(isProtectedCitizenPath("/career/vitrin")).toBe(false);
    expect(isProtectedCitizenPath("/career/ek")).toBe(true);
    expect(isProtectedCitizenPath("/academy")).toBe(false);
    expect(isProtectedCitizenPath("/academy/dogrula")).toBe(false);
    expect(decideEdgeAction("/academy/python-temel/oyna", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/academy/01_office_ai/oyna", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/academy/03_social_media_ai/oyna", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/academy/04_chatbot_nocode/oyna", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/academy/05_prompt_practice/oyna", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/academy/certificates", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/career", false).kind).toBe("next");
    expect(decideEdgeAction("/academy/python-temel", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/academy/dogrula", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/academy/dogrula/gecersiz", false).kind).toBe("frozen-410");
    const hash = "ab".repeat(32);
    expect(decideEdgeAction(`/academy/dogrula/${hash}`, false)).toEqual({
      kind: "verify-301",
      to: `/vize/${hash}`,
    });
    expect(decideEdgeAction("/vize", false).kind).toBe("next");
    expect(decideEdgeAction("/vize/stamp_1", false).kind).toBe("next");
    expect(decideEdgeAction("/p/stamp_1", false).kind).toBe("next");
    expect(decideEdgeAction("/studio", false).kind).toBe("frozen-410");
  });
});

describe("kenar kararları", () => {
  it("müze yolunu 404, /kayit yolunu 308 yapar; kök marka iniş sayfasıdır; /dashboard Çalışma Alanım'dır", () => {
    expect(decideEdgeAction("/yetkin.ai", false)).toEqual({ kind: "museum-404" });
    expect(decideEdgeAction("/kayit/", false)).toEqual({ kind: "kayit-308" });
    // P1 tedavi: kök 308 kilidi kalktı; `/` markayı anlatan indeksli iniş sayfasıdır.
    expect(decideEdgeAction("/", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/", true)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/academy", false)).toEqual({ kind: "frozen-410" });
    expect(decideEdgeAction("/dashboard", false)).toEqual({ kind: "next" });
    expect(VERTICAL_ROOMS.find((room) => room.id === "dashboard")?.label).toBe("Çalışma Alanım");
    expect(VERTICAL_ROOMS.find((room) => room.id === "dashboard")?.label).not.toBe("Anasayfa");
    expect(VERTICAL_ROOMS.find((room) => room.id === "dashboard")?.label).not.toBe("Ana Panel");
  });

  it("oturumsuz korumalı yolu /login 307 yapar; oturum ipucu varsa geçirir", () => {
    expect(CITIZEN_LOGIN_PATH).toBe("/login");
    expect(decideEdgeAction("/dashboard", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/cuzdan", false).kind).toBe("auth-307");
    expect(decideEdgeAction("/profil", false).kind).toBe("auth-307");
    expect(decideEdgeAction("/admin", false)).toEqual({
      kind: "auth-307",
      to: CITIZEN_LOGIN_PATH,
      next: "/admin/catalog",
    });
    expect(decideEdgeAction("/admin", true).kind).toBe("next");
    expect(decideEdgeAction("/admin/catalog", false)).toEqual({
      kind: "auth-307",
      to: CITIZEN_LOGIN_PATH,
      next: "/admin/catalog",
    });
    expect(decideEdgeAction("/admin/catalog", true).kind).toBe("next");
    expect(decideEdgeAction("/pasaport", false)).toEqual({
      kind: "auth-307",
      to: CITIZEN_LOGIN_PATH,
    });
    expect(decideEdgeAction("/career", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/career/vitrin", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/career/opengraph-image", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/career/twitter-image", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/career/ek", false)).toEqual({
      kind: "auth-307",
      to: CITIZEN_LOGIN_PATH,
    });
    expect(decideEdgeAction("/pasaport/vize", false).kind).toBe("auth-307");
    expect(decideEdgeAction("/dashboard", true)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/academy", false)).toEqual({ kind: "frozen-410" });
    expect(decideEdgeAction("/freelancer/new", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/studio", false).kind).toBe("frozen-410");
    expect(decideEdgeAction("/studio", true).kind).toBe("frozen-410");
    expect(decideEdgeAction("/freelancer", false)).toEqual({ kind: "frozen-410" });
    expect(decideEdgeAction("/freelancer", true).kind).toBe("frozen-410");
  });

  it("oturum alias'ı tek hop: /kariyer kalıcı 308, oda alias'ları 307", () => {
    expect(decideEdgeAction("/kariyer", false)).toEqual({ kind: "alias-308", to: "/career" });
    expect(decideEdgeAction("/kariyer", true)).toEqual({ kind: "alias-308", to: "/career" });
    expect(decideEdgeAction("/profile", false)).toEqual({
      kind: "auth-307",
      to: CITIZEN_LOGIN_PATH,
      next: "/profil",
    });
    expect(decideEdgeAction("/passport", true)).toEqual({ kind: "alias-307", to: "/pasaport" });
    expect(decideEdgeAction("/profile/", true)).toEqual({ kind: "alias-307", to: "/profil" });
    expect(decideEdgeAction("/genel-bakis", false)).toEqual({ kind: "alias-307", to: "/dashboard" });
    expect(decideEdgeAction("/genel-bakis", true)).toEqual({ kind: "alias-307", to: "/dashboard" });
    expect(decideEdgeAction("/genel-bakis/", true)).toEqual({ kind: "alias-307", to: "/dashboard" });
    expect(decideEdgeAction("/magazam", false)).toEqual({
      kind: "auth-307",
      to: CITIZEN_LOGIN_PATH,
      next: "/panel/e-ticaret",
    });
    expect(decideEdgeAction("/magazam", true)).toEqual({ kind: "alias-307", to: "/panel/e-ticaret" });
    expect(decideEdgeAction("/magazam/", true)).toEqual({ kind: "alias-307", to: "/panel/e-ticaret" });
    // Kokpit korumalıdır; kamu vitrini `/e-ticaret` oturumsuz ziyaretçiye açıktır.
    expect(decideEdgeAction("/panel/e-ticaret", false).kind).toBe("auth-307");
    expect(decideEdgeAction("/kurumsal/ilanlar", false).kind).toBe("auth-307");
    expect(decideEdgeAction("/kurumsal", false).kind).toBe("next");
    expect(isProtectedKernelPath("/kurumsal/ilanlar")).toBe(true);
    expect(isProtectedKernelPath("/kurumsal")).toBe(false);
    expect(isProtectedCitizenPath("/kurumsal/ilanlar")).toBe(true);
    expect(isProtectedCitizenPath("/kurumsal")).toBe(false);
    expect(decideEdgeAction("/e-ticaret", false).kind).toBe("next");
  });
});

describe("kenar güvenlik başlıkları", () => {
  it("CSP nonce + PayTR frame-src + Supabase connect-src basar; testte unsafe-eval yok", () => {
    const nonce = createEdgeNonce();
    const headers = new Map<string, string>();
    applyEdgeSecurityHeaders(
      {
        headers: {
          set(name, value) {
            headers.set(name, value);
          },
        },
      },
      { nonce, env: { NODE_ENV: "test" } },
    );
    const csp = headers.get("Content-Security-Policy") ?? "";
    expect(readCspNonce(csp)).toBe(nonce);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("media-src 'self' blob: https://*.supabase.co");
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).toContain(`frame-src ${EDGE_CSP_FRAME_SRC_BASE}`);
    expect(csp).not.toContain(`${EDGE_CSP_FRAME_SRC_BASE} https:`);
    expect(EDGE_CSP_PAYTR_FRAME_SRC).toContain("https://*.bkm.com.tr");
    expect(EDGE_CSP_PAYTR_FRAME_SRC.split(/\s+/)).toContain("https:");
    expect(csp).toContain(`connect-src 'self' ${EDGE_CSP_SUPABASE_CONNECT_SRC}`);
    expect(csp).toMatch(/script-src[^;]*https:\/\/www\.paytr\.com/);
    expect(csp).toContain(EDGE_CSP_PAYTR_SCRIPT_SRC);
    expect(csp).not.toContain("unsafe-eval");
    expectClientStyleCsp(csp, nonce);
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("Permissions-Policy")).toBe(EDGE_PERMISSIONS_POLICY_VALUE);
    expect(EDGE_PERMISSIONS_POLICY_VALUE).toContain("microphone=()");
    expect(EDGE_PERMISSIONS_POLICY_VALUE).not.toContain("microphone=(self)");
    expect(EDGE_PERMISSIONS_POLICY_VALUE).toContain("payment=(self");
    expect(EDGE_PERMISSIONS_POLICY_VALUE).toContain("https://www.paytr.com");
    expect(EDGE_PERMISSIONS_POLICY_VALUE).not.toContain("payment=()");
    expect(headers.has("Strict-Transport-Security")).toBe(false);
  });

  it("/dashboard ve alt yolları X-Robots-Tag noindex/nofollow taşır", () => {
    for (const path of ["/dashboard", "/dashboard/", "/dashboard/ek"]) {
      const entries = new Map(edgeSecurityHeaderEntriesForPath(path));
      expect(entries.get("X-Robots-Tag"), path).toBe("noindex, nofollow");
    }
    expect(new Map(edgeSecurityHeaderEntriesForPath("/")).has("X-Robots-Tag")).toBe(false);
    expect(new Map(edgeSecurityHeaderEntriesForPath(null)).has("X-Robots-Tag")).toBe(false);
  });

  it("frame-src https jokeri yalnız ödeme yüzeylerinde açılır", () => {
    const strict = buildEdgeCsp("frame-csp", { NODE_ENV: "test" }, "/hakkimizda");
    expect(strict).toContain(`frame-src ${EDGE_CSP_FRAME_SRC_BASE}`);
    expect(strict).not.toContain(`${EDGE_CSP_FRAME_SRC_BASE} https:`);
    for (const path of [
      "/kasa",
      "/kasa/donus",
      "/fiyatlandirma",
      "/tezgah",
      "/tezgah/sitelerim",
      "/career",
      "/panel/hibe",
      "/kurumsal/ilanlar",
      "/junior/checkout",
      "/magaza/ornek-magaza",
      "/magazam/store-1/lisans",
      "/vize/hash-1",
    ]) {
      const csp = buildEdgeCsp("frame-csp", { NODE_ENV: "test" }, path);
      expect(csp, path).toContain(`${EDGE_CSP_FRAME_SRC_BASE} https:`);
    }
  });

  it("ödeme dönüş köprüsü kendi kökende çerçevelenir; diğer yollar kapanır", () => {
    function frameFor(pathname: string | undefined) {
      const headers = new Map<string, string>();
      applyEdgeSecurityHeaders(
        {
          headers: {
            set(name, value) {
              headers.set(name, value);
            },
          },
        },
        { nonce: "frame-nonce", env: { NODE_ENV: "test" }, pathname },
      );
      return {
        csp: headers.get("Content-Security-Policy") ?? "",
        frame: headers.get("X-Frame-Options"),
      };
    }
    for (const path of ["/cuzdan", "/kasa/donus", "/cuzdan/", "/kasa/donus/"]) {
      const row = frameFor(path);
      expect(row.csp, path).toContain("frame-ancestors 'self'");
      expect(row.csp, path).not.toContain("frame-ancestors 'none'");
      expect(row.frame, path).toBe("SAMEORIGIN");
    }
    const academy = frameFor("/academy");
    expect(academy.csp).toContain("frame-ancestors 'none'");
    expect(academy.frame).toBe("DENY");
    expect(frameFor(undefined).frame).toBe("DENY");
  });

  it("mikrofon sitede kapalıdır; yalnız /junior yolunda self izni vardır", () => {
    expect(isJuniorMicrophonePath("/junior")).toBe(true);
    expect(isJuniorMicrophonePath("/junior/")).toBe(true);
    expect(isJuniorMicrophonePath("/junior/dinle")).toBe(true);
    expect(isJuniorMicrophonePath("/juniorism")).toBe(false);
    expect(isJuniorMicrophonePath("/academy")).toBe(false);
    expect(isJuniorMicrophonePath("/academy/junior")).toBe(false);

    function policyFor(pathname: string | undefined) {
      const headers = new Map<string, string>();
      applyEdgeSecurityHeaders(
        {
          headers: {
            set(name, value) {
              headers.set(name, value);
            },
          },
        },
        { nonce: "mic-nonce", env: { NODE_ENV: "test" }, pathname },
      );
      return headers.get("Permissions-Policy") ?? "";
    }

    const site = policyFor("/academy");
    expect(site).toBe(EDGE_PERMISSIONS_POLICY_VALUE);
    expect(site).toContain("microphone=()");
    expect(site).not.toContain("microphone=(self)");
    expect(policyFor(undefined)).toBe(EDGE_PERMISSIONS_POLICY_VALUE);

    const junior = policyFor("/junior/dinle");
    expect(junior).toBe(EDGE_JUNIOR_PERMISSIONS_POLICY_VALUE);
    expect(junior).toContain("microphone=(self)");
    expect(junior).not.toContain("microphone=()");
    expect(junior).toContain("payment=(self");
    expect(junior).toContain("camera=()");
    expect(policyFor("/junior")).toBe(EDGE_JUNIOR_PERMISSIONS_POLICY_VALUE);
    expect(policyFor("/juniorism")).toBe(EDGE_PERMISSIONS_POLICY_VALUE);
  });

  it("Junior ders listesi ziyaretçiye açıktır; stüdyo 410 kalır", () => {
    expect(decideEdgeAction("/junior", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/junior/ders/jr_06_fen-1", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/junior", true)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/junior/ders/jr_06_mat-2", true)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/junior/checkout", false)).toEqual({ kind: "next" });
    expect(decideEdgeAction("/studio", true)).toEqual({ kind: "frozen-410" });
    expect(decideEdgeAction("/juniorism", false).kind).not.toBe("frozen-410");
  });

  it("geliştirmede unsafe-eval kalır; üretimde HSTS + upgrade-insecure-requests, eval yok", () => {
    const nonce = "prod-nonce";
    const development = buildEdgeCsp(nonce, { NODE_ENV: "development" });
    expect(development).toContain("unsafe-eval");
    expectClientStyleCsp(development, nonce);
    const production = buildEdgeCsp(nonce, { NODE_ENV: "production" });
    expect(production).not.toContain("unsafe-eval");
    expect(production).toContain("upgrade-insecure-requests");
    expectClientStyleCsp(production, nonce);

    const headers = new Map<string, string>();
    applyEdgeSecurityHeaders(
      {
        headers: {
          set(name, value) {
            headers.set(name, value);
          },
        },
      },
      { nonce, env: { NODE_ENV: "production" } },
    );
    expect(headers.get("Strict-Transport-Security")).toBe(EDGE_HSTS_VALUE);
    expect(headers.get("Content-Security-Policy")).not.toContain("unsafe-eval");
  });
});
