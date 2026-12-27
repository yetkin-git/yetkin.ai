import { buttonClassName } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import {
  PILOT_BODY,
  PILOT_CONTACT_CTA,
  PILOT_CONTACT_HREF,
  PILOT_HEADLINE,
  PILOT_WHATSAPP_CTA,
  PILOT_WHATSAPP_HREF,
} from "@/lib/copy/pilot-program";

/**
 * Pilot programı + WhatsApp şeridi — Faz 2 CRO.
 *
 * Kopya `lib/copy/pilot-program.ts`'te tek evde durur; bu bileşen yalnız
 * çizer. `/fiyatlandirma` dışındaki kamu vitrinlerine (ana sayfa,
 * `/e-ticaret`) monte edilir: erken benimseyen teklifi huninin dışında
 * kalmasın.
 */
export function PilotBanner({ className = "" }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5",
        className,
      )}
      data-pilot-banner=""
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">
        Pilot programı
      </p>
      <p className="mt-1 text-base font-semibold tracking-tight text-[var(--foreground)]">
        {PILOT_HEADLINE}
      </p>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{PILOT_BODY}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={PILOT_CONTACT_HREF}
          className={buttonClassName("primary", "sm")}
          data-sem-kind="pilot"
          data-sem-surface="pilot_banner"
          data-sem-target="contact_form"
        >
          {PILOT_CONTACT_CTA}
        </a>
        <a
          href={PILOT_WHATSAPP_HREF}
          className={buttonClassName("outline", "sm")}
          rel="noopener noreferrer"
          data-sem-kind="whatsapp"
          data-sem-surface="pilot_banner"
          data-sem-target="pilot_whatsapp"
        >
          {PILOT_WHATSAPP_CTA}
        </a>
      </div>
    </div>
  );
}
