import type { NextConfig } from "next";
import { edgeSecurityHeaderEntriesForPath } from "./lib/kernel/security/edge-security-headers";

/**
 * yetkin_muze müze klasörü build, webpack ve izleme kapsamı dışındadır (OPS; Anayasa maddesi değildir).
 * Git ve indeks: kök `.gitignore` + `.cursorindexingignore`.
 * apps/** (tek native istemci `apps/rail-is`) Pragmatik Monolit fonksiyon izinden dışarıdadır.
 * Aynı `/api/v1` hop sicilini tüketen ikinci süreçtir; ayrı deploy değildir.
 * `publishFrozenUntilFaz1Close` kapalıdır. CI binary basmaz.
 * İnce alias seti anayasa §2.1 — donmuş oda (`/yetkinx`, `/yetkinilan`, `/market`, `/corporate`)
 * canlı yola rewrite edilmez; kenar 410. KAPAT oda yönlendirmesi yazılmaz.
 * §2.5 `/kayit` CEO tedavi kilidi ile ince alias'tır (`/giris` çifti).
 */
/** Kamu statik gövde (medya, ikon, cinema) — Pingdom Expires / Cache-Control.
 * HTML’e basılmaz. `/_next/static` ve `/_next/image` Next/Vercel immutable
 * varsayılanına bırakılır; manuel Cache-Control dev uyarısı üretir. */
const IMMUTABLE_STATIC_CACHE = {
  key: "Cache-Control",
  value: "public, max-age=31536000, immutable",
} as const;

/**
 * Prisma WASM + pg, `includes["*"]` ile Node function izinde kalır.
 * Kamu HTML (`/`, `/login`, `/legal`, …) `db` import etmez; kod yolu TTFB kazancıdır.
 * Per-route exclude motoru (`generated/prisma`, `@prisma`) silmişti (boş 500).
 * Medya globs o yollara dokunmaz. Ses, ham video ve sinema JPG statik CDN’dedir;
 * `_middleware` sıkıştırılmamış tavanı 250 MB.
 * Mühür anlığı bayt değildir; satış kapısı onu fonksiyon paketinde okur.
 */
const MEDIA_FUNCTION_TRACE_EXCLUDES = [
  "./media-bake/**/*",
  "./.tmp/**/*",
  "./temp/**/*",
  "./tmp/**/*",
  "./public/media/**/*",
  "./public/academy/cinema/**/*",
] as const;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  transpilePackages: ["@yetkin/kernel", "@yetkin/junior-content"],
  // Vercel kenarı Accept-Encoding ile Brotli (br) sonra Gzip müzakere eder.
  // `compress: true` `next start` / öz-barındırma gzip mühürüdür; kapatılmaz.
  // Content-Encoding elle basılmaz — çift sıkıştırma bozar; Pingdom yalnız gzip
  // arar, br yanıtını F (0) yazar (yanlış negatif).
  // TTFB kökeni `vercel.json` `regions: ["fra1"]` (Node). Next 16.3 `preferredRegion`
  // Edge'e bağlıdır ve yok sayılır; kök layout'a yazılmaz.
  compress: true,
  poweredByHeader: false,
  // Sol ray altını kapatan N / Route / Turbopack geliştirici kutusu kapalıdır.
  devIndicators: false,
  // Dev sunucusu localhost iken 127.0.0.1 (Playwright, canlı tur) HMR/chunk CORS'unu kesmesin.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  outputFileTracingExcludes: {
    "*": [
      "yetkin_muze/**",
      "apps/**",
      "archived/**",
      "lib/studio/**",
      "lib/devlabs/**",
      "lib/kurumsal/**",
      "lib/hibe/**",
      "lib/arena/**",
      "lib/pazaryeri/**",
      "lib/social/**",
      ...MEDIA_FUNCTION_TRACE_EXCLUDES,
    ],
    "/_middleware": [...MEDIA_FUNCTION_TRACE_EXCLUDES],
  },
  outputFileTracingIncludes: {
    "*": [
      "./node_modules/@prisma/client/runtime/**",
      "./node_modules/@prisma/adapter-pg/**",
      "./generated/prisma/**",
      // P-01: `@digabi/noto-sans` WOFF trace'ten ÇIKARILDI. Hiçbir canlı kod
      // bu fontu yüklemiyordu (yalnız `archived/lib/academy-studio/pdf-unicode-font.ts`
      // okuyordu); font yığını sistem fontlarına dayanıyor (`app/globals.css`).
      // Paket `serverExternalPackages` içinde kalır: arşiv kodu geri alınırsa
      // modül çözümü kırılmaz, ama her fonksiyonun soğuk başlangıcına 200 KB+ girmez.
      "./lib/academy/production-seal-manifest.ts",
      "./packages/junior-content/topics/**",
      "./packages/junior-content/quiz/**",
      "./packages/junior-content/calendar/**",
      "./packages/junior-content/meb/**",
    ],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75],
    minimumCacheTTL: 31536000,
  },
  serverExternalPackages: [
    "@prisma/client",
    "@prisma/adapter-pg",
    "@prisma/client-runtime-utils",
    "pg",
    "@digabi/noto-sans",
    "@google-analytics/data",
    "google-gax",
  ],
  turbopack: {
    resolveAlias: {
      "@prisma/client/runtime/query_compiler_fast_bg.postgresql.wasm":
        "./node_modules/@prisma/client/runtime/query_compiler_fast_bg.postgresql.wasm-base64.js",
      "@prisma/client/runtime/query_compiler_fast_bg.postgresql.wasm-base64.mjs":
        "./node_modules/@prisma/client/runtime/query_compiler_fast_bg.postgresql.wasm-base64.js",
      "@prisma/client/runtime/query_compiler_fast_bg.postgresql.mjs":
        "./node_modules/@prisma/client/runtime/query_compiler_fast_bg.postgresql.js",
    },
  },
  async redirects() {
    // Hedefler mutlak apextir: www + alias tek hopta kanoniğe iner.
    // www yakalayıcısı en sonda durur; öndeyse host kuralı path alias'ından önce
    // aynı path'e iner, ikinci hop alias'ı taşırdı.
    return [
      // `/kariyer`, `/profile`, `/passport` next.config'te yok: ara oda ikinci hop
      // üretirdi. Kenar tek hop basar (`AUTH_PATH_ALIASES`).
      // `/ogren` eski Akademi antresiydi. Hedef yüzey diskte yok; kenar onu
      // `FROZEN_SHELL_PAGE_ALIASES` üzerinden `frozen-410` ile keser — `/academy/*`
      // ile aynı sinyal. 301→410 zinciri Google'da kalıcı yönlendirme sinyalini ve
      // hedefi birlikte düşürür; kural yazılmaz.
      { source: "/giris", destination: "https://yetkin.ai/login", permanent: true },
      // §2.5 vatandaş çifti — CEO tedavi kilidi: 8 tavanına /kayit eklenir.
      { source: "/kayit", destination: "https://yetkin.ai/register", permanent: true },
      // Eski kamu dizini — soft RSC redirect 200 akar; hard 308 kenarda basılır.
      { source: "/uzmanlar", destination: "https://yetkin.ai/career/vitrin", permanent: true },
      // P2-1: İngilizce tahmin URL'leri 404 almasın; tek hopta kanoniğe 308 iner.
      { source: "/pricing", destination: "https://yetkin.ai/fiyatlandirma", permanent: true },
      { source: "/vize/portal", destination: "https://yetkin.ai/vize", permanent: true },
      {
        source: "/legal/gizlilik-politikasi",
        destination: "https://yetkin.ai/legal/gizlilik",
        permanent: true,
      },
      { source: "/legal/kvkk", destination: "https://yetkin.ai/legal/gizlilik", permanent: true },
      {
        source: "/legal/cerez-politikasi",
        destination: "https://yetkin.ai/legal/cerez",
        permanent: true,
      },
      { source: "/legal/iade-sartlari", destination: "https://yetkin.ai/legal/iade", permanent: true },
      {
        source: "/legal/kullanim-kosullari",
        destination: "https://yetkin.ai/legal/kullanim",
        permanent: true,
      },
      {
        source: "/legal/kullanim-sartlari",
        destination: "https://yetkin.ai/legal/kullanim",
        permanent: true,
      },
      {
        source: "/legal/kullanici-sozlesmesi",
        destination: "https://yetkin.ai/legal/kullanim",
        permanent: true,
      },
      {
        source: "/legal/mesafeli-satis-sozlesmesi",
        destination: "https://yetkin.ai/legal/mesafeli-satis",
        permanent: true,
      },
      // Eski /en önek. Site haritası bu yolları yazmaz.
      // Search Console'da kalmış 404 indeksleri tek hopta kanoniğe 301 iner.
      // `statusCode` `permanent` ile birlikte yazılmaz (Next 308 basardı).
      {
        source: "/en/legal/mesafeli-satis-sozlesmesi",
        destination: "https://yetkin.ai/legal/mesafeli-satis",
        statusCode: 301,
      },
      {
        source: "/en/legal/cerez-politikasi",
        destination: "https://yetkin.ai/legal/cerez",
        statusCode: 301,
      },
      {
        source: "/en/legal/gizlilik-politikasi",
        destination: "https://yetkin.ai/legal/gizlilik",
        statusCode: 301,
      },
      {
        source: "/en/fiyatlandirma",
        destination: "https://yetkin.ai/fiyatlandirma",
        statusCode: 301,
      },
      // Eski 13+ vitrin SKU 301 bloğu KALDIRILDI (SEO Tedavi P0).
      // SUPER ADMIN: gerçekleşmiş satın alma yok; lisans bekletmesi yok. API ve
      // istemci yüzeyi 410 basar (`frozen-410`, `lib/academy/public-surface-gate.ts`).
      //
      // 106 emekli slug × 3 kural = 318 kural `/academy`'yi hedefliyordu; `/academy`
      // diskte yok ve kenar onu `frozen-410` ile kesiyordu. Google 301 gördüğü URL'yi
      // tarar, hedefte 410 bulur ve hem yönlendirme sinyalini hem hedefi düşürür.
      // Emekli slug artık doğrudan temiz `410 Gone` alır (404'ten hızlı işlenir,
      // yönlendirme sinyali üretmez). `/verify` → `/vize` ve `/vize/:hash`
      // yönlendirmeleri AŞAĞIDA korunur; onlar canlı ve değerlidir.
      //
      // Bake WAV kamu yolundan düştü; eski oynatıcı adresini yayın MP3'üne bağla.
      {
        source: "/media/academy/audio/:course/:file.wav",
        destination: "https://yetkin.ai/media/academy/audio/:course/:file.mp3",
        statusCode: 301,
      },
      // Eski `/academy/courses/:slug` alias'ı 301 ile `/academy/:slug`'a iniyordu.
      // Hedef de 410 olduğu için alias tek başına zincir üretiyordu; kaldırıldı.
      // `/academy/*` kenarda 410 kalır; `/verify*` ve `/p*` canlı vize yüzeyine iner.
      {
        source: "/verify",
        destination: "https://yetkin.ai/vize",
        statusCode: 301,
      },
      {
        source: "/verify/:hash",
        destination: "https://yetkin.ai/vize/:hash",
        statusCode: 301,
      },
      {
        source: "/academy/dogrula/:hash",
        destination: "https://yetkin.ai/vize/:hash",
        statusCode: 301,
      },
      {
        source: "/p",
        destination: "https://yetkin.ai/vize",
        statusCode: 301,
      },
      {
        source: "/p/:id",
        destination: "https://yetkin.ai/vize/:id",
        statusCode: 301,
      },
      // Kök `/` marka iniş sayfasıdır (`app/(public)/page.tsx`, robots index:true).
      // Eski CEO kilidi (apex ve www → /academy, 308) kaldırıldı: "yetkin.ai nedir?"
      // sorusunun cevabı katalog değil, markayı anlatan sayfadır. www kökü yine tek
      // hopta apexe iner (`/:path*` kuralı aşağıda) ama artık kataloğa değil.
      // Geri alınacaksa `root-308` (`lib/kernel/security/edge-guard.ts`) ile birlikte yazılır.
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.yetkin.ai" }],
        destination: "https://yetkin.ai/:path*",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [];
  },
  async headers() {
    // CSP nonce SSOT `proxy.ts` / `buildEdgeCsp`'dir. Statik CSP çift başlık
    // üretir ve nonce'u ezer; burada yalnız nonce'suz yedek başlıklar kalır.
    const securityHeaders = edgeSecurityHeaderEntriesForPath(null).map(([key, value]) => ({
      key,
      value,
    }));
    const juniorSecurityHeaders = edgeSecurityHeaderEntriesForPath("/junior").map(([key, value]) => ({
      key,
      value,
    }));
    const paytrReturnSecurityHeaders = edgeSecurityHeaderEntriesForPath("/kasa/donus").map(([key, value]) => ({
      key,
      value,
    }));
    if (process.env.NODE_ENV === "production") {
      const hsts = {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      };
      securityHeaders.push(hsts);
      juniorSecurityHeaders.push(hsts);
      paytrReturnSecurityHeaders.push(hsts);
    }
    return [
      {
        source: "/",
        headers: securityHeaders,
      },
      {
        source: "/academy",
        headers: securityHeaders,
      },
      {
        source: "/media/academy/audio/:path*",
        headers: [
          { key: "Content-Type", value: "audio/mpeg" },
          { key: "Accept-Ranges", value: "bytes" },
          IMMUTABLE_STATIC_CACHE,
        ],
      },
      {
        source: "/academy/cinema/:path*",
        headers: [IMMUTABLE_STATIC_CACHE],
      },
      {
        source: "/media/:path*",
        headers: [IMMUTABLE_STATIC_CACHE],
      },
      {
        source: "/icon.svg",
        headers: [IMMUTABLE_STATIC_CACHE],
      },
      {
        source: "/apple-icon.png",
        headers: [IMMUTABLE_STATIC_CACHE],
      },
      {
        source: "/favicon.ico",
        headers: [IMMUTABLE_STATIC_CACHE],
      },
      {
        source: "/:all*(ico|png|jpg|jpeg|gif|webp|avif|svg|woff|woff2|ttf|otf|mp3|mp4)",
        headers: [IMMUTABLE_STATIC_CACHE],
      },
      {
        source: "/:path((?!junior$|junior/|cuzdan$|cuzdan/|kasa/donus$|kasa/donus/|fiyatlandirma$|fiyatlandirma/).*)",
        headers: securityHeaders,
      },
      { source: "/cuzdan", headers: paytrReturnSecurityHeaders },
      { source: "/kasa/donus", headers: paytrReturnSecurityHeaders },
      // P0-1: misafir PayTR dönüşü bu sayfada iFrame'e gömülür; köprü başlıkları gerekir.
      { source: "/fiyatlandirma", headers: paytrReturnSecurityHeaders },
      { source: "/junior", headers: juniorSecurityHeaders },
      { source: "/junior/:path*", headers: juniorSecurityHeaders },
    ];
  },
};

export default nextConfig;
