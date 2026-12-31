"use client";

import { openCookieConsentPreferences } from "@/lib/kernel/telemetry/cookie-consent";

/** Rıza tercihini sayfa yenilemeden yeniden açan footer düğmesi. */
export function CookiePreferencesButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className ? `${className} cursor-pointer` : "cursor-pointer"}
      data-cookie-preferences-open=""
      onClick={() => openCookieConsentPreferences()}
    >
      Çerez tercihleri
    </button>
  );
}
