import { IconCheck, IconShield } from "@/components/ui/icons";
import { buttonClassName } from "@/components/ui/button";
import type { HomeProofLine } from "@/lib/pricing/home-social-proof";
import {
  HOME_CHANNEL_BADGES,
  HOME_PROOF_FALLBACK_LINES,
  HOME_TRUST_BADGES,
} from "@/lib/pricing/home-trust-badges";
import {
  COMMERCE_TRUST_LINES,
  PILOT_BODY,
  PILOT_CONTACT_CTA,
  PILOT_CONTACT_HREF,
  PILOT_HEADLINE,
  PILOT_WHATSAPP_CTA,
  PILOT_WHATSAPP_HREF,
} from "@/lib/copy/pilot-program";

const HEADING_CLASS =
  "flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]";

/**
 * Ana sayfa güven + canlı kanıt şeridi — `data-home-trust-strip` / `data-home-social-proof`.
 *
 * D5: sosyal kanıt eşiği (`HOME_PROOF_MIN_COUNT`) altında boşluk kalmaz;
 * PayTR / ücretsiz deneme / fatura / yerli altyapı rozetleri ve desteklenen
 * pazaryeri kanalları her zaman basılır. Eşiği aşan gerçek sayaçlar ayrıca
 * eklenir; sahte metin üretilmez. Pilot CTA şeridi sayaç durumundan bağımsızdır.
 */
export function HomeSocialProofStrip({ lines }: { lines: readonly HomeProofLine[] }) {
  return (
    <div className="relative mt-8 space-y-6">
      <section
        className="relative"
        aria-labelledby="home-trust-heading"
        data-home-trust-strip=""
      >
        <h2 id="home-trust-heading" className={HEADING_CLASS}>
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
      <section
        className="relative"
        aria-labelledby="home-channel-heading"
        data-home-channel-strip=""
      >
        <h2 id="home-channel-heading" className={HEADING_CLASS}>
          <IconShield className="h-3.5 w-3.5 text-sky-600" />
          Pazaryeri kanalları
        </h2>
        <p className="mt-3 text-sm font-medium text-[var(--foreground)]">
          {HOME_CHANNEL_BADGES.length} pazaryeri kanalı desteklenir
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {HOME_CHANNEL_BADGES.map((channel) => (
            <li
              key={channel.id}
              data-home-channel-item={channel.id}
              className="rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-sm font-semibold text-[var(--foreground)] shadow-sm"
            >
              {channel.label}
            </li>
          ))}
        </ul>
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {COMMERCE_TRUST_LINES.map((line) => (
            <li
              key={line}
              className="flex items-start gap-2 text-xs leading-5 text-[var(--muted)]"
            >
              <IconCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>{line}</span>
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
          <h2 id="home-proof-heading" className={HEADING_CLASS}>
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
      ) : (
        // Faz 1 Tedavi — sayaç eşiği altında şerit boş kalmaz: koddan türeyen
        // doğrulanabilir ürün gerçekleri basılır. Uydurma sayaç/referans yok;
        // dinamik veri dolunca üstteki dal otomatik devralır.
        <section
          className="relative"
          aria-labelledby="home-proof-fallback-heading"
          data-home-proof-fallback=""
        >
          <h2 id="home-proof-fallback-heading" className={HEADING_CLASS}>
            <IconShield className="h-3.5 w-3.5 text-slate-500" />
            Doğrulanabilir ürün gerçekleri
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {HOME_PROOF_FALLBACK_LINES.map((line) => (
              <li
                key={line.id}
                data-home-proof-fallback-item={line.id}
                className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm"
              >
                <p className="flex items-start gap-1.5 text-sm font-semibold leading-6 text-[var(--foreground)]">
                  <IconCheck className="mt-1 h-4 w-4 shrink-0 text-blue-600" />
                  <span>{line.label}</span>
                </p>
                <p className="mt-1.5 text-xs leading-5 text-[var(--muted)]">{line.hint}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="relative" aria-labelledby="home-pilot-heading" data-home-pilot="">
        <div className="rounded-[var(--radius-card)] border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5 sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-800">
            Pilot programı
          </p>
          <h2
            id="home-pilot-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-[var(--foreground)]"
          >
            {PILOT_HEADLINE}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{PILOT_BODY}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={PILOT_CONTACT_HREF} className={buttonClassName("primary", "sm")}>
              {PILOT_CONTACT_CTA}
            </a>
            <a
              href={PILOT_WHATSAPP_HREF}
              className={buttonClassName("outline", "sm")}
              rel="noopener noreferrer"
            >
              {PILOT_WHATSAPP_CTA}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
