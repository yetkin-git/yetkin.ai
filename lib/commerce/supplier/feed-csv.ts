/**
 * Tedarikçi CSV feed parse. Pazaryeri CSV deseninin kardeşi.
 * Sütunlar: sku,title,description,category,wholesale,stock,barcode,msrp,desi,vat
 */

import { parseBarcode, parseSku } from "@/lib/commerce/validate";
import { parseStockQty, parseTlToMinor } from "@/lib/tezgah/pazaryeri/parse";
import type { SupplierFeedRow } from "@/lib/commerce/supplier/types";
import { parseSupplierFeedRow } from "@/lib/commerce/supplier/validate";

const MAX_FEED_ROWS = 5_000;

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === "," || ch === ";") {
      cells.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function foldHeader(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "");
}

const HEADER_ALIASES: Record<string, string> = {
  sku: "externalSku",
  externalsku: "externalSku",
  haricisku: "externalSku",
  title: "title",
  baslik: "title",
  urunadi: "title",
  description: "description",
  aciklama: "description",
  category: "category",
  kategori: "category",
  wholesale: "wholesaleMinor",
  wholesaleminor: "wholesaleMinor",
  tabanfiyat: "wholesaleMinor",
  alisfiyat: "wholesaleMinor",
  stock: "availableQty",
  availableqty: "availableQty",
  stok: "availableQty",
  barcode: "barcode",
  barkod: "barcode",
  msrp: "msrpMinor",
  msrpminor: "msrpMinor",
  desi: "desiGrams",
  desigrams: "desiGrams",
  vat: "vatBps",
  vatbps: "vatBps",
  kdv: "vatBps",
};

function mapHeaders(cells: string[]): Map<string, number> | null {
  const index = new Map<string, number>();
  for (let i = 0; i < cells.length; i += 1) {
    const alias = HEADER_ALIASES[foldHeader(cells[i] ?? "")];
    if (alias && !index.has(alias)) {
      index.set(alias, i);
    }
  }
  if (!index.has("externalSku") || !index.has("title") || !index.has("description") || !index.has("category") || !index.has("wholesaleMinor")) {
    return null;
  }
  return index;
}

function cellAt(row: string[], index: Map<string, number>, key: string): string {
  const at = index.get(key);
  if (at == null) {
    return "";
  }
  return row[at] ?? "";
}

export function parseSupplierCsvFeed(
  raw: string,
): { ok: true; rows: SupplierFeedRow[] } | { ok: false; error: string } {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!text) {
    return { ok: false, error: "CSV boş." };
  }
  const lines = text.split("\n").filter((line) => line.trim().length > 0);
  if (lines.length < 2) {
    return { ok: false, error: "CSV başlık ve en az bir satır ister." };
  }
  if (lines.length - 1 > MAX_FEED_ROWS) {
    return { ok: false, error: `CSV en fazla ${MAX_FEED_ROWS} satır alır.` };
  }
  const headers = mapHeaders(splitCsvLine(lines[0]!));
  if (!headers) {
    return { ok: false, error: "CSV sütunları eksik (sku, title, description, category, wholesale)." };
  }
  const rows: SupplierFeedRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i]!);
    const skuRaw = cellAt(cells, headers, "externalSku").toUpperCase();
    const externalSku = parseSku(skuRaw);
    if (!externalSku) {
      return { ok: false, error: `Satır ${i + 1}: harici SKU geçersiz.` };
    }
    const wholesaleRaw = cellAt(cells, headers, "wholesaleMinor");
    let wholesaleMinor: number | null = null;
    if (/^\d+$/.test(wholesaleRaw.trim())) {
      wholesaleMinor = Number(wholesaleRaw.trim());
    } else {
      const parsed = parseTlToMinor(wholesaleRaw);
      wholesaleMinor = parsed === undefined ? null : parsed;
    }
    if (wholesaleMinor == null || wholesaleMinor < 1) {
      return { ok: false, error: `Satır ${i + 1}: taban fiyat geçersiz.` };
    }
    const stockRaw = cellAt(cells, headers, "availableQty");
    let availableQty = 0;
    if (stockRaw) {
      if (/^\d+$/.test(stockRaw.trim())) {
        availableQty = Number(stockRaw.trim());
      } else {
        const parsed = parseStockQty(stockRaw);
        if (parsed === undefined) {
          return { ok: false, error: `Satır ${i + 1}: stok geçersiz.` };
        }
        availableQty = parsed ?? 0;
      }
    }
    let barcode: string | null = null;
    const barcodeRaw = cellAt(cells, headers, "barcode");
    if (barcodeRaw) {
      barcode = parseBarcode(barcodeRaw);
      if (!barcode) {
        return { ok: false, error: `Satır ${i + 1}: barkod geçersiz.` };
      }
    }
    let msrpMinor: number | null = null;
    const msrpRaw = cellAt(cells, headers, "msrpMinor");
    if (msrpRaw) {
      if (/^\d+$/.test(msrpRaw.trim())) {
        msrpMinor = Number(msrpRaw.trim());
      } else {
        const parsed = parseTlToMinor(msrpRaw);
        if (parsed === undefined || parsed == null) {
          return { ok: false, error: `Satır ${i + 1}: MSRP geçersiz.` };
        }
        msrpMinor = parsed;
      }
    }
    const desiRaw = cellAt(cells, headers, "desiGrams");
    const desiGrams = desiRaw && /^\d+$/.test(desiRaw.trim()) ? Number(desiRaw.trim()) : 0;
    const vatRaw = cellAt(cells, headers, "vatBps");
    const vatBps = vatRaw && /^\d+$/.test(vatRaw.trim()) ? Number(vatRaw.trim()) : 2_000;
    const parsed = parseSupplierFeedRow({
      externalSku,
      barcode,
      title: cellAt(cells, headers, "title"),
      description: cellAt(cells, headers, "description"),
      category: cellAt(cells, headers, "category"),
      wholesaleMinor,
      msrpMinor,
      availableQty,
      desiGrams,
      vatBps,
      attributes: [],
      imageUrls: [],
    });
    if (!parsed.ok) {
      return { ok: false, error: `Satır ${i + 1}: ${parsed.error}` };
    }
    rows.push(parsed.value);
  }
  return { ok: true, rows };
}
