import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { YETKIN_BRAND } from "@/lib/copy/brand";
import { LEGAL_ENTITY, LEGAL_PAGE_TITLE, LEGAL_WHATSAPP_HREF } from "@/lib/copy/legal-launch";
import { academyVerifyShareMetadata } from "@/lib/academy/certificate-share";
import {
  ORGANIZATION_ID,
  ORGANIZATION_LOGO_PATH,
  ORGANIZATION_SAME_AS,
  WEBSITE_ID,
  breadcrumbListJsonLd,
  faqPageJsonLd,
  guideArticleJsonLd,
  itemListJsonLd,
  jsonLdDocument,
  juniorOnlineCourseJsonLd,
  legalSectionBreadcrumbs,
  organizationJsonLd,
  siteGraphJsonLd,
} from "@/lib/copy/json-ld";
import {
  AUTH_ROBOTS,
  CANONICAL_SITE_ORIGIN,
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_ALT,
  OG_IMAGE_SIZE,
  OG_LOCALE,
  PAGE_SEO,
  PRODUCT_ROOM_PATHS,
  ROBOTS_ALLOW_COURSE_PATHS,
  ROBOTS_DISALLOW_AUTH_REDIRECTS,
  ROBOTS_DISALLOW_PATHS,
  SITEMAP_STATIC_PATHS,
  isRobotsDisallowedPath,
  JUNIOR_SEO_BRAND,
  JUNIOR_TITLE_TEMPLATE,
  TITLE_TEMPLATE,
  canonicalUrl,
  juniorLessonSeoTitle,
  pageMetadata,
  SITE_CONTENT_REVISED_AT,
  sitemapRoutePolicy,
} from "@/lib/copy/seo";
import {
  readPublicArticleCopyLastModified,
  readSitemapLastModified,
  resolveSitemapLastModified,
} from "@/lib/copy/sitemap-lastmod";
import { readGoogleSiteVerification } from "@/lib/copy/site-verification";
import { juniorCoverAlt } from "@/lib/junior/cover-alt";
import { juniorFreeLessonKeys } from "@/lib/junior/catalog";
import {
  JUNIOR_ELECTIVE_PUBLIC_OPENERS,
  JUNIOR_ELECTIVE_SLUGS,
  JUNIOR_FREE_LESSON_KEY,
  JUNIOR_PILOT_SLUGS,
} from "@/lib/junior/limits";
import {
  JUNIOR_DESCRIPTION_MAX,
  juniorLandingJsonLd,
  juniorLessonPageMetadata,
  juniorPublicLessonJsonLd,
  juniorSeoDescription,
} from "@/lib/junior/seo";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { ACADEMY_SEN } from "@/lib/copy/sen-voice/academy";
import { CAREER_SEN } from "@/lib/copy/sen-voice/career";
import {
  CAREER_LANDING_FAQ,
  HOME_LANDING_FAQ,
  SEM_LANDING_KEYWORDS,
  VIZE_LANDING_FAQ,
} from "@/lib/copy/sem-keywords";
import { SEM_CONVERSION_EVENT, SEM_CONVERSION_NAMES } from "@/lib/kernel/sem/conversion";
import { PUBLIC_GUIDES, guideRelatedProduct } from "@/lib/copy/guides";
import * as jsonLdExports from "@/lib/copy/json-ld";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function sitemapPathname(url: string): string {
  const parsed = new URL(url);
  return parsed.pathname === "" ? "/" : parsed.pathname;
}

describe("Aşama 1 SEO yüzeyi", () => {
  it("kök layout metadataBase, title şablonu, canonical ve OG/Twitter taşır", () => {
    const layout = readSrc("app/layout.tsx");
    expect(CANONICAL_SITE_ORIGIN).toBe("https://yetkin.ai");
    expect(TITLE_TEMPLATE).toBe(`%s · ${YETKIN_BRAND}`);
    expect(OG_LOCALE).toBe("tr_TR");
    expect(layout).toContain("metadataBase");
    expect(layout).toContain("CANONICAL_SITE_ORIGIN");
    expect(layout).toContain("TITLE_TEMPLATE");
    expect(layout).toContain("default: YETKIN_BRAND");
    expect(layout).not.toContain("PUBLIC_SEN.home.title");
    expect(layout).not.toContain("alternates:");
    expect(layout).toContain("openGraph");
    expect(layout).toContain("twitter");
    const home = pageMetadata(PAGE_SEO.home);
    expect(home.alternates).toMatchObject({ canonical: "https://yetkin.ai/" });
  });

  it("kök not-found metadata noindex taşır; fiyatlandırma title canlı paketlerle hizalıdır", () => {
    const notFound = readSrc("app/not-found.tsx");
    expect(notFound).toContain('title: "Sayfa bulunamadı"');
    expect(notFound).toContain("robots: { index: false, follow: false }");
    expect(PAGE_SEO.pricing.title).toBe("Fiyatlar — E-Ticaret, Tezgâh, hibe ve kariyer paketleri");
    expect(PAGE_SEO.pricing.title).not.toContain("uzmanlık paketleri");
  });

  it("ana sayfa ve kariyer özgün title/description taşır; 410 freelancer'ın SEO girdisi yoktur", () => {
    expect(PAGE_SEO.home.title).toBe(PUBLIC_SEN.home.title);
    expect(PAGE_SEO.career.title).not.toBe(PAGE_SEO.home.title);
    expect(PAGE_SEO.home.description).not.toBe(PAGE_SEO.career.description);
    expect(readSrc("app/(public)/page.tsx")).toContain("PAGE_SEO.home");
    expect(readSrc("app/career/page.tsx")).toContain("PAGE_SEO.career");
    // PayTR B2C (E7): 410 dönen odanın meta girdisi sahipsiz kalmaz.
    expect("freelancer" in PAGE_SEO).toBe(false);
    expect(readSrc("lib/copy/seo.ts")).not.toContain("freelancer:");
    expect(readSrc("app/freelancer/page.tsx")).not.toContain("PAGE_SEO.freelancer");
    expect(readSrc("app/freelancer/page.tsx")).toContain("index: false");
  });

  it("kamuya açık ana sayfalar Open Graph tr_TR ve Twitter Card giyer", () => {
    const helper = readSrc("lib/copy/seo.ts");
    expect(helper).toContain("openGraph");
    expect(helper).toContain("locale: OG_LOCALE");
    expect(helper).toContain('card: "summary_large_image"');
    expect(helper).toContain("canonicalUrl(path)");
    expect(PAGE_SEO.home.image).toBe(DEFAULT_OG_IMAGE);
    expect(DEFAULT_OG_IMAGE).toBe("/opengraph-image");
    expect(DEFAULT_OG_IMAGE_ALT).toContain(PUBLIC_SEN.home.title);
    expect(OG_IMAGE_SIZE).toEqual({ width: 1200, height: 630 });
    const homeMeta = pageMetadata(PAGE_SEO.home);
    expect(homeMeta.openGraph).toMatchObject({
      images: [{ url: DEFAULT_OG_IMAGE, alt: PAGE_SEO.home.title }],
    });
    expect(homeMeta.twitter).toMatchObject({
      card: "summary_large_image",
      images: [DEFAULT_OG_IMAGE],
    });
    expect(existsSync(join(ROOT, "app/opengraph-image.tsx"))).toBe(true);
    expect(existsSync(join(ROOT, "app/twitter-image.tsx"))).toBe(true);
    expect(readSrc("app/opengraph-image.tsx")).toContain("ImageResponse");
    expect(readSrc("app/opengraph-image.tsx")).toContain("OG_IMAGE_SIZE");
    expect(readSrc("app/twitter-image.tsx")).toContain("./opengraph-image");
    expect(existsSync(join(ROOT, "archived/academy/app/dogrula/[hash]/opengraph-image.tsx"))).toBe(true);
    expect(readSrc("archived/academy/app/dogrula/[hash]/twitter-image.tsx")).toContain("./opengraph-image");
    for (const file of [
      "archived/academy/app/page.tsx",
      "app/(public)/iletisim/page.tsx",
      "app/(public)/legal/page.tsx",
    ]) {
      expect(readSrc(file), file).toContain("pageMetadata");
    }
    expect(readSrc("archived/academy/app/layout.tsx")).not.toContain("pageMetadata");
    expect(readSrc("app/(public)/kasa/page.tsx")).toContain('path: "/kasa"');
    expect(readSrc("app/(public)/kasa/donus/page.tsx")).toContain('path: "/kasa/donus"');
    expect(readSrc("app/(auth)/sifremi-unuttum/page.tsx")).toContain('path: "/sifremi-unuttum"');
    expect(readSrc("app/(auth)/sifre-yenile/page.tsx")).toContain('path: "/sifre-yenile"');
    expect(readSrc("archived/academy/app/[slug]/oyna/page.tsx")).toContain("/oyna");
    expect(readSrc("archived/academy/app/[slug]/cikis-paketi/page.tsx")).toContain("/cikis-paketi");
  });


  it("ürün bazlı OG ve Twitter kartları kendi rotalarına bağlanır", () => {
    const products = [
      { key: "eTicaret", image: "/e-ticaret/opengraph-image", dir: "app/e-ticaret" },
      { key: "hibe", image: "/hibe/opengraph-image", dir: "app/hibe" },
      { key: "career", image: "/career/opengraph-image", dir: "app/career" },
      { key: "pricing", image: "/fiyatlandirma/opengraph-image", dir: "app/fiyatlandirma" },
    ] as const;

    for (const product of products) {
      expect(PAGE_SEO[product.key].image).toBe(product.image);
      expect(existsSync(join(ROOT, product.dir, "opengraph-image.tsx"))).toBe(true);
      expect(existsSync(join(ROOT, product.dir, "twitter-image.tsx"))).toBe(true);

      const og = readSrc(`${product.dir}/opengraph-image.tsx`);
      expect(og).toContain("OG_IMAGE_SIZE");
      expect(og).toContain("PRODUCT_OG_IMAGE_SPECS");
      expect(readSrc(`${product.dir}/twitter-image.tsx`)).toContain("./opengraph-image");

      const meta = pageMetadata(PAGE_SEO[product.key]);
      expect(meta.openGraph).toMatchObject({
        images: [{ url: product.image, width: 1200, height: 630 }],
      });
      expect(meta.twitter).toMatchObject({
        card: "summary_large_image",
        images: [product.image],
      });
    }

    const helper = readSrc("lib/ui/product-opengraph-image.tsx");
    expect(helper).toContain("PRODUCT_OG_IMAGE_SPECS");
    expect(helper).toContain("maxWidth: 930");
    expect(helper).toContain("titleSize");
    expect(helper).toContain("YetkinCV testi");
    expect(helper).toContain("Kariyer Kartı");
  });
  it("giriş ve kayıt noindex, follow taşır", () => {
    expect(AUTH_ROBOTS).toEqual({ index: false, follow: true });
    expect(readSrc("app/(auth)/layout.tsx")).toContain("AUTH_ROBOTS");
    expect(readSrc("app/(auth)/login/page.tsx")).toContain("AUTH_ROBOTS");
    expect(readSrc("app/(auth)/register/page.tsx")).toContain("AUTH_ROBOTS");
    expect(readSrc("app/(auth)/login/page.tsx")).toContain("PAGE_SEO.login");
    expect(readSrc("app/(auth)/register/page.tsx")).toContain("PAGE_SEO.register");
    expect(readSrc("app/career/page.tsx")).not.toContain("AUTH_ROBOTS");
    const careerMeta = pageMetadata(PAGE_SEO.career);
    expect(careerMeta.robots).toBeUndefined();
    expect(careerMeta.alternates).toMatchObject({ canonical: "https://yetkin.ai/career" });
  });
});

describe("Aşama 2 SEO — ürün odaları ve dinamik sitemap", () => {
  it("kurs generateMetadata başlık, özet ve kapak og:image basar", () => {
    // Arşiv sayfası canlı ürün değildir; sözleşme `pageMetadata` üzerinden doğrulanır.
    const meta = pageMetadata({
      title: "Python Temel · Akademi",
      description: "Python ile programlamanın temelleri.",
      path: "/academy/python-temel",
      image: DEFAULT_OG_IMAGE,
    });
    expect(meta.openGraph).toMatchObject({
      images: [{ url: DEFAULT_OG_IMAGE, alt: "Python Temel · Akademi" }],
    });
    expect(meta.twitter).toMatchObject({
      images: [DEFAULT_OG_IMAGE],
    });
  });

  it("eski /academy/courses/[slug] alias'ı ve emekli SKU 301 bloğu kaldırıldı; /verify canlı kalır", () => {
    const config = readSrc("next.config.ts");
    // SEO Tedavi (P0) — 301 → 410 zinciri kırıldı.
    expect(config).not.toContain('source: "/academy/courses/:slug"');
    expect(config).not.toContain("academyRetiredStorefrontRedirects");
    expect(config).not.toContain("destination: \"https://yetkin.ai/academy\"");
    // Emekli slug artık doğrudan 410 alır; 404 basmak yönlendirmeyi gölgelemez.
    expect(readSrc("lib/academy/retired-storefront.ts")).toContain("ACADEMY_RETIRED_STOREFRONT_SLUGS");
    // Korunması zorunlu canlı yönlendirmeler.
    expect(config).toContain('source: "/verify"');
    expect(config).toContain('destination: "https://yetkin.ai/vize"');
    expect(config).toContain('source: "/verify/:hash"');
    expect(config).toContain('destination: "https://yetkin.ai/vize/:hash"');
    expect(config).toContain('source: "/academy/dogrula/:hash"');
    expect(config).toContain('destination: "https://yetkin.ai/vize/:hash"');
    expect(config).toContain('source: "/p/:id"');
    expect(config).toContain('destination: "https://yetkin.ai/vize/:id"');
  });

  it("301 kural sayısı /academy hedefli blok kaldırıldığı için düştü", async () => {
    const { default: nextConfig } = await import("../../next.config");
    const rules = await nextConfig.redirects();
    const academyTargets = rules.filter((rule) => rule.destination === "https://yetkin.ai/academy");
    // Eski blok 318 kural üretiyordu (106 slug × 3) — hepsi 410'a düşüyordu.
    expect(academyTargets).toEqual([]);
    expect(rules.length).toBeLessThan(40);
    // Doğrulama yüzeyi yönlendirmesi korunur.
    expect(rules.some((rule) => rule.source === "/verify" && rule.destination === "https://yetkin.ai/vize")).toBe(true);
  });

  it("sitemap ürün odaları, iletişim/yasal ve yayın kurslarını doğru öncelikle basar", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://yetkin-ai.vercel.app");
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const byPath = new Map(entries.map((entry) => [sitemapPathname(entry.url), entry]));

    expect(PRODUCT_ROOM_PATHS).toEqual(["/career"]);
    // Kök marka iniş sayfası artık indekslenebilir (P1 tedavi).
    expect(byPath.has("/")).toBe(true);
    for (const path of ["/vize", "/iletisim", "/hakkimizda"]) {
      expect(byPath.has(path), path).toBe(true);
    }
    for (const path of ["/career/vitrin", "/legal", "/legal/gizlilik", "/legal/cerez", "/legal/iade", "/legal/mesafeli-satis", "/legal/kullanim"]) {
      expect(byPath.has(path), path).toBe(false);
    }
    expect(byPath.has("/academy")).toBe(false);
    expect(byPath.has("/academy/dogrula")).toBe(false);
    expect(byPath.has("/career")).toBe(true);
    expect(byPath.get("/career")?.priority).toBe(0.9);
    expect(byPath.has("/junior")).toBe(false);
    expect(byPath.has(`/junior/ders/${JUNIOR_FREE_LESSON_KEY}`)).toBe(false);
    expect(byPath.has("/junior/ders/jr_06_ing_main-20")).toBe(false);
    expect(byPath.has("/junior/ders/jr_06_ing_main-1")).toBe(false);
    expect(byPath.has("/junior/ders/jr_06_mat-1")).toBe(false);
    expect(byPath.has("/junior/ders/jr_06_mat-2")).toBe(false);
    expect(byPath.has("/junior/checkout")).toBe(false);

    // SEO Tedavi (P0): Akademi kursları site haritasına hiç yazılmaz ve
    // sitemap politikası ölü `/academy/*` yüksek önceliğini artık taşımaz.
    expect(sitemapRoutePolicy("/academy")).toEqual({ changeFrequency: "weekly", priority: 0.7 });
    expect(sitemapRoutePolicy("/academy/python-temel")).toEqual({
      changeFrequency: "weekly",
      priority: 0.7,
    });
    expect(sitemapRoutePolicy("/").priority).toBe(1);
    expect(sitemapRoutePolicy("/career").priority).toBe(0.9);
    expect(sitemapRoutePolicy("/e-ticaret").priority).toBe(0.9);
    for (const path of ["/academy", "/academy/01_office_ai", "/academy/dogrula"]) {
      expect(byPath.has(path), path).toBe(false);
    }

    expect(entries).toHaveLength(byPath.size);
    expect(entries.length).toBeGreaterThanOrEqual(7 + PRODUCT_ROOM_PATHS.length);
    // SEO Tedavi (P1) — sabit mühür yok; üretim anı dinamik basılır.
    expect(readSrc("app/sitemap.ts")).not.toContain('new Date("2026-09-05")');
    expect(readSrc("app/sitemap.ts")).not.toContain("new Date()");
    const clock = readSrc("lib/copy/sitemap-lastmod.ts");
    for (const literal of [
      "lib/copy/seo.ts",
      "lib/copy/legal-launch.ts",
      "lib/copy/json-ld.ts",
      "lib/junior/limits.ts",
      "lib/academy/pilot-sku.ts",
      "app/sitemap.ts",
      "lib/copy/guides.ts",
      "lib/copy/glossary.ts",
    ]) {
      expect(clock).toContain(`statSync(join(process.cwd(), "${literal}"))`);
    }
    expect(clock).not.toMatch(/statSync\(join\(process\.cwd\(\),\s*[A-Za-z_][\w]*\s*\)\)/);
    const revised = readSitemapLastModified();
    const glossaryLastModified = readPublicArticleCopyLastModified("glossary");
    const guideLastModified = readPublicArticleCopyLastModified("guides");
    expect(revised.getTime()).toBeGreaterThanOrEqual(SITE_CONTENT_REVISED_AT.getTime());
    expect(revised.getUTCHours()).toBe(0);
    expect(revised.getTime()).toBeLessThanOrEqual(Date.now());
    expect(readSrc("app/sitemap.ts")).toContain('readPublicArticleCopyLastModified("glossary")');
    expect(readSrc("app/sitemap.ts")).toContain('readPublicArticleCopyLastModified("guides")');
    for (const entry of entries) {
      const loc = new URL(entry.url);
      const expectedLastModified = loc.pathname.startsWith("/sozluk/")
        ? glossaryLastModified
        : loc.pathname.startsWith("/rehber/")
          ? guideLastModified
          : revised;
      if (!loc.pathname.startsWith("/ilan/")) {
        expect(entry.lastModified, entry.url).toEqual(expectedLastModified);
      }
      expect(loc.origin, entry.url).toBe("https://yetkin.ai");
      expect(isRobotsDisallowedPath(loc.pathname), entry.url).toBe(false);
    }
    vi.unstubAllEnvs();
  });

  it("lastmod istek saatini basmaz; içerik günü ve gelecek mühür tavanı dürüsttür", () => {
    const floor = new Date("2026-10-27T00:00:00.000Z");
    const now = Date.parse("2026-10-31T18:22:11.000Z");
    expect(
      resolveSitemapLastModified({
        floor,
        envStamp: null,
        fileMtimesMs: [Date.parse("2026-10-20T12:00:00.000Z")],
        nowMs: now,
      }).toISOString(),
    ).toBe("2026-10-27T00:00:00.000Z");
    expect(
      resolveSitemapLastModified({
        floor,
        envStamp: null,
        fileMtimesMs: [Date.parse("2026-10-31T15:04:00.000Z")],
        nowMs: now,
      }).toISOString(),
    ).toBe("2026-10-31T00:00:00.000Z");
    expect(
      resolveSitemapLastModified({
        floor,
        envStamp: "2026-10-30",
        fileMtimesMs: [Date.parse("2026-10-31T15:04:00.000Z")],
        nowMs: now,
      }).toISOString(),
    ).toBe("2026-10-30T00:00:00.000Z");
    expect(
      resolveSitemapLastModified({
        floor,
        envStamp: "2027-01-01",
        fileMtimesMs: [],
        nowMs: now,
      }).toISOString(),
    ).toBe("2026-10-31T00:00:00.000Z");
    expect(readGoogleSiteVerification({})).toBeNull();
    expect(readGoogleSiteVerification({ GOOGLE_SITE_VERIFICATION: "short" })).toBeNull();
    expect(readGoogleSiteVerification({ GOOGLE_SITE_VERIFICATION: "<script>alert(1)</script>" })).toBeNull();
    expect(readGoogleSiteVerification({ NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: "abcdefghijklmnopqrst" })).toBe(
      "abcdefghijklmnopqrst",
    );
    expect(readSrc("app/layout.tsx")).toContain("readGoogleSiteVerification");
    expect(readSrc("app/layout.tsx")).toContain("verification");
  });

  it("kamu başlıkları render sonrası 60 karakteri aşmaz (ana sayfa hariç; H1 ile aynı kaynak)", () => {
    for (const key of ["guide", "career", "contact", "kurumsal", "hibe", "about", "legal"] as const) {
      expect([...`${PAGE_SEO[key].title} · yetkin.ai`].length, key).toBeLessThanOrEqual(60);
    }
  });

  it("robots allow listesi sitemap statik yollarıyla aynı SSOT'tur; sığınaklar disallow", async () => {
    const { default: robots } = await import("@/app/robots");
    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules[0] : rules;
    expect(SITEMAP_STATIC_PATHS).toEqual([
      // Kök marka iniş sayfası (P1 tedavi): 308 kilidi kalktı, index:true.
      "/",
      "/rehber",
      "/career",
      "/tezgah",
      "/fiyatlandirma",
      "/e-ticaret",
      // YetkinHibe kamu odası (`app/(public)/hibe`) — site haritası kaydı.
      "/hibe",
      "/kurumsal",
      "/vize",
      "/sozluk",
      "/tetkik",
      "/pazaryeri-kar-hesaplama",
      "/sanal-pos-komisyon-hesaplama",
      "/kargo-desi-hesaplama",
      // Faz 2 (SEO P2): footer'dan bağımsız açık kayıt.
      "/hakkimizda",
      "/iletisim",
    ]);
    expect(SITEMAP_STATIC_PATHS).toContain("/");
    expect(rule?.userAgent).toEqual(["*"]);
    expect(rule?.allow).toEqual(expect.arrayContaining([...SITEMAP_STATIC_PATHS, "/legal"]));
    expect(rule?.allow).toEqual(expect.arrayContaining(["/career", "/vize"]));
    expect(rule?.allow).toEqual(Array.from(new Set(rule?.allow ?? [])));
    expect(rule?.allow ?? []).not.toContain("/legal/gizlilik");
    expect(rule?.disallow).not.toContain("/academy");
    expect(rule?.disallow).not.toContain("/dashboard");
    expect(rule?.disallow).toEqual(expect.arrayContaining([...ROBOTS_DISALLOW_PATHS]));
    expect(rule?.disallow).toEqual(expect.arrayContaining([...ROBOTS_DISALLOW_AUTH_REDIRECTS]));
    expect(isRobotsDisallowedPath("/career")).toBe(false);
    expect(isRobotsDisallowedPath("/kariyer")).toBe(false);
    expect(isRobotsDisallowedPath("/genel-bakis")).toBe(false);
    expect(isRobotsDisallowedPath("/dashboard")).toBe(false);
    expect(isRobotsDisallowedPath("/dashboard/ek")).toBe(false);
    expect(isRobotsDisallowedPath("/academy/01_office_ai/oyna")).toBe(false);
    expect(isRobotsDisallowedPath("/academy/01_office_ai")).toBe(false);
    expect(isRobotsDisallowedPath("/academy/dogrula/hash")).toBe(false);
    expect(isRobotsDisallowedPath("/freelancer")).toBe(false);
    expect(isRobotsDisallowedPath("/profil")).toBe(true);
    expect(isRobotsDisallowedPath("/profile")).toBe(true);
    // E-ticaret kokpiti robots'ta kapalı; kamu vitrini `/e-ticaret` açık kalır.
    expect(isRobotsDisallowedPath("/panel/e-ticaret")).toBe(true);
    expect(isRobotsDisallowedPath("/magazam/yeni")).toBe(true);
    expect(isRobotsDisallowedPath("/e-ticaret")).toBe(false);
    // Kurumsal İK kokpiti robots'ta kapalı; kamu vitrini `/kurumsal` açık kalır.
    expect(isRobotsDisallowedPath("/kurumsal/ilanlar")).toBe(true);
    expect(isRobotsDisallowedPath("/kurumsal")).toBe(false);
    expect(rule?.disallow).toEqual(
      expect.arrayContaining(["/login", "/api/"]),
    );
    expect(ROBOTS_DISALLOW_PATHS).not.toContain("/academy");
    expect(ROBOTS_DISALLOW_PATHS).not.toContain("/academy/*/oyna");
    expect(ROBOTS_DISALLOW_PATHS).not.toContain("/academy/*/cikis-paketi");
    expect(ROBOTS_DISALLOW_PATHS).not.toContain("/academy/certificates");
    expect(ROBOTS_DISALLOW_PATHS).not.toContain("/freelancer");
    expect(ROBOTS_DISALLOW_AUTH_REDIRECTS).not.toContain("/kariyer");
    expect(ROBOTS_DISALLOW_AUTH_REDIRECTS).not.toContain("/genel-bakis");
    expect(rule?.disallow ?? []).not.toContain("/academy/*/oyna");
    expect(rule?.disallow ?? []).not.toContain("/academy/*/cikis-paketi");
    expect(ROBOTS_ALLOW_COURSE_PATHS).toEqual([]);
    for (const coursePath of [
      "/academy/01_office_ai",
      "/academy/01_office_ai_ileri",
      "/academy/02_ecommerce_ai",
      "/academy/03_social_media_ai",
      "/academy/04_chatbot_nocode",
      "/academy/05_prompt_practice",
    ]) {
      expect(rule?.allow ?? []).not.toContain(coursePath);
    }
    expect(isRobotsDisallowedPath("/academy/02_ecommerce_ai")).toBe(false);
    expect(isRobotsDisallowedPath("/academy/01_office_ai_ileri")).toBe(false);
    expect(isRobotsDisallowedPath("/academy/01_office_ai_ileri/oyna")).toBe(false);
    expect(isRobotsDisallowedPath("/junior")).toBe(true);
    expect(isRobotsDisallowedPath("/junior/ders/jr_06_mat-1")).toBe(true);
    expect(isRobotsDisallowedPath("/junior/checkout")).toBe(true);
    expect(ROBOTS_DISALLOW_PATHS).toContain("/junior");
    expect(ROBOTS_DISALLOW_PATHS).toContain("/junior/checkout");
    expect(ROBOTS_DISALLOW_PATHS).toContain("/admin");
    expect(isRobotsDisallowedPath("/admin/ops")).toBe(true);
    expect(isRobotsDisallowedPath("/rehber")).toBe(false);
    expect(SITEMAP_STATIC_PATHS).not.toContain("/admin");
    expect(SITEMAP_STATIC_PATHS).not.toContain("/kariyer");
    expect(ROBOTS_DISALLOW_PATHS).not.toContain("/dashboard");
    expect(readSrc("app/dashboard/page.tsx")).toContain("robots: { index: false, follow: false }");
  });
});

describe("Junior SEO — 6. sınıf başlık, schema ve kapak", () => {
  it("ders başlığı şablonu tam dizgiyi basar ve kanonik adres mutlaktır", () => {
    const title = juniorLessonSeoTitle("Üslü ifadede taban ve üs", "Matematik");
    expect(title).toBe("Üslü ifadede taban ve üs - 6. Sınıf Matematik | yetkin.ai Junior");
    expect(JUNIOR_TITLE_TEMPLATE).toBe(`%s | ${JUNIOR_SEO_BRAND}`);
    expect(PAGE_SEO.junior.description.length).toBeLessThanOrEqual(JUNIOR_DESCRIPTION_MAX);
    const meta = pageMetadata({
      title,
      description: juniorSeoDescription(
        "Üslü ifade, aynı doğal sayının üst üste çarpımıdır. Taban çarpılan sayıdır.",
      ),
      path: "/junior/ders/jr_06_mat-1",
      keywords: [...PAGE_SEO.junior.keywords],
      image: "/media/junior/covers/jr_06_mat-1.jpg",
    });
    expect(meta.title).toEqual({ absolute: title });
    expect(meta.alternates).toMatchObject({
      canonical: "https://yetkin.ai/junior/ders/jr_06_mat-1",
    });
    expect(meta.openGraph).toMatchObject({
      locale: "tr_TR",
      url: "https://yetkin.ai/junior/ders/jr_06_mat-1",
      title,
      images: [{ url: "/media/junior/covers/jr_06_mat-1.jpg", alt: title }],
    });
    expect(meta.keywords).toEqual([...PAGE_SEO.junior.keywords]);
  });

  it("Junior ders sayfaları arama dizinine kapalıdır", () => {
    const free = juniorLessonPageMetadata(JUNIOR_FREE_LESSON_KEY);
    expect(free.title).toEqual({
      absolute: "Çarpanlar, Katlar ve Bölünebilme - 6. Sınıf Matematik | yetkin.ai Junior",
    });
    expect(free.robots).toEqual({ index: false, follow: false });
    // V2 Halka 6 Paket B — Junior kanoniği alt alan köküne bağlanır.
    expect(free.alternates).toMatchObject({
      canonical: `https://junior.yetkin.ai/junior/ders/${JUNIOR_FREE_LESSON_KEY}`,
    });
    expect(free.openGraph).toMatchObject({
      url: `https://junior.yetkin.ai/junior/ders/${JUNIOR_FREE_LESSON_KEY}`,
    });
    const unknown = juniorLessonPageMetadata("jr_06_mat-99");
    expect(unknown.robots).toEqual({ index: false, follow: false });
    expect(juniorPublicLessonJsonLd("jr_06_mat-99")).toBeNull();
    const locked = juniorLessonPageMetadata("jr_06_mat-2");
    expect(locked.robots).toEqual({ index: false, follow: false });
    expect(locked).not.toHaveProperty("alternates");
    const lessonLd = juniorPublicLessonJsonLd(JUNIOR_FREE_LESSON_KEY);
    expect(lessonLd?.["@graph"].map((node) => node["@type"])).toEqual(["Course"]);
    expect(juniorPublicLessonJsonLd("jr_06_mat-2")).toBeNull();
    const landing = juniorLandingJsonLd();
    expect(landing["@graph"].map((node) => node["@type"])).toEqual(["Course"]);
    const course = juniorOnlineCourseJsonLd({
      name: "Üslü ifadede taban ve üs",
      description: "Üslü ifade, aynı doğal sayının üst üste çarpımıdır.",
      path: "/junior/ders/jr_06_mat-1",
      subject: "Matematik",
      isAccessibleForFree: true,
    });
    expect(course.educationalLevel).toBe("6. Sınıf");
    expect(course.isAccessibleForFree).toBe(true);
    expect(course.hasCourseInstance).toMatchObject({
      courseMode: "Online",
      offers: { price: "0", priceCurrency: "TRY" },
    });
    const layout = readSrc("app/junior/layout.tsx");
    expect(layout).toContain("JUNIOR_TITLE_TEMPLATE");
    expect(layout).toContain("redirectUnlessJuniorVisible");
    expect(layout).not.toContain("alternates:");
    expect(layout).toContain("index: false");
    expect(readSrc("app/junior/page.tsx")).toContain("pageMetadata");
    expect(readSrc("app/junior/page.tsx")).toContain("juniorLandingJsonLd");
    expect(readSrc("app/junior/ders/[lessonKey]/page.tsx")).toContain("generateMetadata");
    expect(readSrc("app/junior/checkout/page.tsx")).toContain("index: false");
    expect(readSrc("app/layout.tsx")).not.toContain("keywords");
    expect(readSrc("components/junior/lesson-covers.tsx")).toContain("juniorCoverAlt");
    expect(readSrc("components/junior/lesson-covers.tsx")).toContain("juniorCoverSrc");
    expect(readSrc("components/junior/lesson-covers.tsx")).not.toContain('alt=""');
    expect(readSrc("components/junior/lesson-covers.tsx")).toContain("onError");
    expect(readSrc("components/junior/lesson-covers.tsx")).toContain("juniorCoverDecodeFailed");
    expect(readSrc("components/junior/lesson-covers.tsx")).toContain("FallbackLessonCover");
    expect(juniorCoverAlt({ title: "Üslü ifadede taban ve üs", subject: "Matematik", grade: 6 })).toBe(
      "Üslü ifadede taban ve üs - 6. Sınıf Matematik",
    );
    const freeKeys = juniorFreeLessonKeys();
    expect(freeKeys).toContain(JUNIOR_FREE_LESSON_KEY);
    expect(freeKeys).toContain("jr_06_mat-1");
    expect(freeKeys).not.toContain("jr_06_mat-2");
    const openers = JUNIOR_PILOT_SLUGS.map((slug) =>
      slug === "jr_06_ing_main" ? "jr_06_ing_main-20" : `${slug}-1`,
    );
    for (const slug of JUNIOR_ELECTIVE_SLUGS) {
      // Her seçmeli kartta yalnız 1. konu ücretsiz; 2. konu pakete kalır.
      expect(freeKeys).toContain(`${slug}-1`);
      expect(freeKeys).not.toContain(`${slug}-2`);
    }
    expect(freeKeys).toContain("jr_06_ing_main-20");
    expect(freeKeys).not.toContain("jr_06_ing_main-1");
    expect(JUNIOR_FREE_LESSON_KEY).toBe("jr_06_mat-1");
    expect(freeKeys).not.toContain("jr_06_mat-4");
    expect([...freeKeys].sort()).toEqual(
      [
        ...new Set([
          ...openers.filter((key) => key !== "jr_06_mat-1"),
          JUNIOR_FREE_LESSON_KEY,
          ...JUNIOR_ELECTIVE_PUBLIC_OPENERS,
        ]),
      ].sort(),
    );
    expect(readSrc("app/sitemap.ts")).not.toContain("@/lib/junior/catalog");
  });
});

describe("Aşama 3 SEO — JSON-LD yapısal veri", () => {
  it("Organization legalName sicil unvanını taşır; ana sayfa görünür DOM künye basmaz ve JSON-LD açık adres/VKN taşımaz", () => {
    expect(readSrc("lib/copy/json-ld.ts")).toContain("legalName: LEGAL_ENTITY.tradeName");
    const org = organizationJsonLd();
    expect(org.legalName).toBe(LEGAL_ENTITY.tradeName);
    expect(org.address).toBeUndefined();
    expect(org.taxID).toBeUndefined();
    expect(PAGE_SEO.home.description).toBe(
      "Trendyol, Hepsiburada, Amazon TR ve N11 sipariş ve stoğunu tek panelde yönet; komisyon, kargo ve indirim sonrası gerçek kârını gör.",
    );
    expect(readSrc("app/(public)/page.tsx")).not.toContain("Yapınet");
    expect(readSrc("app/(public)/page.tsx")).not.toContain(LEGAL_ENTITY.vkn);
    expect(readSrc("app/(public)/page.tsx")).not.toContain(LEGAL_ENTITY.mersis);
    expect(readSrc("components/legal/legal-site-footer.tsx")).not.toContain("LEGAL_ENTITY");
    expect(readSrc("components/legal/legal-colophon-strip.tsx")).not.toContain("LEGAL_ENTITY.");
    expect(readSrc("components/legal/legal-section-articles.tsx")).toContain("data-nosnippet");
    expect(readSrc("app/(public)/iletisim/page.tsx")).toContain("data-nosnippet");
    expect(readSrc("app/(public)/hakkimizda/page.tsx")).toContain("data-nosnippet");
    expect(readSrc("app/(public)/legal/page.tsx")).toContain("index: false, follow: true");
    expect(readSrc("app/(public)/legal/[slug]/page.tsx")).toContain("index: false, follow: true");
  });

  it("kök layout Organization ve WebSite grafiğini basar", () => {
    const layout = readSrc("app/layout.tsx");
    expect(layout).toContain("JsonLd");
    expect(layout).toContain("siteGraphJsonLd");
    expect(canonicalUrl("/icon.svg")).toBe("https://yetkin.ai/icon.svg");
    expect(canonicalUrl("/")).toBe("https://yetkin.ai/");

    const graph = siteGraphJsonLd();
    expect(graph["@context"]).toBe("https://schema.org");
    const org = graph["@graph"].find((node) => node["@type"] === "Organization");
    const site = graph["@graph"].find((node) => node["@type"] === "WebSite");
    expect(org).toMatchObject({
      "@id": ORGANIZATION_ID,
      name: YETKIN_BRAND,
      legalName: LEGAL_ENTITY.tradeName,
      url: CANONICAL_SITE_ORIGIN,
      email: LEGAL_ENTITY.supportEmail,
    });
    expect(org?.logo).toEqual({
      "@type": "ImageObject",
      url: canonicalUrl(ORGANIZATION_LOGO_PATH),
    });
    expect(ORGANIZATION_SAME_AS).toEqual([LEGAL_WHATSAPP_HREF]);
    expect(org?.sameAs).toEqual([LEGAL_WHATSAPP_HREF]);
    expect(site).toMatchObject({
      "@id": WEBSITE_ID,
      name: YETKIN_BRAND,
      url: "https://yetkin.ai/",
    });
    expect(site?.potentialAction).toBeUndefined();
    expect(readSrc("lib/copy/json-ld.ts")).not.toContain("SearchAction");
    expect(readSrc("lib/copy/json-ld.ts")).not.toContain("academy?q=");
  });

  it("kurs Course ve BreadcrumbList giyen sayfa arşivde; canlı şema yalnız kök graf", () => {
    // Yorum satırı eski adı anabilir; canlı export yüzeyi denetlenir.
    expect("courseJsonLd" in jsonLdExports).toBe(false);
    const crumbs = legalSectionBreadcrumbs({ slug: "gizlilik", title: "Gizlilik Politikası" });
    expect(crumbs.map((row) => row.path)).toEqual(["/", "/legal", "/legal/gizlilik"]);
  });

  it("yasal derinlik sayfası BreadcrumbList giyer; script kaçışı kapanır", () => {
    const slug = readSrc("app/(public)/legal/[slug]/page.tsx");
    expect(slug).toContain("legalSectionBreadcrumbs");
    expect(slug).toContain("breadcrumbListJsonLd");
    const jsonLdSource = readSrc("lib/copy/json-ld.ts");
    expect(readSrc("components/seo/json-ld.tsx")).toContain("application/ld+json");
    expect(readSrc("components/seo/json-ld.tsx")).toContain("serializeJsonLd");
    // `</script>` kırılması ve Cloudflare e-posta gizleme çakışması kapanır.
    expect(jsonLdSource).toContain(".replace(/</g, \"\\\\u003c\")");
    expect(jsonLdSource).toContain("\\\\u0040");
    const crumbs = legalSectionBreadcrumbs({
      slug: "gizlilik",
      title: "Gizlilik Politikası ve KVKK Aydınlatma Metni",
    });
    expect(crumbs.map((row) => row.path)).toEqual(["/", "/legal", "/legal/gizlilik"]);
    expect(crumbs[1]?.name).toBe(LEGAL_PAGE_TITLE);
    const document = jsonLdDocument([breadcrumbListJsonLd(crumbs)]);
    expect(document["@graph"][0]?.["@type"]).toBe("BreadcrumbList");
  });

  it("FAQPage JSON-LD görünür LandingFaq içeriğine bağlanır; hedef sayfalar tek şema basar", () => {
    const component = readSrc("components/seo/landing-faq.tsx");
    const home = readSrc("app/(public)/page.tsx");
    const career = readSrc("app/career/page.tsx");
    const publicCareer = readSrc("components/career/public-career-panel.tsx");
    const vize = readSrc("app/(public)/vize/page.tsx");
    const rehber = readSrc("app/(public)/rehber/page.tsx");
    const rehberArticle = readSrc("app/(public)/rehber/[slug]/page.tsx");
    const junior = readSrc("app/junior/page.tsx");
    const hibe = readSrc("app/(public)/hibe/page.tsx");
    const vitrin = readSrc("app/(public)/career/vitrin/page.tsx");
    expect(component).toContain("faqPageJsonLd(items)");
    expect(component).toContain("jsonLdDocument");
    expect(component).toContain("includeJsonLd = false");
    for (const source of [home, career, publicCareer, vize, rehber, rehberArticle]) {
      expect(source).toContain("includeJsonLd");
      expect(source).not.toContain("faqPageJsonLd");
    }
    expect(junior).not.toContain("includeJsonLd");
    expect(hibe).not.toContain("faqPageJsonLd");
    expect(vitrin).not.toContain("faqPageJsonLd");
    expect(home).toContain("HOME_LANDING_FAQ");
    expect(home).toContain("LandingFaq");
    expect(career).toContain("CAREER_LANDING_FAQ");
    expect(publicCareer).toContain("CAREER_LANDING_FAQ");
    expect(vize).toContain("VIZE_LANDING_FAQ");
    expect(rehber).toContain("GUIDE_FAQ");
    expect(hibe).toContain("FAQ.map");
    expect(vitrin).toContain("DIRECTORY_FAQ.map");
    const faq = faqPageJsonLd(HOME_LANDING_FAQ);
    expect(faq["@type"]).toBe("FAQPage");
    expect(faq.mainEntity).toHaveLength(HOME_LANDING_FAQ.length);
    expect((faq.mainEntity as Array<{ name: string }>)[0]?.name).toBe(HOME_LANDING_FAQ[0]?.question);
    const list = itemListJsonLd({
      name: ACADEMY_SEN.catalog.boardTitle,
      path: "/academy",
      items: [{ name: "Ofis", path: "/academy/01_office_ai" }],
    });
    expect(list).toMatchObject({
      "@type": "ItemList",
      numberOfItems: 1,
      url: "https://yetkin.ai/academy",
    });
  });
});

describe("Aşama 4 SEM — Kalite Puanı anahtar kelime ve dönüşüm kancası", () => {
  function haystack(parts: readonly string[]): string {
    return parts.join("\n").toLocaleLowerCase("tr");
  }

  it("hedef anahtar kelimeler H1/H2, gövde, meta ve FAQ’da durur", () => {
    expect(PAGE_SEO.home.title).toBe(PUBLIC_SEN.home.title);
    expect(PAGE_SEO.career.title.toLocaleLowerCase("tr")).toContain("kariyer");
    expect(PAGE_SEO.career.title.toLocaleLowerCase("tr")).toContain("yetkincv");
    // Kapalı Akademi meta girdisi silindi (SEO Tedavi P0): basan sayfa yok.
    expect("academy" in PAGE_SEO).toBe(false);
    expect(CAREER_SEN.eyebrow.toLocaleLowerCase("tr")).toBe("kariyer");
    expect(CAREER_SEN.title.toLocaleLowerCase("tr")).toBe("kariyer");
    expect(CAREER_SEN.description.toLocaleLowerCase("tr")).toContain("yetkincv");
    expect(PUBLIC_SEN.home.chainTitle.toLocaleLowerCase("tr")).toContain("ücretsiz dene");
    expect(PUBLIC_SEN.home.chainTitle.toLocaleLowerCase("tr")).toContain("paket seç");
    expect(readSrc("app/(public)/page.tsx")).toContain("<h2");
    expect(readSrc("app/(public)/page.tsx")).toContain("home-chain-heading");
    expect(readSrc("app/(public)/page.tsx")).toContain("home-tracks-heading");
    expect(PAGE_SEO.career.image).toBe("/career/opengraph-image");
    expect(pageMetadata(PAGE_SEO.career).openGraph).toMatchObject({
      title: PAGE_SEO.career.title,
      description: PAGE_SEO.career.description,
    });

    const homeText = haystack([
      PUBLIC_SEN.home.title,
      PUBLIC_SEN.home.description,
      PUBLIC_SEN.home.chainTitle,
      ...PUBLIC_SEN.home.chain.flatMap((step) => [step.title, step.body]),
      PUBLIC_SEN.home.tracksTitle,
      ...PUBLIC_SEN.home.tracks.flatMap((track) => [track.title, track.body]),
      PUBLIC_SEN.home.productsKicker,
      PUBLIC_SEN.home.productsTitle,
      ...PUBLIC_SEN.home.products.flatMap((item) => [item.title, item.body]),
      PAGE_SEO.home.title,
      PAGE_SEO.home.description,
      ...HOME_LANDING_FAQ.flatMap((row) => [row.question, row.answer]),
    ]);
    const careerText = haystack([
      CAREER_SEN.title,
      CAREER_SEN.description,
      PAGE_SEO.career.title,
      PAGE_SEO.career.description,
      CAREER_SEN.publicPage.landingTitle,
      CAREER_SEN.publicPage.landingLead,
      PAGE_SEO.publicTalent.title,
      PAGE_SEO.publicTalent.description,
      ...CAREER_LANDING_FAQ.flatMap((row) => [row.question, row.answer]),
      ...VIZE_LANDING_FAQ.flatMap((row) => [row.question, row.answer]),
    ]);
    // Kök layout aktif ürün niyetlerini taşır; kapalı Akademi niyeti köke sızmaz.
    expect(SEM_LANDING_KEYWORDS).toEqual([
      "akıllı iş araçları",
      "kobi iş paneli",
      "e-ticaret yönetim paneli",
      "kosgeb hibe bulucu",
      "teklif ve ürün metni",
      "aday değerlendirme testi",
    ]);
    expect(readSrc("app/layout.tsx")).not.toContain("SEM_LANDING_KEYWORDS");
    expect(readSrc("app/layout.tsx")).not.toContain("OFFICE_AI_SEM_KEYWORDS");
    expect(homeText).toContain("akıllı iş araçları");
    expect(homeText).toContain("tezgâh");
    expect(homeText).toContain("teklif ve ürün metni");
    expect(homeText).toContain("e-ticaret");
    expect(homeText).not.toContain("beş modül");
    expect(homeText).not.toContain("işletim sistemi");
    expect(homeText).not.toContain("e-ticaret os");
    expect(homeText).not.toContain("online kurs");
    expect(careerText).toContain("yetkincv");
    expect(careerText).toContain("doğrulanabilir");
    // Sadeleştirme turu: kullanıcıya giden etiket "Belge doğrulama kodu" oldu.
    // Kriptografi terimi kamu metninden çıktı; teknik ad yalnız kod içinde kalır.
    expect(careerText).not.toContain("sha-256");
    expect(CAREER_SEN.hashLabel.toLocaleLowerCase("tr")).not.toContain("sha-256");
    expect(CAREER_SEN.hashLabel).toBe("Belge doğrulama kodu");
    // Kapalı Akademi niyetleri kök keywords listesine sızmaz.
    expect(SEM_LANDING_KEYWORDS).not.toContain("yapay zeka eğitimi");
    expect(SEM_LANDING_KEYWORDS).not.toContain("online kurs");
    expect(SEM_LANDING_KEYWORDS).not.toContain("excel yapay zeka eğitimi");
  });

  it("Purchase/Register dönüşüm kancası birinci taraftır; komut dosyası yüklenmez", () => {
    // 4.4 (Tedavi): huni olayları eklendi. `purchase` vardı ama "nerede kaybettik"
    // bilinmiyordu; dört yeni olay o boşluğu kapatıyor.
    expect(SEM_CONVERSION_NAMES).toEqual({
      purchase: "purchase",
      register: "sign_up",
      form: "generate_lead",
      tezgahFirstOutput: "tezgah_first_output",
      tezgahQuotaWall: "tezgah_quota_wall",
      pricingView: "pricing_view",
      pricingCtaClick: "pricing_cta_click",
      freeToolResult: "free_tool_result",
      leadSubmit: "lead_submit",
      signUpPending: "sign_up_pending",
      tezgahGuestFirstOutput: "tezgah_guest_first_output",
      commerceCtaClick: "commerce_cta_click",
      pilotCtaClick: "pilot_cta_click",
      whatsappClick: "whatsapp_click",
    });
    expect(SEM_CONVERSION_EVENT).toBe("yetkin:conversion");
    expect(readSrc("archived/academy/components/purchase-button.tsx")).toContain("trackPurchase(");
    expect(readSrc("archived/academy/components/purchase-button.tsx")).not.toContain('emitSemConversion("purchase"');
    expect(readSrc("components/auth/register-form.tsx")).toContain('emitSemConversion("register")');
    expect(readSrc("lib/kernel/sem/conversion.ts")).not.toContain("dataLayer.push");
    expect(readSrc("app/api/academy/courses/[id]/purchase/route.ts")).toContain('event: "sem.conversion"');
    expect(readSrc("app/api/(kernel)/auth/register/route.ts")).toContain('event: "sem.conversion"');
    expect(readSrc("lib/kernel/sem/conversion.ts")).not.toContain("gtag.js");
    expect(readSrc("lib/kernel/sem/conversion.ts")).not.toContain("googletagmanager");
    expect(readSrc("lib/kernel/security/edge-guard.ts")).not.toContain("google-analytics");
    expect(readSrc("lib/kernel/security/edge-guard.ts")).not.toContain("googletagmanager");
  });
});

describe("SEO Tedavi (P0) — ölü kurs yüzeyi kapandı", () => {
  it("kurs SEO sabitleri, JSON-LD halkası ve ilişkili SSS kaldırıldı", async () => {
    // Modül export yüzeyi denetlenir: yorum satırı kalan adı taşıyabilir ama API taşımaz.
    const seoModule = await import("@/lib/copy/seo");
    for (const needle of [
      "OFFICE_AI_SEO",
      "OFFICE_AI_ILERI_SEO",
      "ECOMMERCE_AI_SEO",
      "SOCIAL_MEDIA_AI_SEO",
      "CHATBOT_NOCODE_SEO",
      "PROMPT_PRACTICE_SEO",
      "academyCourseSeoOverride",
      "OFFICE_AI_LESSON_TEASERS",
      "ECOMMERCE_AI_PUBLIC_PATH",
    ]) {
      expect(needle in seoModule, needle).toBe(false);
    }
    const jsonLdModule = await import("@/lib/copy/json-ld");
    for (const needle of [
      "courseJsonLd",
      "educationalOccupationalProgramJsonLd",
      "academyCourseBreadcrumbs",
    ]) {
      expect(needle in jsonLdModule, needle).toBe(false);
    }
    // `/academy` meta girdisi yok: diskte sayfa yok, kenar 410.
    expect("academy" in PAGE_SEO).toBe(false);
    expect("academyAdvanced" in PAGE_SEO).toBe(false);
    expect("academyVerify" in PAGE_SEO).toBe(false);
  });

  it("kalan canlı şema: Organization, ItemList, Article, Junior Course", () => {
    // Doğrudan çağrılabilirlik (metin arama değil, canlı export).
    for (const live of [
      organizationJsonLd,
      itemListJsonLd,
      breadcrumbListJsonLd,
      legalSectionBreadcrumbs,
      jsonLdDocument,
      siteGraphJsonLd,
    ]) {
      expect(typeof live).toBe("function");
    }
    const course = juniorOnlineCourseJsonLd({
      name: "Üslü ifade",
      description: "Üslü ifade tanımı.",
      path: "/junior/ders/jr_06_mat-1",
      isAccessibleForFree: true,
    });
    expect(course["@type"]).toBe("Course");
    expect(readSrc("app/(public)/sozluk/[terim]/page.tsx")).toContain("guideArticleJsonLd");
    expect(readSrc("app/(public)/rehber/[slug]/page.tsx")).toContain("guideArticleJsonLd");
    expect(readSrc("app/junior/page.tsx")).toContain("juniorLandingJsonLd");
  });

  it("sertifika sicil sayfası noindex+follow; oynatıcı noindex giyer", () => {
    const meta = academyVerifyShareMetadata({
      hash: "b".repeat(64),
      title: "Ofis · Sertifika doğrula",
      description: "SHA-256 sicil bütünlük kaydı.",
    });
    expect(meta.robots).toEqual({ index: false, follow: true });
    const player = readSrc("archived/academy/app/[slug]/oyna/page.tsx");
    expect(player).toContain("index: false");
    expect(player).toContain("generateMetadata");
    expect(player).toContain("/oyna");
    const exitKit = readSrc("archived/academy/app/[slug]/cikis-paketi/page.tsx");
    expect(exitKit).toContain("index: false");
    expect(exitKit).toContain("generateMetadata");
    expect(exitKit).toContain("/cikis-paketi");
    expect(exitKit).toContain("OfficeAiExitKit");
    expect(exitKit).toContain("requirePageSession");
  });

  it("vize derinliği: bulunamayan kart noindex+follow döner (soft-404 kapanır)", () => {
    const vize = readSrc("app/(public)/vize/[id]/page.tsx");
    expect(vize).toContain("MISSING_CARD_ROBOTS");
    expect(vize).toContain("index: false");
    expect(vize).toContain("follow: true");
    // Bulunan kart dalı robots taşımaz; indeks açık kalır.
    expect(vize).toContain("robots: MISSING_CARD_ROBOTS");
  });
});

describe("SEO-04 tedavi yüzeyi", () => {
  it("Article şeması sabit tarih yerine içerik saatinden gün üretir", () => {
    const article = guideArticleJsonLd({
      headline: "Test rehberi",
      description: "Test açıklaması.",
      path: "/rehber/prompt-yazma",
      copySource: "guides",
    });
    expect(article.datePublished).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect(article.datePublished).not.toBe("2026-11-04");
    expect(article.dateModified).toBe(article.datePublished);
    expect(readSrc("app/(public)/rehber/[slug]/page.tsx")).toContain('copySource: "guides"');
    expect(readSrc("app/(public)/sozluk/[terim]/page.tsx")).toContain('copySource: "glossary"');
  });

  it("Product kimliği tek fragmenttir; ölü priceSpecification basılmaz", () => {
    const source = readSrc("lib/copy/json-ld.ts");
    expect(source).toContain('"@id": url');
    expect(source).not.toContain("#product");
    expect(source).not.toContain("priceSpecification:");
    expect(readSrc("app/(public)/e-ticaret/page.tsx")).toContain("commerce-${unit}");
  });

  it("hesaplayıcı H1 başlıkları arama niyetini taşır ve sonuçlar çapraz bağlanır", () => {
    expect(readSrc("app/(public)/pazaryeri-kar-hesaplama/page.tsx")).toContain(
      'title="Pazaryeri kâr hesaplama"',
    );
    expect(readSrc("app/(public)/sanal-pos-komisyon-hesaplama/page.tsx")).toContain(
      'title="Sanal POS komisyon hesaplama"',
    );
    expect(readSrc("app/(public)/kargo-desi-hesaplama/page.tsx")).toContain(
      'title="Kargo desi hesaplama"',
    );
    for (const file of [
      "components/commerce/marketplace-profit-audit-form.tsx",
      "components/commerce/pos-fee-audit-form.tsx",
      "components/commerce/desi-shipping-audit-form.tsx",
    ]) {
      expect(readSrc(file)).toContain("CalculatorCrossLinks");
    }
    const links = readSrc("components/commerce/calculator-cross-links.tsx");
    expect(links).toContain("/pazaryeri-kar-hesaplama");
    expect(links).toContain("/sanal-pos-komisyon-hesaplama");
    expect(links).toContain("/kargo-desi-hesaplama");
  });

  it("özel ürün köprüsü olmayan sekiz rehber doğal Tezgâh hedefine bağlanır", () => {
    const expected = {
      "kobi-whatsapp-chatbot": "Chatbot metnini Tezgâh’ta üret",
      "freelancer-teklif": "Teklif metnini Tezgâh’ta üret",
      "instagram-reklam-metni": "Reklam metnini Tezgâh’ta üret",
      "google-reklam-metni": "Reklam metnini Tezgâh’ta üret",
      "prompt-yazma": "Tezgâh üretim araçlarını aç",
      "excel-yapay-zeka": "Özet üretimini Tezgâh’ta dene",
      "musteri-hizmetleri-botu": "Bot metnini Tezgâh’ta üret",
      "sosyal-medya-icerik-plani": "İçerik kancasını Tezgâh’ta üret",
    } as const;
    for (const [slug, label] of Object.entries(expected)) {
      expect(PUBLIC_GUIDES.some((guide) => guide.slug === slug), slug).toBe(true);
      expect(guideRelatedProduct(slug), slug).toEqual({ href: "/tezgah", label });
    }
  });

  it("ilan liste ve detay metadata'sı kök OG görselini taşır", () => {
    expect(readSrc("app/(public)/ilan/page.tsx")).toContain("image: DEFAULT_OG_IMAGE");
    expect(readSrc("app/(public)/ilan/[slug]/page.tsx")).toContain("image: DEFAULT_OG_IMAGE");
  });
});
