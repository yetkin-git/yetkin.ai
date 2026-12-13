"use client";

import { useState } from "react";
import { commerceMutate } from "@/components/commerce/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatTryMinor } from "@/lib/commerce/storefront";

export type SupplierImportItem = {
  id: string;
  title: string;
  wholesaleMinor: number;
  availableQty: number;
  category: string;
  description?: string;
};

type RewritePreview = {
  title: string;
  description: string;
  similarityRatio: number;
  isCopy: boolean;
  copyThreshold: number;
};

type Props = {
  storeId: string;
  item: SupplierImportItem | null;
  open: boolean;
  onClose: () => void;
  onImported: (productId: string) => void;
};

export function SupplierImportDialog({ storeId, item, open, onClose, onImported }: Props) {
  const [marginBps, setMarginBps] = useState("1500");
  const [salePrice, setSalePrice] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [rewrite, setRewrite] = useState<RewritePreview | null>(null);

  if (!open || !item) {
    return null;
  }

  const wholesaleLabel = formatTryMinor(item.wholesaleMinor);
  const marginNum = Number(marginBps);
  const suggested =
    Number.isInteger(marginNum) && marginNum >= 0
      ? item.wholesaleMinor + Math.ceil((item.wholesaleMinor * marginNum) / 10_000)
      : item.wholesaleMinor;

  async function submit() {
    if (pending || !item) {
      return;
    }
    setPending(true);
    setError("");
    setRewrite(null);
    const body: Record<string, unknown> = {
      catalogItemId: item.id,
      targetMarginBps: Number.isInteger(marginNum) ? marginNum : 1_500,
      floorLocked: true,
    };
    const saleTrim = salePrice.trim();
    if (saleTrim) {
      const asMinor = /^\d+$/.test(saleTrim)
        ? Number(saleTrim)
        : Math.round(Number(saleTrim.replace(",", ".")) * 100);
      if (!Number.isInteger(asMinor) || asMinor < 1) {
        setError("Satış fiyatı kuruş veya TL olarak yazılmalı.");
        setPending(false);
        return;
      }
      body.salePriceMinor = asMinor;
    }
    const result = await commerceMutate<{
      product?: { id?: string };
      rewrite?: RewritePreview;
    }>(`/api/commerce/stores/${storeId}/suppliers/import`, "POST", body, true);
    setPending(false);
    if (!result.ok || typeof result.data.product?.id !== "string") {
      setError(result.ok ? "Aktarım tamamlanamadı." : result.error);
      return;
    }
    if (result.data.rewrite) {
      setRewrite(result.data.rewrite);
    }
    onImported(result.data.product.id);
    if (result.data.rewrite?.isCopy) {
      setError("Aktarıldı (taslak). Benzerlik eşiği aşıldı — yayınlamadan önce metni özgünleştir.");
      return;
    }
    onClose();
  }

  const similarityPct =
    rewrite != null ? Math.round(rewrite.similarityRatio * 100) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supplier-import-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[var(--surface)] p-5 shadow-lg">
        <h2 id="supplier-import-title" className="text-lg font-semibold text-[var(--fg)]">
          Mağazama aktar
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {item.title} · taban {wholesaleLabel} · ayna stok {item.availableQty}
        </p>
        <div className="mt-4 space-y-3">
          <div>
            <Label htmlFor="supplier-margin">Hedef marj (bps)</Label>
            <Input
              id="supplier-margin"
              value={marginBps}
              onChange={(e) => setMarginBps(e.target.value)}
              inputMode="numeric"
            />
            <p className="mt-1 text-xs text-[var(--muted)]">Önerilen satış: {formatTryMinor(suggested)}</p>
          </div>
          <div>
            <Label htmlFor="supplier-sale">Satış fiyatı (kuruş, isteğe bağlı)</Label>
            <Input
              id="supplier-sale"
              value={salePrice}
              onChange={(e) => setSalePrice(e.target.value)}
              placeholder={String(suggested)}
              inputMode="numeric"
            />
            <p className="mt-1 text-xs text-[var(--muted)]">Tabanın altına inemez.</p>
          </div>
          {rewrite ? (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm">
              <p className="font-medium text-[var(--fg)]">AI özgünleştirme önizlemesi</p>
              <p className="mt-1 text-[var(--fg)]">{rewrite.title}</p>
              <p className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap text-xs text-[var(--muted)]">
                {rewrite.description.slice(0, 600)}
                {rewrite.description.length > 600 ? "…" : ""}
              </p>
              <p
                className={`mt-2 text-xs font-medium ${rewrite.isCopy ? "text-[var(--rose)]" : "text-emerald-700"}`}
              >
                Benzerlik %{similarityPct}
                {rewrite.isCopy
                  ? ` (≥ %${Math.round(rewrite.copyThreshold * 100)} kopya — ACTIVE yayın kapalı)`
                  : " · özgün içerik kapısı geçildi"}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[var(--muted)]">
              Aktarımda başlık ve açıklama özgünleştirilir. Fiyat ve stok AI’dan gelmez.
            </p>
          )}
        </div>
        {error ? (
          <p className="mt-3 text-sm text-[var(--rose)]" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
            {rewrite ? "Kapat" : "Vazgeç"}
          </Button>
          {!rewrite ? (
            <Button type="button" onClick={() => void submit()} disabled={pending}>
              {pending ? "Aktarılıyor…" : "Aktar & özgünleştir"}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
