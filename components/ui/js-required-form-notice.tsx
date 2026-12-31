import { LEGAL_SUPPORT_EMAIL, LEGAL_SUPPORT_MAILTO } from "@/lib/copy/legal-launch";

export function JsRequiredFormNotice() {
  return (
    <noscript>
      <p
        data-js-required-notice=""
        className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm leading-6 text-[var(--foreground)]"
      >
        Bu form güvenli gönderim için JavaScript ister. JavaScript kapalıyken bilgilerin URL&apos;ye
        yazılmaz;{" "}
        <a
          href={LEGAL_SUPPORT_MAILTO}
          className="font-semibold text-[var(--safir-deep)] underline underline-offset-2"
        >
          {LEGAL_SUPPORT_EMAIL}
        </a>{" "}
        adresine yazabilirsin.
      </p>
    </noscript>
  );
}
