"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { TEZGAH_TEMPLATE_DOWNLOAD_NOTE } from "@/lib/tezgah/catalog";
import {
  dukkanEcommerceHref,
  dukkanReklamHandoffHref,
} from "@/lib/tezgah/dukkan/bridges";
import {
  DUKKAN_FILENAME,
  DUKKAN_ZIP_FILENAME,
  dukkanLevelById,
  type DukkanLevelId,
  type DukkanSectorId,
} from "@/lib/tezgah/dukkan/copy";
import type { DukkanSealResult } from "@/lib/tezgah/dukkan/render";

const DUKKAN_SANDBOX = "allow-popups allow-popups-to-escape-sandbox allow-forms";

function downloadHtml(filename: string, html: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadZip(filename: string, base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  const blob = new Blob([bytes], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * `html` ve `zipBase64` yalnız sunucu hak/kredi kapısını geçince dolu gelir. `null` iken
 * yalnız filigranlı `previewHtml` vardır ve indirme düğmesi kapıyı açan isteği başlatır.
 */
export function DukkanPreview({
  previewHtml,
  html,
  seals,
  zipBase64,
  zipFilename = DUKKAN_ZIP_FILENAME,
  onRequestDownload,
  downloadPending = false,
  level = "standart",
  businessName,
  sector,
  place,
  services,
  signedIn = false,
}: {
  previewHtml: string;
  html: string | null;
  seals: readonly DukkanSealResult[];
  zipBase64: string | null;
  zipFilename?: string;
  onRequestDownload?: () => void;
  downloadPending?: boolean;
  level?: DukkanLevelId;
  businessName: string;
  sector: DukkanSectorId;
  place: string;
  services: readonly string[];
  signedIn?: boolean;
}) {
  const levelInfo = dukkanLevelById(level);
  const reklamHref = dukkanReklamHandoffHref({ businessName, sector, place, services });
  const sealLine = seals
    .filter((seal) => seal.passed)
    .map((seal) => `${seal.label} ✓`)
    .join(" • ");
  const unlocked = html !== null && zipBase64 !== null;

  return (
    <div data-dukkan-preview="">
      <Card title="Web sitesi" eyebrow="Yapısal kontrol onayları" variant="featured">
        <p className="text-sm font-semibold leading-6 text-[var(--foreground)]" data-dukkan-level={level}>
          Site seviyesi: {levelInfo.label} — {levelInfo.summary}
        </p>
        <p className="mt-1 text-sm leading-6 text-[var(--muted)]" data-dukkan-seals="">
          {sealLine || "Yapısal onaylar doğrulanıyor."}
        </p>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          Önizleme iframe içinde durur ve betik çalıştırmaz. Dosyayı https ile yayınla. Düz http adresi
          güvenli adres maddesini düşürür. Sahte hız skoru yoktur.
        </p>
        <iframe
          title="Web sitesi önizlemesi"
          className="mt-4 h-[32rem] w-full rounded-xl border border-[var(--border)] bg-white"
          sandbox={DUKKAN_SANDBOX}
          srcDoc={previewHtml}
        />
        <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden">
          {unlocked ? (
            <>
              <Button type="button" variant="secondary" onClick={() => downloadHtml(DUKKAN_FILENAME, html)}>
                {DUKKAN_FILENAME} indir
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => downloadZip(zipFilename, zipBase64)}
                data-dukkan-zip=""
              >
                {zipFilename} indir
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={downloadPending || !onRequestDownload}
                onClick={onRequestDownload}
                data-dukkan-unlock=""
              >
                {downloadPending ? "Hazırlanıyor" : `${DUKKAN_FILENAME} ve ${zipFilename} indir`}
              </Button>
              <span className="text-xs leading-5 text-[var(--muted)]" data-dukkan-download-note="">
                {TEZGAH_TEMPLATE_DOWNLOAD_NOTE}
              </span>
            </>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 print:hidden" data-dukkan-bridges="">
          <LinkButton href={reklamHref} variant="success" size="sm" data-dukkan-reklam-handoff="">
            Bu Site İçin Reklam Paketi Oluştur
          </LinkButton>
          <LinkButton href={dukkanEcommerceHref(signedIn)} variant="outline" size="sm" data-dukkan-ecommerce="">
            E-Ticaret Mağazası Aç
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}
