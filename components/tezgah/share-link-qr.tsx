"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { academyQrSvg } from "@/lib/academy/qr-matrix";
import { safeGeneratedInlineSvg } from "@/lib/ui/inline-svg";

/**
 * Anında taranabilir QR + tek tıkla bağlantı kopyalama.
 * URL istemci tarafında üretilir; sandbox iframe güvenliğine dokunmaz.
 */
export function ShareLinkQr({
  url,
  label = "Paylaşım bağlantısı",
  caption = "Telefon kamerasıyla tara veya bağlantıyı kopyala",
}: {
  url: string;
  label?: string;
  caption?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState("");

  useEffect(() => {
    const trimmed = url.trim();
    if (!trimmed) {
      setQr("");
      return;
    }
    setQr(safeGeneratedInlineSvg(academyQrSvg(trimmed, { cell: 3, margin: 1, dark: "#0f172a", light: "#ffffff" })) ?? "");
  }, [url]);

  async function copyLink() {
    const trimmed = url.trim();
    if (!trimmed) {
      return;
    }
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  if (!url.trim() || !qr) {
    return null;
  }

  return (
    <div
      className="mt-4 flex flex-wrap items-start gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3"
      data-share-link-qr=""
    >
      <figure className="w-fit">
        <div
          className="h-28 w-28 overflow-hidden rounded-lg border border-[var(--border)] bg-white p-1"
          dangerouslySetInnerHTML={{ __html: qr }}
          aria-hidden
        />
        <figcaption className="mt-2 max-w-[10rem] text-[11px] leading-4 text-[var(--muted)]">
          {caption}
        </figcaption>
      </figure>
      <div className="min-w-0 flex-1 grid gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</p>
        <p className="break-all font-mono text-xs leading-5 text-[var(--foreground)]">{url}</p>
        <Button type="button" size="sm" variant="secondary" onClick={() => void copyLink()} data-share-link-copy="">
          {copied ? "Kopyalandı" : "Bağlantıyı Kopyala"}
        </Button>
      </div>
    </div>
  );
}
