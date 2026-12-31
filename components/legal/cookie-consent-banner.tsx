"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import { COOKIE_CONSENT_COPY } from "@/lib/copy/legal-launch";
import {
  COOKIE_CONSENT_OPEN_EVENT,
  persistCookieConsent,
  type CookieConsentChoice,
} from "@/lib/kernel/telemetry/cookie-consent";

/** Alt şerit. Tercih yokken görünür; seçimden sonra kapanır. Sayfayı kilitlemez. */
export function CookieConsentBanner({
  initialChoice,
}: {
  initialChoice: CookieConsentChoice | null;
}) {
  const [open, setOpen] = useState(initialChoice == null);

  useEffect(() => {
    const openPreferences = () => setOpen(true);
    window.addEventListener(COOKIE_CONSENT_OPEN_EVENT, openPreferences);
    return () => window.removeEventListener(COOKIE_CONSENT_OPEN_EVENT, openPreferences);
  }, []);

  if (!open) {
    return null;
  }

  function choose(next: CookieConsentChoice) {
    persistCookieConsent(next);
    setOpen(false);
  }

  return (
    <div
      role="dialog"
      aria-label={COOKIE_CONSENT_COPY.title}
      className="sticky bottom-0 z-50 border-t border-[var(--border)] bg-[var(--surface)]/95 px-2 py-1 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-sm sm:px-4"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-2 sm:flex-row sm:justify-between sm:gap-3">
        <p className="min-w-0 flex-1 text-[10px] leading-[1.15] text-[var(--muted)] sm:text-sm sm:leading-5">
          <span className="font-semibold text-[var(--foreground)] sm:hidden">
            {COOKIE_CONSENT_COPY.compactTitle}:{" "}
          </span>
          <span className="hidden font-semibold text-[var(--foreground)] sm:inline">
            {COOKIE_CONSENT_COPY.title}.{" "}
          </span>
          <span className="sm:hidden">{COOKIE_CONSENT_COPY.compactBody} </span>
          <span className="hidden font-medium text-[var(--foreground)] sm:inline">
            {COOKIE_CONSENT_COPY.necessaryLegend}.{" "}
          </span>
          <span className="hidden sm:inline">{COOKIE_CONSENT_COPY.body} </span>
          <Link
            href={COOKIE_CONSENT_COPY.policyHref}
            className="inline-flex min-h-0 items-center font-semibold text-[var(--safir-deep)] hover:underline sm:min-h-6"
          >
            <span className="sm:hidden">Politika</span>
            <span className="hidden sm:inline">{COOKIE_CONSENT_COPY.policyLabel}</span>
          </Link>
        </p>
        <div className="flex shrink-0 gap-1 sm:gap-2">
          <button
            type="button"
            className={buttonClassName("outline", "sm", "w-auto px-2 sm:w-auto sm:whitespace-nowrap sm:px-3")}
            onClick={() => choose("necessary")}
          >
            <span className="sm:hidden">{COOKIE_CONSENT_COPY.necessaryCompact}</span>
            <span className="hidden sm:inline">{COOKIE_CONSENT_COPY.necessaryOnly}</span>
          </button>
          <button
            type="button"
            className={buttonClassName("outline", "sm", "w-auto px-2 sm:w-auto sm:whitespace-nowrap sm:px-3")}
            onClick={() => choose("analytics")}
          >
            <span className="sm:hidden">{COOKIE_CONSENT_COPY.acceptCompact}</span>
            <span className="hidden sm:inline">{COOKIE_CONSENT_COPY.accept}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
