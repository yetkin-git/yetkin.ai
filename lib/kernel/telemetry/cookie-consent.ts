/** Çerez tercihi. Analitik GA4 yalnız `analytics` iken yüklenir. */

export const COOKIE_CONSENT_COOKIE = "yetkin_cookie_consent";
export const COOKIE_CONSENT_EVENT = "yetkin:cookie-consent";
export const COOKIE_CONSENT_OPEN_EVENT = "yetkin:cookie-consent-open";
export const COOKIE_CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

export type CookieConsentChoice = "analytics" | "necessary";

export function parseCookieConsent(value: string | null | undefined): CookieConsentChoice | null {
  if (value === "analytics" || value === "necessary") {
    return value;
  }
  return null;
}

export function readClientCookieConsent(): CookieConsentChoice | null {
  if (typeof document === "undefined") return null;
  try {
    const match = document.cookie?.match(new RegExp(`(?:^|; )${COOKIE_CONSENT_COOKIE}=([^;]*)`));
    return parseCookieConsent(match?.[1]);
  } catch {
    return null;
  }
}

export function persistCookieConsent(choice: CookieConsentChoice): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE_CONSENT_COOKIE}=${choice}; Path=/; Max-Age=${COOKIE_CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
}

/** Footer'daki tercih düğmesi bandı silmeden yeniden açar; sayfa yenilenmez. */
export function openCookieConsentPreferences(): void {
  window.dispatchEvent(new Event(COOKIE_CONSENT_OPEN_EVENT));
}
