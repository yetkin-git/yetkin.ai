"use client";

import { useEffect, useState } from "react";
import { ShareLinkQr } from "@/components/tezgah/share-link-qr";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { TEZGAH_TEMPLATE_DOWNLOAD_NOTE } from "@/lib/tezgah/catalog";
import { dukkanReklamHandoffHref } from "@/lib/tezgah/dukkan/bridges";
import type { DukkanSectorId } from "@/lib/tezgah/dukkan/copy";
import { slugifyDukkanBusinessName } from "@/lib/tezgah/dukkan/latest-draft";
import { MOBIL_FILENAME, MOBIL_MANIFEST_FILENAME, MOBIL_ZIP_FILENAME } from "@/lib/tezgah/mobil/copy";
import { mobilWebsiteHandoffHref } from "@/lib/tezgah/mobil/bridges";
import type { MobilSealResult } from "@/lib/tezgah/mobil/render";

/** Önizleme betik çalıştırmaz; yalnız bağlantı ve form açılır. */
const MOBIL_SANDBOX = "allow-popups allow-popups-to-escape-sandbox allow-forms";

function download(filename: string, part: BlobPart, mime: string) {
  const blob = new Blob([part], { type: mime });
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
  download(filename, bytes, "application/zip");
}

/**
 * `html`, `manifest` ve `zipBase64` yalnız sunucu hak/kredi kapısını geçince dolu gelir. `null` iken
 * yalnız filigranlı `previewHtml` vardır ve indirme düğmesi kapıyı açan isteği başlatır.
 */
export function MobilPreview({
  previewHtml,
  html,
  manifest,
  seals,
  zipBase64,
  zipFilename = MOBIL_ZIP_FILENAME,
  onRequestDownload,
  downloadPending = false,
  businessName,
  sector,
  place,
  whatsapp,
  services,
}: {
  previewHtml: string;
  html: string | null;
  manifest: string | null;
  seals: readonly MobilSealResult[];
  zipBase64: string | null;
  zipFilename?: string;
  onRequestDownload?: () => void;
  downloadPending?: boolean;
  businessName: string;
  sector: DukkanSectorId;
  place: string;
  whatsapp: string;
  services: readonly string[];
}) {
  const sealLine = seals
    .filter((seal) => seal.passed)
    .map((seal) => `${seal.label} ✓`)
    .join(" • ");
  const unlocked = html !== null && manifest !== null && zipBase64 !== null;
  const websiteHref = mobilWebsiteHandoffHref({ businessName, sector, place, whatsapp, services });
  const reklamHref = dukkanReklamHandoffHref({ businessName, sector, place, services });
  const suggestedSlug = slugifyDukkanBusinessName(businessName);
  const [shareUrl, setShareUrl] = useState("");

  useEffect(() => {
    const origin = window.location.origin.replace(/\/$/, "");
    setShareUrl(`${origin}/v/${suggestedSlug}`);
  }, [suggestedSlug]);

  return (
    <div data-mobil-preview="">
      <Card title="Mobil vitrin (PWA)" eyebrow="Yapısal kontrol onayları" variant="featured">
        <p className="text-sm leading-6 text-[var(--muted)]" data-mobil-seals="">
          {sealLine || "Yapısal onaylar doğrulanıyor."}
        </p>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          Telefon önizlemesi betik çalıştırmaz. Paketi https ile yayınla; ana ekrana ekleme yalnız güvenli adreste
          çalışır. Sahte hız skoru yoktur.
        </p>
        <div className="mt-4 flex justify-center" data-mobil-phone="">
          <div className="w-[19.5rem] rounded-[2.75rem] border-[10px] border-slate-900 bg-slate-900 p-0 shadow-xl">
            <div className="mx-auto -mb-1 h-5 w-28 rounded-b-2xl bg-slate-900" aria-hidden />
            <iframe
              title="Mobil vitrin telefon önizlemesi"
              className="block h-[34rem] w-full rounded-[2rem] bg-white"
              sandbox={MOBIL_SANDBOX}
              srcDoc={previewHtml}
            />
          </div>
        </div>
        {unlocked ? (
          <details className="mt-4 text-sm" data-mobil-manifest="">
            <summary className="cursor-pointer font-semibold text-[var(--foreground)]">
              {MOBIL_MANIFEST_FILENAME} önizle
            </summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs leading-5">
              {manifest}
            </pre>
          </details>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden" data-mobil-primary-cta="">
          <LinkButton href="/tezgah/sitelerim" variant="primary" data-mobil-publish="">
            Sitelerime Ekle ve Yayına Hazırla
          </LinkButton>
          {unlocked ? (
            <>
              <Button type="button" variant="secondary" onClick={() => download(MOBIL_FILENAME, html, "text/html;charset=utf-8")}>
                {MOBIL_FILENAME} indir
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => downloadZip(zipFilename, zipBase64)}
                data-mobil-zip=""
              >
                {zipFilename} indir
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => download(MOBIL_MANIFEST_FILENAME, manifest, "application/manifest+json;charset=utf-8")}
                data-mobil-manifest-download=""
              >
                {MOBIL_MANIFEST_FILENAME} indir
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={downloadPending || !onRequestDownload}
                onClick={onRequestDownload}
                data-mobil-unlock=""
              >
                {downloadPending ? "Hazırlanıyor" : `${MOBIL_FILENAME}, ${MOBIL_MANIFEST_FILENAME} ve ${zipFilename} indir`}
              </Button>
              <span className="text-xs leading-5 text-[var(--muted)]" data-mobil-download-note="">
                {TEZGAH_TEMPLATE_DOWNLOAD_NOTE}
              </span>
            </>
          )}
        </div>
        <p className="mt-2 text-xs leading-5 text-[var(--muted)]" data-mobil-publish-hint="">
          Ücretsiz hesap aç — taslağın korunur, yayın paketini sonra seçersin.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 print:hidden" data-mobil-bridges="">
          <LinkButton href={websiteHref} variant="success" size="sm" data-mobil-website-handoff="">
            Aynı Bilgilerle Web Sitesi Kur
          </LinkButton>
          <LinkButton href={reklamHref} variant="outline" size="sm" data-mobil-reklam-handoff="">
            Bu Vitrin İçin Reklam Paketi Oluştur
          </LinkButton>
        </div>
        {shareUrl ? (
          <ShareLinkQr
            url={shareUrl}
            label="Mobil vitrin / canlı adres"
            caption="Sitelerim’de yayına aldıktan sonra bu adres açılır; şimdiden tara veya kopyala."
          />
        ) : null}
      </Card>
    </div>
  );
}
