import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import dynamic from "next/dynamic";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Ga4Bootstrap } from "@/components/kernel/ga4-bootstrap";
import { COOKIE_CONSENT_COOKIE, parseCookieConsent } from "@/lib/kernel/telemetry/cookie-consent";
import { JsonLd } from "@/components/seo/json-ld";
import { NavigationProgressBar } from "@/components/shell/navigation-progress-bar";
import { YETKIN_BRAND } from "@/lib/copy/brand";
import { siteGraphJsonLd } from "@/lib/copy/json-ld";
import { SEM_LANDING_KEYWORDS } from "@/lib/copy/sem-keywords";
import { readGoogleSiteVerification } from "@/lib/copy/site-verification";
import { CANONICAL_SITE_ORIGIN, OG_LOCALE, TITLE_TEMPLATE } from "@/lib/copy/seo";
import "./globals.css";

/**
 * Kök kabuk sayfa kanoniği taşımaz. `alternates` burada olsaydı çocuk rotalar
 * (kasa, şifre, çıkış paketi) ana sayfa veya akademi URL'sini miras alır ve
 * Search Console «Standart etiket alternatif sayfa» yazardı.
 * Kamu sayfaları kendi `pageMetadata` kanoniğini basar.
 */
function rootMetadata(): Metadata {
  const google = readGoogleSiteVerification();
  return {
    metadataBase: new URL(CANONICAL_SITE_ORIGIN),
    title: {
      default: YETKIN_BRAND,
      template: TITLE_TEMPLATE,
    },
    description: `${YETKIN_BRAND} — KOBİ'ler, e-ticaret satıcıları ve profesyoneller için akıllı iş araçları.`,
    keywords: [...SEM_LANDING_KEYWORDS],
    ...(google ? { verification: { google } } : {}),
    openGraph: {
      type: "website",
      locale: OG_LOCALE,
      siteName: YETKIN_BRAND,
      title: YETKIN_BRAND,
      description: `${YETKIN_BRAND} — KOBİ'ler, e-ticaret satıcıları ve profesyoneller için akıllı iş araçları.`,
    },
    twitter: {
      card: "summary_large_image",
      title: YETKIN_BRAND,
      description: `${YETKIN_BRAND} — KOBİ'ler, e-ticaret satıcıları ve profesyoneller için akıllı iş araçları.`,
    },
  };
}

/** İstek anında okunur: statik jeton veya `GOOGLE_SITE_VERIFICATION` doluysa meta basılır. */
export async function generateMetadata(): Promise<Metadata> {
  return rootMetadata();
}

/**
 * S-04 — PWA / viewport kimliği.
 *
 * Önce `viewport` hiç yoktu: mobil tarayıcı çubuğu marka rengini almıyor,
 * "ana ekrana ekle" akışı tanımsız kalıyordu. `themeColor` markanın zemin
 * tokenı (`--background: #eef2f7`) ile aynıdır — çubuk ile sayfa dikişsiz.
 *
 * `viewportFit: "cover"` çentikli ekranlarda güvenli alanı açar; sabit footer
 * zaten `env(safe-area-inset-bottom)` payı taşır.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#eef2f7",
  colorScheme: "light",
};

/**
 * Nonce CSP istek anında basılır; statik kabuk nonce taşıyamaz.
 * `connection()` HTML'i `no-store` / dinamik tutar — kenar cache yok (TTFB bedeli).
 * A katmanı `script-src` nonce + `strict-dynamic` durur; hash-CSP'ye sessizce dönülmez.
 * Köken bölgesi `vercel.json` `fra1` (Node); `preferredRegion` Next 16.3'te Edge'e bağlı ve yok sayılır.
 */
async function RequestBoundCsp() {
  await connection();
  return null;
}

const CookieConsentBanner = dynamic(() =>
  import("@/components/legal/cookie-consent-banner").then(
    (mod) => mod.CookieConsentBanner,
  ),
);

export default async function RootLayout({ children }: { children: ReactNode }) {
  const consent = parseCookieConsent((await cookies()).get(COOKIE_CONSENT_COOKIE)?.value);
  return (
    <html lang="tr">
      <body>
        <Suspense fallback={null}>
          <RequestBoundCsp />
        </Suspense>
        <JsonLd data={siteGraphJsonLd()} />
        <NavigationProgressBar />
        {children}
        {!consent ? <CookieConsentBanner initialChoice={consent} /> : null}
        <Ga4Bootstrap initialChoice={consent} />
      </body>
    </html>
  );
}
