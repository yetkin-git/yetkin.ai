"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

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
import { slugifyDukkanBusinessName } from "@/lib/tezgah/dukkan/latest-draft";
import type { DukkanSealResult } from "@/lib/tezgah/dukkan/render";

/** Önizleme: script yok; aynı-köken izni verilmez. */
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
  // Sandboxed srcDoc + düz href="#…" üst sayfayı (localhost) iframe içine çeker → XFO/CSP.
  // about:srcdoc#… hash'i aynı srcdoc belgesinde kalır; tel: üst kökeni tetiklemez.
  // mailto: yalnız önizlemede Gmail oluşturma sekmesine çevrilir; canlı/indirilen HTML dokunulmaz.
  // Önizleme işareti (filigran) üç yüzeyde de görünür kalır; yalnız bağlantı davranışı
  // önizlemeye özel olarak yeniden yazılır. Temiz HTML üretim/publish yolunda ayrı verilir.
  const cleanPreviewHtml = previewHtml
    .replace(
      /href="tel:([^"]*)"/gi,
      'href="about:srcdoc#iletisim" title="Canlı sitede doğrudan arama başlatır: $1"',
    )
    .replace(
      /href="mailto:([^"]*)"/gi,
      'href="https://mail.google.com/mail/?view=cm&to=$1" target="_blank" rel="noopener noreferrer" title="E-posta gönder: $1"',
    )
    .replace(/href="#([^"]+)"/g, 'href="about:srcdoc#$1"');

  const [fullscreen, setFullscreen] = useState(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewKey, setPreviewKey] = useState(0);
  const previewSlug = slugifyDukkanBusinessName(businessName);

  useEffect(() => {
    if (!fullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFullscreen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [fullscreen]);

  return (
    <div data-dukkan-preview="">
      <Card variant="featured" className="overflow-hidden p-0">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2">
          <span className="text-xs font-semibold tracking-wide text-[var(--foreground)]">
            Canlı Vitrin Önizlemesi
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[var(--muted)]">{levelInfo.label}</span>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              data-dukkan-fullscreen-trigger=""
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)] print:hidden"
            >
              ⛶ Tam Ekran
            </button>
          </div>
        </div>

        <iframe
          key={`preview-${previewKey}`}
          title="Web sitesi önizlemesi"
          className="block h-[36rem] w-full border-0 bg-white"
          sandbox={DUKKAN_SANDBOX}
          srcDoc={cleanPreviewHtml}
        />

        <div className="border-t border-[var(--border)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2 print:hidden" data-dukkan-primary-cta="">
            <LinkButton href="/tezgah/sitelerim" variant="primary" data-dukkan-publish="">
              Sitelerime Ekle ve Yayına Hazırla
            </LinkButton>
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
          <p className="mt-2 text-xs leading-5 text-[var(--muted)]" data-dukkan-publish-hint="">
            Ücretsiz hesap aç — taslağın korunur, yayın paketini sonra seçersin.
          </p>

          <div className="mt-3 flex flex-wrap gap-2 print:hidden" data-dukkan-bridges="">
            <LinkButton href={reklamHref} variant="outline" size="sm" data-dukkan-reklam-handoff="">
              Bu Site İçin Reklam Paketi Oluştur
            </LinkButton>
            <LinkButton href={dukkanEcommerceHref(signedIn)} variant="outline" size="sm" data-dukkan-ecommerce="">
              E-Ticaret Mağazası Aç
            </LinkButton>
          </div>

          <div className="mt-4 border-t border-[var(--border)] pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Yapısal kontrol onayları · Web sitesi
            </p>
            <p className="mt-1 text-sm font-semibold leading-6 text-[var(--foreground)]" data-dukkan-level={level}>
              Site seviyesi: {levelInfo.label} — {levelInfo.summary}
            </p>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]" data-dukkan-seals="">
              {sealLine || "Yapısal onaylar doğrulanıyor."}
            </p>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
              Önizleme iframe içinde durur; betik ve aynı köken kapalıdır. Dosyayı https ile yayınla. Düz
              http adresi güvenli adres maddesini düşürür. Sahte hız skoru yoktur.
            </p>
          </div>
        </div>
      </Card>

      {fullscreen && typeof document !== "undefined"
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${businessName || "Vitrin"} tam ekran önizleme`}
              data-dukkan-fullscreen=""
              className="fixed inset-0 z-[9999] flex flex-col bg-[var(--background)] print:hidden"
            >
              <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-soft)] px-4 shadow-sm">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="truncate text-sm font-semibold text-[var(--foreground)]">
                    {businessName || "Vitrin Önizlemesi"}
                  </span>
                  <span
                    className="hidden truncate rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-xs text-[var(--muted)] sm:inline-block"
                    data-dukkan-preview-url=""
                  >
                    yetkin.ai/v/{previewSlug}
                  </span>
                </div>

                <div
                  className="flex shrink-0 items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
                  role="group"
                  aria-label="Cihaz görünümü"
                >
                  <button
                    type="button"
                    aria-pressed={viewport === "desktop"}
                    onClick={() => setViewport("desktop")}
                    data-dukkan-viewport="desktop"
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      viewport === "desktop"
                        ? "bg-[var(--foreground)] text-[var(--background)]"
                        : "text-[var(--muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    Masaüstü
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewport === "mobile"}
                    onClick={() => setViewport("mobile")}
                    data-dukkan-viewport="mobile"
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      viewport === "mobile"
                        ? "bg-[var(--foreground)] text-[var(--background)]"
                        : "text-[var(--muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    Mobil (390px)
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <LinkButton href="/tezgah/sitelerim" variant="primary" size="sm" data-dukkan-publish-fullscreen="">
                    Sitelerime Ekle ve Yayına Hazırla
                  </LinkButton>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewKey((key) => key + 1)}
                    data-dukkan-preview-refresh=""
                  >
                    ↻ Yenile
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFullscreen(false)}
                    data-dukkan-fullscreen-close=""
                    className="border-[var(--foreground)]/30 font-semibold"
                  >
                    ✕ Tam Ekrandan Çık (ESC)
                  </Button>
                </div>
              </div>

              <div
                className={`h-[calc(100vh-3.5rem)] w-full overflow-auto ${
                  viewport === "mobile" ? "flex justify-center bg-[var(--surface-muted)] py-4" : "bg-white"
                }`}
              >
                <iframe
                  key={`fullscreen-${viewport}-${previewKey}`}
                  title="Tam ekran web sitesi önizlemesi"
                  className={
                    viewport === "mobile"
                      ? "block h-full w-[390px] max-w-full rounded-2xl border border-[var(--border)] bg-white shadow-2xl"
                      : "block h-full w-full border-0 bg-white"
                  }
                  sandbox={DUKKAN_SANDBOX}
                  srcDoc={cleanPreviewHtml}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
