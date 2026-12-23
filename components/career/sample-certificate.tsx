import { VisaPageFrame, VisaWaxSeal } from "@/components/kernel/visa-wax-seal";
import { SEN_VOICE } from "@/lib/copy/sen-voice";

/**
 * Örnek YetkinCV kartı — `/career` ve `/vize` vitrinleri ortak basar.
 * Kopya `SEN_VOICE.career.publicRoom.sample*` alanlarından gelir.
 */
export function SampleCertificate() {
  const copy = SEN_VOICE.career.publicRoom;

  return (
    <figure aria-label={copy.sampleTitle} data-sample-certificate="true">
      <VisaPageFrame className="px-6 py-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--gold)]">
              {copy.sampleEyebrow}
            </p>
            <h2 className="mt-2 font-serif text-2xl tracking-tight text-[var(--foreground)]">
              {copy.sampleTitle}
            </h2>
            <p className="mt-3 text-lg font-semibold text-[var(--foreground)]">{copy.sampleCourse}</p>
          </div>
          <VisaWaxSeal sourceKind="ACADEMY_CERTIFICATE" size="lg" />
        </div>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              {copy.sampleHolderLabel}
            </dt>
            <dd className="text-base font-medium text-[var(--foreground)]">{copy.sampleHolder}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              {copy.sampleScoreLabel}
            </dt>
            <dd className="text-base font-medium tabular-nums text-[var(--foreground)]">
              {copy.sampleScore}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              {copy.sampleStatus}
            </dt>
            <dd className="text-sm leading-6 text-[var(--foreground)]">{copy.sampleNote}</dd>
          </div>
        </dl>
      </VisaPageFrame>
    </figure>
  );
}
