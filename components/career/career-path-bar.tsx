const STEPS = [
  { id: 1, label: "Uzmanlık Seç" },
  { id: 2, label: "Testi Çöz (70+)" },
  { id: 3, label: "Kartını Yayınla" },
  { id: 4, label: "İlanlara Başvur" },
] as const;

/** Canlı duruma göre ilerleyen 4 adımlı kariyer yolu. */
export function CareerPathBar({ done }: { done: readonly boolean[] }) {
  const flags = [done[0] === true, done[1] === true, done[2] === true, done[3] === true];
  const firstOpen = flags.findIndex((flag) => !flag);
  const current = firstOpen === -1 ? 4 : firstOpen + 1;

  return (
    <ol data-career-path="" className="grid gap-2 sm:grid-cols-4" aria-label="Kariyer yolu">
      {STEPS.map((step, index) => {
        const complete = flags[index] === true;
        const active = step.id === current && !complete;
        return (
          <li
            key={step.id}
            data-career-path-step={step.id}
            data-career-path-state={complete ? "done" : active ? "current" : "upcoming"}
            className={
              complete
                ? "rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-sm font-medium text-emerald-950"
                : active
                  ? "rounded-xl border border-[var(--safir)] bg-blue-50/70 px-3 py-2 text-sm font-medium text-[var(--foreground)]"
                  : "rounded-xl border border-[var(--border)] px-3 py-2 text-sm text-[var(--muted)]"
            }
          >
            {complete ? "✓ " : `${step.id}. `}
            {step.label}
          </li>
        );
      })}
    </ol>
  );
}
