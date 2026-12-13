import type { Route } from "next";
import { ProofShareBar } from "@/components/career/proof-share-bar";
import { YetkinCvPublicationCta } from "@/components/career/yetkincv-publication-cta";
import { LinkButton } from "@/components/ui/link-button";
import {
  CAREER_DIRECTORY_LISTING_NOTE,
  TALENT_DIRECTORY_PATH,
} from "@/lib/career/talent-directory";
import type { YetkinCvCardView } from "@/lib/career/yetkincv-options";
import type { AmountMinor } from "@/lib/kernel/money/amount-minor";

export function YetkinCvCard({
  card,
  amountMinor = null,
  signedIn = false,
  embedStudioActions = true,
}: {
  card: YetkinCvCardView;
  amountMinor?: AmountMinor | null;
  signedIn?: boolean;
  /** /career istasyonu: yayın CTA + paylaşım. /vize sayfası kendi şeridini basar. */
  embedStudioActions?: boolean;
}) {
  const published = card.published === true;
  const showPublication = embedStudioActions && card.passed && !published;
  const showShare = embedStudioActions && card.passed && published;

  return (
    <article data-yetkincv-card="live" className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--gold)]">YetkinCV</p>
      <h2 className="mt-2 font-serif text-2xl tracking-tight text-[var(--foreground)]">Doğrulanmış puan kartın</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
        {card.roleLabel} · {card.verticalLabel}. CV metni bu kartta yoktur.
      </p>
      <p className="mt-4 text-4xl font-semibold tabular-nums text-[var(--foreground)]" data-yetkincv-score={card.score}>
        {card.score}
        <span className="ml-1 text-base font-medium text-[var(--muted)]">/ 100</span>
      </p>
      <p className="mt-1 text-sm font-medium text-[var(--foreground)]">
        {card.passed
          ? "70 barajını geçtin — puanın doğrulandı."
          : "Puanın 70'in altında; bu sonuç belge sayılmaz."}
      </p>
      <ul className="mt-4 grid gap-2">
        {card.skills.map((skill) => (
          <li key={skill.id} className="flex items-center justify-between gap-3 text-sm">
            <span>{skill.label}</span>
            <span className="tabular-nums font-medium">{skill.score}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 break-all font-mono text-xs leading-5 text-[var(--foreground)]">{card.certificateHash}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">Bu kod, puanın değiştirilmediğini kanıtlar.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <LinkButton href={card.verifyPath as Route} variant={card.passed ? "outline" : "primary"} size="sm">
          {card.passed ? "Kamu doğrulama kartını önizle" : "Doğrulama bağını aç"}
        </LinkButton>
        {card.passed ? (
          <LinkButton href={TALENT_DIRECTORY_PATH} variant="outline" size="sm">
            Yetenek vitrini
          </LinkButton>
        ) : null}
      </div>
      {card.passed ? (
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{CAREER_DIRECTORY_LISTING_NOTE}</p>
      ) : null}
      {showPublication ? (
        <div className="mt-4">
          <YetkinCvPublicationCta
            certificateHash={card.certificateHash}
            amountMinor={amountMinor}
            signedIn={signedIn}
            published={false}
          />
        </div>
      ) : null}
      {showShare ? (
        <div className="mt-4">
          <ProofShareBar path={card.verifyPath} title={`YetkinCV ${card.score}/100`} />
        </div>
      ) : null}
    </article>
  );
}
