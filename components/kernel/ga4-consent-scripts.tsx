"use client";

import { Suspense, useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { Ga4RoutePageView } from "@/components/kernel/ga4-route-page-view";
import {
  COOKIE_CONSENT_EVENT,
  readClientCookieConsent,
} from "@/lib/kernel/telemetry/cookie-consent";
import { isGa4PrivatePath } from "@/lib/kernel/telemetry/ga4-privacy";

/**
 * GA4 etiketini yalnız analitik rızasından sonra basar.
 * İlk açılışta `initialAllowed` false ise script DOM'a girmez.
 */
export function Ga4ConsentScripts({
  measurementId,
  nonce,
  config,
  initialAllowed,
}: {
  measurementId: string;
  nonce?: string;
  config: string;
  initialAllowed: boolean;
}) {
  const [state, setState] = useState({ allowed: initialAllowed, optOutReady: false });
  const pathname = usePathname();

  useLayoutEffect(() => {
    // Bir kez yüklenen etiket SPA geçişinde DOM'dan kaldırılarak durdurulamaz.
    // Opt-out bayrağı gerçek URL'yi okur; router effect'inin sırasına bağlı değildir.
    try {
      Object.defineProperty(window, `ga-disable-${measurementId}`, {
        configurable: true,
        get: () => isGa4PrivatePath(window.location.pathname) || readClientCookieConsent() !== "analytics",
      });
    } catch {
      return;
    }
    const sync = () => {
      setState({ allowed: readClientCookieConsent() === "analytics", optOutReady: true });
    };
    sync();
    window.addEventListener(COOKIE_CONSENT_EVENT, sync);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, sync);
  }, [measurementId]);

  if (!state.optOutReady || !state.allowed || !pathname || isGa4PrivatePath(pathname)) {
    return null;
  }

  return (
    <>
      <Script id="yetkin-ga4-config" strategy="afterInteractive" nonce={nonce}>
        {config}
      </Script>
      <Script
        id="yetkin-ga4-src"
        strategy="afterInteractive"
        nonce={nonce}
        referrerPolicy="no-referrer"
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
      />
      <Suspense fallback={null}>
        <Ga4RoutePageView />
      </Suspense>
    </>
  );
}
