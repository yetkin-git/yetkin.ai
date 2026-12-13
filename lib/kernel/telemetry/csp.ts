/**
 * Ölçüm kimliği geçerliyken kenar CSP'ye eklenecek kökenler.
 * Dizeler kenar kaynağında durmaz; kimlik yoksa ek boştur.
 */

import { readGaMeasurementId } from "@/lib/kernel/telemetry/measurement-id";

type Ga4CspEnv = {
  NEXT_PUBLIC_GA_ID?: string;
};

const TAG_ORIGIN = "https://www.googletagmanager.com";
const COLLECT_ORIGINS = [
  "https://www.google-analytics.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  TAG_ORIGIN,
].join(" ");

function measurementIdForCsp(env: Ga4CspEnv): string | null {
  if (env !== process.env && !("NEXT_PUBLIC_GA_ID" in env)) {
    return null;
  }
  const raw = env === process.env ? process.env.NEXT_PUBLIC_GA_ID : env.NEXT_PUBLIC_GA_ID;
  if (raw == null || raw.trim() === "") {
    return null;
  }
  return readGaMeasurementId(raw);
}

/** CSP2 `script-src` yedeği. CSP3 nonce + strict-dynamic host listesini yok sayar. */
export function ga4ScriptSrcExtra(env: Ga4CspEnv): string {
  return measurementIdForCsp(env) ? ` ${TAG_ORIGIN}` : "";
}

/** GA4 collect / gtag beacon. */
export function ga4ConnectSrcExtra(env: Ga4CspEnv): string {
  return measurementIdForCsp(env) ? ` ${COLLECT_ORIGINS}` : "";
}

/** Görüntü taşıması. Beacon kesilirse collect pikselinin düşmemesi için. */
export function ga4ImgSrcExtra(env: Ga4CspEnv): string {
  return measurementIdForCsp(env)
    ? " https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com"
    : "";
}

/**
 * Satıcı vitrin pikselleri — sabit allowlist (mağaza bazlı dinamik değil).
 * Platform GA4 env kapısından bağımsız; `/magaza/*` etiketleri bu kökenleri kullanır.
 */
const STOREFRONT_PIXEL_SCRIPT =
  " https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com";
const STOREFRONT_PIXEL_CONNECT =
  " https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com https://connect.facebook.net https://analytics.tiktok.com https://*.tiktok.com";
const STOREFRONT_PIXEL_IMG =
  " https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://www.facebook.com https://www.facebook.com/tr/ https://analytics.tiktok.com";

export function storefrontPixelScriptSrcExtra(): string {
  return STOREFRONT_PIXEL_SCRIPT;
}

export function storefrontPixelConnectSrcExtra(): string {
  return STOREFRONT_PIXEL_CONNECT;
}

export function storefrontPixelImgSrcExtra(): string {
  return STOREFRONT_PIXEL_IMG;
}
