"use client";

import { useState } from "react";
import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import { COOKIE_CONSENT_COPY } from "@/lib/copy/legal-launch";
import {
  persistCookieConsent,
  type CookieConsentChoice,
} from "@/lib/kernel/telemetry/cookie-consent";

/** Alt şerit. Tercih yokken görünür; seçimden sonra kapanır. Sayfayı kilitlemez. */
export function CookieConsentBanner({
  initialChoice,
}: {
  initialChoice: CookieConsentChoice | null;
}) {
  const [choice, setChoice] = useState<CookieConsentChoice | null>(initialChoice);
  if (choice) {
    return null;
  }

  function choose(next: CookieConsentChoice) {
    persistCookieConsent(next);
    setChoice(next);
  }

  return (
    <div
      role="dialog"
      aria-label={COOKIE_CONSENT_COPY.title}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--border)] bg-[var(--surface)]/95 px-4 py-1.5 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-sm sm:py-3"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <p className="min-w-0 text-xs leading-normal text-[var(--muted)] sm:text-sm sm:leading-6">
          <span className="font-semibold text-[var(--foreground)]">{COOKIE_CONSENT_COPY.title}. </span>
          <span className="font-medium text-[var(--foreground)]">{COOKIE_CONSENT_COPY.necessaryLegend}. </span>
          {COOKIE_CONSENT_COPY.body}{" "}
          <Link
            href={COOKIE_CONSENT_COPY.policyHref}
            className="inline-flex min-h-6 items-center font-semibold text-[var(--safir-deep)] hover:underline"
          >
            {COOKIE_CONSENT_COPY.policyLabel}
          </Link>
        </p>
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
          <button
            type="button"
            className={buttonClassName("outline", "sm", "w-full sm:w-44")}
            onClick={() => choose("necessary")}
          >
            {COOKIE_CONSENT_COPY.necessaryOnly}
          </button>
          <button
            type="button"
            className={buttonClassName("outline", "sm", "w-full sm:w-44")}
            onClick={() => choose("analytics")}
          >
            {COOKIE_CONSENT_COPY.accept}
          </button>
        </div>
      </div>
    </div>
  );
}
