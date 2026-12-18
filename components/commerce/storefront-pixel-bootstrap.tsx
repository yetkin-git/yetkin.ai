"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Script from "next/script";
import {
  COOKIE_CONSENT_EVENT,
  readClientCookieConsent,
} from "@/lib/kernel/telemetry/cookie-consent";

export type StorefrontPixelBootstrapProps = {
  ga4MeasurementId: string | null;
  metaPixelId: string | null;
  tiktokPixelId: string | null;
  /** Ürün ViewContent için (opsiyonel). */
  contentId?: string | null;
  contentName?: string | null;
  valueMinor?: number | null;
  currency?: string;
  nonce?: string;
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string };
    ttq?: { load: (id: string) => void; page: () => void; track: (event: string, payload?: Record<string, unknown>) => void };
  }
}

function trackGa4(
  measurementId: string,
  event: string,
  params?: Record<string, unknown>,
) {
  if (typeof window.gtag !== "function") {
    return;
  }
  window.gtag("event", event, { send_to: measurementId, ...params });
}

function trackMeta(event: string, params?: Record<string, unknown>, eventId?: string) {
  if (typeof window.fbq !== "function") {
    return;
  }
  if (eventId) {
    window.fbq("track", event, params, { eventID: eventId });
    return;
  }
  window.fbq("track", event, params);
}

function trackTiktok(event: string, params?: Record<string, unknown>) {
  if (!window.ttq || typeof window.ttq.track !== "function") {
    return;
  }
  window.ttq.track(event, params);
}

/**
 * Satıcı vitrin pikselleri. Platform GA4 ile karışmaz (ayrı measurement ID / fbq / ttq).
 * Yalnız geçerli ID varken script basılır.
 */
const PURCHASE_EMITTED_PREFIX = "yetkin:storefront-purchase:";

/**
 * B-6 — `?odeme=ok&siparis=` her mount'ta Purchase basıyordu; yenileme/geri
 * dönüşte Meta/TikTok'ta mükerrer satın alma görünüyordu. GA4 `transaction_id`
 * ile tekilleşir; burada sessionStorage aynı siparişi bir kez geçirir.
 */
function purchaseAlreadyEmitted(transactionId: string | undefined): boolean {
  if (!transactionId || typeof window === "undefined") {
    return false;
  }
  try {
    const key = `${PURCHASE_EMITTED_PREFIX}${transactionId}`;
    if (window.sessionStorage.getItem(key)) {
      return true;
    }
    window.sessionStorage.setItem(key, "1");
    return false;
  } catch {
    return false;
  }
}

export function StorefrontPixelBootstrap({
  ga4MeasurementId,
  metaPixelId,
  tiktokPixelId,
  contentId,
  contentName,
  valueMinor,
  currency = "TRY",
  nonce,
}: StorefrontPixelBootstrapProps) {
  const pageViewSent = useRef(false);
  const value = valueMinor != null ? valueMinor / 100 : undefined;
  // B-4 — platform `Ga4ConsentScripts` ile aynı sözleşme: üç piksel de
  // yalnız `analytics` çerez rızası varken yüklenir ve olay basar.
  const [analyticsAllowed, setAnalyticsAllowed] = useState(false);

  useLayoutEffect(() => {
    const sync = () => {
      setAnalyticsAllowed(readClientCookieConsent() === "analytics");
    };
    sync();
    window.addEventListener(COOKIE_CONSENT_EVENT, sync);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!analyticsAllowed || pageViewSent.current) {
      return;
    }
    pageViewSent.current = true;
    const timer = window.setTimeout(() => {
      if (ga4MeasurementId) {
        trackGa4(ga4MeasurementId, "page_view");
      }
      if (metaPixelId) {
        trackMeta("PageView");
      }
      if (tiktokPixelId) {
        trackTiktok("Pageview");
      }
      if (contentId) {
        const contentParams = {
          content_ids: [contentId],
          content_name: contentName ?? undefined,
          content_type: "product",
          value,
          currency,
        };
        if (ga4MeasurementId) {
          trackGa4(ga4MeasurementId, "view_item", {
            items: [{ item_id: contentId, item_name: contentName ?? undefined }],
            value,
            currency,
          });
        }
        if (metaPixelId) {
          trackMeta("ViewContent", contentParams);
        }
        if (tiktokPixelId) {
          trackTiktok("ViewContent", contentParams);
        }
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [analyticsAllowed, ga4MeasurementId, metaPixelId, tiktokPixelId, contentId, contentName, value, currency]);

  useEffect(() => {
    if (!analyticsAllowed) {
      return;
    }
    function onCheckoutIntent() {
      const params = {
        content_ids: contentId ? [contentId] : undefined,
        value,
        currency,
      };
      if (ga4MeasurementId) {
        trackGa4(ga4MeasurementId, "begin_checkout", { value, currency });
      }
      if (metaPixelId) {
        trackMeta("InitiateCheckout", params);
      }
      if (tiktokPixelId) {
        trackTiktok("InitiateCheckout", params);
      }
    }
    window.addEventListener("storefront:initiate-checkout", onCheckoutIntent);
    return () => window.removeEventListener("storefront:initiate-checkout", onCheckoutIntent);
  }, [analyticsAllowed, ga4MeasurementId, metaPixelId, tiktokPixelId, contentId, value, currency]);

  useEffect(() => {
    if (!analyticsAllowed) {
      return;
    }
    function onPurchase(event: Event) {
      const detail = (event as CustomEvent<StorefrontPurchaseDetail>).detail;
      const transactionId = detail?.transactionId;
      if (purchaseAlreadyEmitted(transactionId)) {
        return;
      }
      const purchaseValue =
        detail?.valueMinor != null ? detail.valueMinor / 100 : value;
      const params = {
        content_ids: contentId ? [contentId] : undefined,
        value: purchaseValue,
        currency,
        transaction_id: transactionId,
      };
      if (ga4MeasurementId) {
        trackGa4(ga4MeasurementId, "purchase", {
          transaction_id: transactionId,
          value: purchaseValue,
          currency,
          items: contentId
            ? [{ item_id: contentId, item_name: contentName ?? undefined }]
            : undefined,
        });
      }
      if (metaPixelId) {
        trackMeta("Purchase", params, transactionId);
      }
      if (tiktokPixelId) {
        trackTiktok("CompletePayment", { ...params, event_id: transactionId });
      }
    }
    window.addEventListener("storefront:purchase", onPurchase as EventListener);
    return () => window.removeEventListener("storefront:purchase", onPurchase as EventListener);
  }, [analyticsAllowed, ga4MeasurementId, metaPixelId, tiktokPixelId, contentId, contentName, value, currency]);

  return (
    <>
      {analyticsAllowed && ga4MeasurementId ? (
        <>
          <Script id={`store-ga4-config-${ga4MeasurementId}`} strategy="afterInteractive" nonce={nonce}>
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4MeasurementId}',{send_page_view:false});`}
          </Script>
          <Script
            id={`store-ga4-src-${ga4MeasurementId}`}
            strategy="afterInteractive"
            nonce={nonce}
            referrerPolicy="no-referrer"
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4MeasurementId)}`}
          />
        </>
      ) : null}
      {analyticsAllowed && metaPixelId ? (
        <Script id={`store-meta-${metaPixelId}`} strategy="afterInteractive" nonce={nonce}>
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${metaPixelId}');`}
        </Script>
      ) : null}
      {analyticsAllowed && tiktokPixelId ? (
        <Script id={`store-tiktok-${tiktokPixelId}`} strategy="afterInteractive" nonce={nonce}>
          {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=i,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript",o.async=!0,o.src=i+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${tiktokPixelId}');ttq.page()}(window,document,'ttq');`}
        </Script>
      ) : null}
    </>
  );
}

/** WhatsApp / satın al tıklamasında InitiateCheckout. */
export function dispatchStorefrontInitiateCheckout() {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new Event("storefront:initiate-checkout"));
}

export type StorefrontPurchaseDetail = {
  transactionId?: string;
  valueMinor?: number;
};

/**
 * BYO-POS CLEARED / PREPARED sonrası Purchase.
 * Başarı yalnız sunucu durumu ile doğrulanmış dönüşte basılmalı.
 */
export function dispatchStorefrontPurchase(detail?: StorefrontPurchaseDetail) {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new CustomEvent("storefront:purchase", { detail: detail ?? {} }));
}

/** Sunucuda doğrulanmış PREPARED sipariş için bir kez Purchase basar. */
export function StorefrontPurchaseSignal({
  transactionId,
  valueMinor,
}: {
  transactionId: string;
  valueMinor: number;
}) {
  useEffect(() => {
    dispatchStorefrontPurchase({ transactionId, valueMinor });
  }, [transactionId, valueMinor]);
  return null;
}
