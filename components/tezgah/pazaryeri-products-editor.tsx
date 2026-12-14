"use client";

import { Button } from "@/components/ui/button";
import { PAZARYERI_MAX_PRODUCTS } from "@/lib/tezgah/pazaryeri/copy";

const FIELD =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]";

export type PazaryeriProductRow = {
  name: string;
  brand: string;
  price: string;
  stock: string;
};

function emptyRow(): PazaryeriProductRow {
  return { name: "", brand: "", price: "", stock: "" };
}

/** Blokları `Ad | Marka | Fiyat | Stok` satırlarına çözer; ek satırlar (Kategori vb.) düşer. */
export function parsePazaryeriEditorRows(raw: string): PazaryeriProductRow[] {
  const blocks = raw
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
  if (blocks.length === 0) {
    return [emptyRow()];
  }
  return blocks.slice(0, PAZARYERI_MAX_PRODUCTS).map((block) => {
    const head = (block.split("\n").find((line) => line.trim().length > 0) ?? "").trim();
    const parts = head.split("|").map((part) => part.trim());
    return {
      name: parts[0] ?? "",
      brand: parts[1] ?? "",
      price: parts[2] ?? "",
      stock: parts[3] ?? "",
    };
  });
}

/** Satırları mevcut parser ile uyumlu boru formatına çevirir. */
export function serializePazaryeriEditorRows(rows: readonly PazaryeriProductRow[]): string {
  return rows
    .map((row) => {
      const name = row.name.trim().replaceAll("|", " ").replace(/\s+/g, " ");
      if (!name) {
        return "";
      }
      const brand = row.brand.trim().replaceAll("|", ",").replace(/\s+/g, " ");
      const price = row.price.trim().replaceAll("|", " ");
      const stock = row.stock.trim().replaceAll("|", " ");
      if (!brand && !price && !stock) {
        return name;
      }
      if (!price && !stock) {
        return `${name} | ${brand}`;
      }
      if (!stock) {
        return `${name} | ${brand} | ${price}`;
      }
      return `${name} | ${brand} | ${price} | ${stock}`;
    })
    .filter((line) => line.length > 0)
    .join("\n\n");
}

/**
 * Pazaryeri ürün girişi: satır kutuları → arka planda `Ad | Marka | Fiyat | Stok`.
 * Mevcut `parsePazaryeriProducts` / CSV köprüleriyle uyumlu.
 */
export function PazaryeriProductsEditor({
  value,
  onChange,
  onBlur,
  invalid = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
}) {
  const rows = parsePazaryeriEditorRows(value);

  function commit(next: PazaryeriProductRow[]) {
    onChange(serializePazaryeriEditorRows(next));
  }

  function updateRow(index: number, patch: Partial<PazaryeriProductRow>) {
    commit(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  }

  function addRow() {
    if (rows.length >= PAZARYERI_MAX_PRODUCTS) {
      return;
    }
    commit([...rows, emptyRow()]);
  }

  function removeRow(index: number) {
    if (rows.length <= 1) {
      commit([emptyRow()]);
      return;
    }
    commit(rows.filter((_, rowIndex) => rowIndex !== index));
  }

  return (
    <div className="mt-1 grid gap-3" data-pazaryeri-products-editor="">
      {rows.map((row, index) => (
        <div
          key={`pazaryeri-row-${index}`}
          className="grid gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3"
          data-pazaryeri-product-row={index}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              Ürün {index + 1}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => removeRow(index)}>
              Satırı kaldır
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold text-[var(--muted)]">
              Ürün Adı
              <input
                className={`${FIELD} ${invalid && index === 0 && !row.name.trim() ? "border-[var(--rose)]" : ""}`}
                value={row.name}
                onChange={(event) => updateRow(index, { name: event.target.value })}
                onBlur={onBlur}
                placeholder="Pamuklu battaniye"
                aria-label={`Ürün ${index + 1} adı`}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[var(--muted)]">
              Marka
              <input
                className={FIELD}
                value={row.brand}
                onChange={(event) => updateRow(index, { brand: event.target.value })}
                onBlur={onBlur}
                placeholder="SoftHome"
                aria-label={`Ürün ${index + 1} marka`}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[var(--muted)]">
              Fiyat (TL)
              <input
                className={FIELD}
                value={row.price}
                onChange={(event) => updateRow(index, { price: event.target.value })}
                onBlur={onBlur}
                placeholder="1499"
                inputMode="decimal"
                aria-label={`Ürün ${index + 1} fiyat`}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[var(--muted)]">
              Stok
              <input
                className={FIELD}
                value={row.stock}
                onChange={(event) => updateRow(index, { stock: event.target.value })}
                onBlur={onBlur}
                placeholder="25"
                inputMode="numeric"
                aria-label={`Ürün ${index + 1} stok`}
              />
            </label>
          </div>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={rows.length >= PAZARYERI_MAX_PRODUCTS}
        onClick={addRow}
        data-pazaryeri-add-row=""
      >
        + Ürün Satırı Ekle
      </Button>
      <p className="text-[11px] leading-snug text-[var(--muted)]">
        Satırlar arka planda `Ad | Marka | Fiyat | Stok` formatına çevrilir; mevcut ürün listesi ve CSV
        köprüleriyle uyumludur. En fazla {PAZARYERI_MAX_PRODUCTS} ürün.
      </p>
    </div>
  );
}
