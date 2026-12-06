import "server-only";

import { cookies, headers } from "next/headers";
import { after } from "next/server";
import type { CheckoutAnalyticsItem } from "@/lib/kernel/telemetry/checkout-analytics-item";
import { COOKIE_CONSENT_COOKIE, parseCookieConsent } from "@/lib/kernel/telemetry/cookie-consent";
import { isGa4PrivatePath } from "@/lib/kernel/telemetry/ga4-privacy";
import { readGaMeasurementId } from "@/lib/kernel/telemetry/measurement-id";

export type { CheckoutAnalyticsItem };

type CheckoutStart = CheckoutAnalyticsItem & {
  merchantOid: string;
  amountMinor: number;
  currency: string;
};

function gaClientId(raw: string | undefined): string | undefined {
  return /^GA\d+\.\d+\.(\d{1,20}\.\d{1,20})$/u.exec(raw ?? "")?.[1];
}

function gaSessionId(raw: string | undefined): number | undefined {
  const id = /^GS\d+\.\d+\.(?:s)?(\d{1,12})(?:[.$]|$)/u.exec(raw ?? "")?.[1];
  return id ? Number(id) : undefined;
}

/** `begin_checkout` yalnız canlı PSP bir oturum döndürdüğünde planlanır. */
export function scheduleCheckoutStart(checkout: CheckoutStart): void {
  // Yalnız sunucu: tarayıcıda hiçbir koşulda çalışmaz.
  if (typeof window !== "undefined") return;
  const measurementId = readGaMeasurementId();
  const secret = process.env.GA4_CHECKOUT_API_SECRET?.trim();
  if (!measurementId || !secret || !/^[a-z0-9][a-z0-9:_-]{0,79}$/u.test(checkout.itemId)) return;
  try {
    after(async () => {
      try {
        const requestCookies = await cookies();
        if (parseCookieConsent(requestCookies.get(COOKIE_CONSENT_COOKIE)?.value) !== "analytics") return;
        const clientId = gaClientId(requestCookies.get("_ga")?.value);
        if (!clientId) return;
        const referrer = (await headers()).get("referer");
        if (referrer && isGa4PrivatePath(new URL(referrer).pathname)) return;
        const sessionId = gaSessionId(requestCookies.get(`_ga_${measurementId.slice(2)}`)?.value);
        const endpoint = new URL("https://www.google-analytics.com/mp/collect");
        endpoint.searchParams.set("measurement_id", measurementId);
        endpoint.searchParams.set("api_secret", secret);
        await fetch(endpoint, {
          method: "POST",
          redirect: "error",
          headers: { "content-type": "application/json" },
          signal: AbortSignal.timeout(2_000),
          body: JSON.stringify({
            client_id: clientId,
            consent: { ad_user_data: "DENIED", ad_personalization: "DENIED" },
            events: [{
              name: "begin_checkout",
              params: {
                currency: checkout.currency,
                value: checkout.amountMinor / 100,
                transaction_id: checkout.merchantOid,
                audience: checkout.audience,
                ...(checkout.trial == null ? {} : { trial: Number(checkout.trial) }),
                ...(sessionId == null ? {} : { session_id: sessionId }),
                items: [{ item_id: checkout.itemId, price: checkout.amountMinor / 100, quantity: 1 }],
              },
            }],
          }),
        });
      } catch {
        // Ölçüm en iyi çabadır; kasa, GA4 erişimine bağlı değildir.
      }
    });
  } catch {
    // Sağlayıcı bir arka plan işi veya istek kapsamı dışından da çağrılabilir.
  }
}
