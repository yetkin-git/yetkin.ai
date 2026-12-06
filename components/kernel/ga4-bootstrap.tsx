import { Suspense } from "react";
import { headers } from "next/headers";
import { Ga4ConsentScripts } from "@/components/kernel/ga4-consent-scripts";
import { type CookieConsentChoice } from "@/lib/kernel/telemetry/cookie-consent";
import { isGa4PrivatePath } from "@/lib/kernel/telemetry/ga4-privacy";
import { readGaMeasurementId } from "@/lib/kernel/telemetry/measurement-id";
import { RAIL_PATHNAME_HEADER } from "@/lib/kernel/security/edge-guard";
import { CANONICAL_SITE_ORIGIN } from "@/lib/copy/seo";

/**
 * GA4 etiketi. Next 16.2 paketinde `next/third-parties/google` dışa aktarımı yok;
 * aynı yükleyici `next/script` + `afterInteractive` (ilk boyamayı bekletmez).
 *
 * **Sessiz fallback (P0).** Kimlik boş, boşluklu veya `G-` biçiminde değilse
 * hiçbir düğüm basılmaz — `null` döner, uygulama patlamaz. Ölçüm kapalıyken
 * platform tam çalışır; yalnız huni olayları yazılmaz (`funnel.ts` no-op).
 *
 * Nonce, kenarın isteğe yazdığı `x-nonce` başlığıdır. Başlık okunamazsa (statik
 * ön üretim, beklenmedik bağlam) etiket yine basılır ama nonce'suz: CSP
 * `strict-dynamic` altında nonce'suz inline script engellenir, yani ölçüm
 * düşer — sayfa düşmez. Tercih bilinçli: analitik kaybı, 500'den ucuzdur.
 */
export async function Ga4Bootstrap({
  initialChoice = null,
}: {
  initialChoice?: CookieConsentChoice | null;
}) {
  const gaId = readGaMeasurementId();
  if (!gaId) {
    return null;
  }
  const requestHeaders = await headers();
  const pathname = requestHeaders.get(RAIL_PATHNAME_HEADER);
  if (pathname && isGa4PrivatePath(pathname)) return null;
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const settings = {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_title: "yetkin.ai",
    page_location: CANONICAL_SITE_ORIGIN,
    page_referrer: "",
  };
  const config = [
    "window.dataLayer=window.dataLayer||[];",
    "function gtag(){window.dataLayer.push(arguments);}",
    "gtag('js',new Date());",
    `gtag('config',${JSON.stringify(gaId)},${JSON.stringify(settings)});`,
  ].join("");

  return (
    <Suspense fallback={null}>
      <Ga4ConsentScripts
        measurementId={gaId}
        nonce={nonce}
        config={config}
        initialAllowed={initialChoice === "analytics"}
      />
    </Suspense>
  );
}
