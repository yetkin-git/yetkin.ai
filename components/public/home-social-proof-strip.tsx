import { IconCheck, IconShield } from "@/components/ui/icons";
import type { HomeProofLine } from "@/lib/pricing/home-social-proof";
import { HOME_TRUST_BADGES } from "@/lib/pricing/home-trust-badges";

/**
 * Ana sayfa güven + canlı kanıt şeridi — `data-home-trust-strip` / `data-home-social-proof`.
 *
 * D5: sosyal kanıt eşiği (`HOME_PROOF_MIN_COUNT`) altında boşluk kalmaz;
 * PayTR / ücretsiz deneme / fatura / yerli altyapı rozetleri her zaman basılır.
 * Eşiği aşan gerçek sayaçlar ayrıca eklenir; sahte metin üretilmez.
 */
export function HomeSocialProofStrip({ lines }: { lines: readonly HomeProofLine[] }) {
  return (
    <div className="relative mt-8 space-y-6">
      <section
        className="relative"
        aria-labelledby="home-trust-heading"
        data-home-trust-strip=""
      >
        <h2
          id="home-trust-heading"
          className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]"
        >
          <IconShield className="h-3.5 w-3.5 text-blue-600" />
          Güven ve şeffaflık
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {HOME_TRUST_BADGES.map((badge) => (
            <li
              key={badge.id}
              data-home-trust-item={badge.id}
              className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm"
            >
              <p className="flex items-start gap-1.5 text-sm font-semibold leading-6 text-[var(--foreground)]">
                <IconCheck className="mt-1 h-4 w-4 shrink-0 text-blue-600" />
                <span>{badge.label}</span>
              </p>
              <p className="mt-1.5 text-xs leading-5 text-[var(--muted)]">{badge.hint}</p>
            </li>
          ))}
        </ul>
      </section>
      {lines.length > 0 ? (
        <section
          className="relative"
          aria-labelledby="home-proof-heading"
          data-home-social-proof=""
        >
          <h2
            id="home-proof-heading"
            className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]"
          >
            <IconShield className="h-3.5 w-3.5 text-emerald-600" />
            Platformda sayılan kanıtlar
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {lines.map((line) => (
              <li
                key={line.id}
                data-home-proof-item={line.id}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4"
              >
                <p className="flex items-start gap-1.5 text-sm font-semibold leading-6 text-emerald-950">
                  <IconCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{line.label}</span>
                </p>
                <p className="mt-1.5 text-xs leading-5 text-emerald-900/70">{line.hint}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-5 text-[var(--muted)]">
            Rakamlar veritabanından sayılır ve en çok on dakikada bir yenilenir. Eşiğin altındaki ölçümler
            gösterilmez.
          </p>
        </section>
      ) : null}
    </div>
  );
}
