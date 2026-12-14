"use client";

import type { Route } from "next";
import { DeskDeliverButton } from "@/components/tezgah/desk-deliver-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import type { DukkanSectorId } from "@/lib/tezgah/dukkan/copy";
import {
  reklamDukkanHandoffHref,
  reklamStudioPhotoHandoffHref,
} from "@/lib/tezgah/reklam/bridges";
import {
  REKLAM_FILE_STEM,
  REKLAM_GOOGLE_CSV_FILENAME,
  REKLAM_GOOGLE_DESCRIPTION_MAX,
  REKLAM_GOOGLE_TITLE_MAX,
  REKLAM_META_CSV_FILENAME,
  REKLAM_META_HEADLINE_MAX,
  REKLAM_META_PRIMARY_MAX,
} from "@/lib/tezgah/reklam/copy";
import { buildGoogleAdsCsv, buildMetaAdsCsv } from "@/lib/tezgah/reklam/csv";
import { buildReklamDocx, buildReklamPdf } from "@/lib/tezgah/reklam/document";
import { parseSealedReklamMarkdown } from "@/lib/tezgah/reklam/guard";
import type { ReklamVariantPack } from "@/lib/tezgah/reklam/types";

function downloadBytes(filename: string, bytes: Uint8Array, mime: string) {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadText(filename: string, text: string, mime: string) {
  downloadBytes(filename, new TextEncoder().encode(text), mime);
}

function charLen(value: string): number {
  return [...value].length;
}

function CharBadge({ value, max, label }: { value: string; max: number; label: string }) {
  const len = charLen(value);
  const over = len > max;
  return (
    <span
      className={
        over
          ? "inline-flex items-center rounded-full border border-[var(--rose)]/40 bg-[var(--rose)]/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--rose)]"
          : "inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted)]"
      }
      data-reklam-char-badge=""
      data-reklam-char-over={over ? "true" : undefined}
      title={`${label}: ${len} / ${max}`}
    >
      {label} {len}/{max}
    </span>
  );
}

function VariantCounters({ variant }: { variant: ReklamVariantPack }) {
  return (
    <div className="grid gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
      <p className="text-sm font-semibold text-[var(--foreground)]">{variant.heading}</p>
      <div className="flex flex-wrap gap-1.5" data-reklam-google-counters="">
        <CharBadge value={variant.googleHeadlines[0]} max={REKLAM_GOOGLE_TITLE_MAX} label="G Başlık 1" />
        <CharBadge value={variant.googleHeadlines[1]} max={REKLAM_GOOGLE_TITLE_MAX} label="G Başlık 2" />
        <CharBadge value={variant.googleHeadlines[2]} max={REKLAM_GOOGLE_TITLE_MAX} label="G Başlık 3" />
        <CharBadge
          value={variant.googleDescriptions[0]}
          max={REKLAM_GOOGLE_DESCRIPTION_MAX}
          label="G Açıklama 1"
        />
        <CharBadge
          value={variant.googleDescriptions[1]}
          max={REKLAM_GOOGLE_DESCRIPTION_MAX}
          label="G Açıklama 2"
        />
      </div>
      <div className="flex flex-wrap gap-1.5" data-reklam-meta-counters="">
        <CharBadge value={variant.metaHeadline} max={REKLAM_META_HEADLINE_MAX} label="Meta Başlık" />
        <CharBadge value={variant.metaPrimary} max={REKLAM_META_PRIMARY_MAX} label="Meta Ana Metin" />
      </div>
    </div>
  );
}

function Deliverable({ markdown }: { markdown: string }) {
  return (
    <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-xl bg-[var(--surface-muted)] p-4 text-sm leading-6 text-[var(--foreground)]">
      {markdown}
    </pre>
  );
}

export function ReklamPreview({
  markdown,
  googleCsv,
  metaCsv,
  businessName,
  sector,
  place,
  offer,
  onCopy,
  copied,
  signedIn = false,
  deskTaskId = "",
}: {
  markdown: string;
  googleCsv: string;
  metaCsv: string;
  businessName: string;
  sector: DukkanSectorId;
  place: string;
  offer: string;
  onCopy: () => void;
  copied: boolean;
  signedIn?: boolean;
  deskTaskId?: string;
}) {
  const pack = parseSealedReklamMarkdown(markdown);
  const creativeBrief =
    pack?.variants[0]
      ? `Kadraj: ${pack.variants[0].frame} | Görsel üstü yazı: ${pack.variants[0].overlay} | Gösterilmeyecek: ${pack.variants[0].hidden}`
      : offer;
  const dukkanHref = reklamDukkanHandoffHref({ businessName, sector, place, offer });
  const studioHref = reklamStudioPhotoHandoffHref({ businessName, creativeBrief });

  const resolvedGoogleCsv = googleCsv || (pack ? buildGoogleAdsCsv(pack) : "");
  const resolvedMetaCsv = metaCsv || (pack ? buildMetaAdsCsv(pack) : "");

  return (
    <div data-reklam-preview="">
      <Card title="Reklam paketi" eyebrow="A/B kampanya matrisi" variant="featured">
        <Deliverable markdown={markdown} />
        {pack ? (
          <div className="mt-4 grid gap-3" data-reklam-char-counters="">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              Karakter sınırları · Google Başlık {REKLAM_GOOGLE_TITLE_MAX} / Açıklama{" "}
              {REKLAM_GOOGLE_DESCRIPTION_MAX} · Meta Başlık {REKLAM_META_HEADLINE_MAX} / Ana Metin{" "}
              {REKLAM_META_PRIMARY_MAX}
            </p>
            {pack.variants.map((variant) => (
              <VariantCounters key={variant.id} variant={variant} />
            ))}
          </div>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2 print:hidden" data-reklam-downloads="">
          <Button type="button" variant="secondary" onClick={onCopy}>
            {copied ? "Kopyalandı" : "Tek Tıkla Kopyala"}
          </Button>
          {signedIn && deskTaskId ? (
            <DeskDeliverButton
              taskId={deskTaskId}
              tool="reklam"
              filename={`${REKLAM_FILE_STEM}.md`}
              summary={(businessName.trim() ? `Reklam paketi: ${businessName.trim()}` : "Reklam paketi").slice(0, 500)}
              body={markdown}
            />
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={() => downloadText(`${REKLAM_FILE_STEM}.md`, markdown, "text/markdown")}
          >
            .md İndir
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => downloadText(`${REKLAM_FILE_STEM}.txt`, markdown, "text/plain")}
          >
            .txt İndir
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!resolvedGoogleCsv}
            onClick={() =>
              downloadText(REKLAM_GOOGLE_CSV_FILENAME, resolvedGoogleCsv, "text/csv;charset=utf-8")
            }
            data-reklam-google-csv=""
          >
            Google Ads CSV İndir
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!resolvedMetaCsv}
            onClick={() => downloadText(REKLAM_META_CSV_FILENAME, resolvedMetaCsv, "text/csv;charset=utf-8")}
            data-reklam-meta-csv=""
          >
            Meta Ads CSV İndir
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              downloadBytes(
                `${REKLAM_FILE_STEM}.docx`,
                buildReklamDocx(pack ?? markdown),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              )
            }
            data-reklam-docx=""
          >
            Word (.docx) İndir
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              downloadBytes(`${REKLAM_FILE_STEM}.pdf`, buildReklamPdf(pack ?? markdown), "application/pdf")
            }
            data-reklam-pdf=""
          >
            PDF İndir
          </Button>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4 print:hidden" data-reklam-bridges="">
          <LinkButton href={dukkanHref} variant="success" size="sm" data-reklam-dukkan-handoff="">
            Bu Kampanya İçin Web Sitesi Kur
          </LinkButton>
          <LinkButton href={studioHref as Route} variant="outline" size="sm" data-reklam-studio-handoff="">
            Reklam Görseli Hazırla (studio-photo)
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}
