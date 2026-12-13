/**
 * Tedarikçi XML feed parse.
 * Beklenen kök: <catalog><item>...</item></catalog> veya <products><product>...
 */

import { parseSupplierCsvFeed } from "@/lib/commerce/supplier/feed-csv";
import type { SupplierFeedRow } from "@/lib/commerce/supplier/types";
import { parseSupplierFeedRow } from "@/lib/commerce/supplier/validate";

const MAX_FEED_ROWS = 5_000;

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function tagValue(block: string, names: readonly string[]): string {
  for (const name of names) {
    const re = new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, "i");
    const match = block.match(re);
    if (match?.[1] != null) {
      return decodeXmlEntities(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim());
    }
  }
  return "";
}

function extractBlocks(xml: string): string[] {
  const itemRe = /<(?:item|product|row)\b[^>]*>([\s\S]*?)<\/(?:item|product|row)>/gi;
  const blocks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = itemRe.exec(xml)) != null) {
    blocks.push(match[0]!);
    if (blocks.length > MAX_FEED_ROWS) {
      break;
    }
  }
  return blocks;
}

function toMinor(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isSafeInteger(n) && n >= 1 ? n : null;
  }
  const normalized = trimmed.replace(",", ".");
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  const minor = Math.round(amount * 100);
  return Number.isSafeInteger(minor) && minor >= 1 ? minor : null;
}

export function parseSupplierXmlFeed(
  raw: string,
): { ok: true; rows: SupplierFeedRow[] } | { ok: false; error: string } {
  const text = raw.replace(/^\uFEFF/, "").trim();
  if (!text) {
    return { ok: false, error: "XML boş." };
  }
  if (!text.includes("<")) {
    // Yanlışlıkla CSV yüklendiyse kardeş parse'a düş.
    return parseSupplierCsvFeed(text);
  }
  const blocks = extractBlocks(text);
  if (blocks.length < 1) {
    return { ok: false, error: "XML içinde item/product satırı yok." };
  }
  if (blocks.length > MAX_FEED_ROWS) {
    return { ok: false, error: `XML en fazla ${MAX_FEED_ROWS} satır alır.` };
  }
  const rows: SupplierFeedRow[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]!;
    const externalSku = tagValue(block, ["sku", "externalSku", "external_sku", "code"]);
    const title = tagValue(block, ["title", "name", "urunAdi"]);
    const description = tagValue(block, ["description", "desc", "aciklama"]);
    const category = tagValue(block, ["category", "kategori"]);
    const wholesaleRaw = tagValue(block, ["wholesale", "wholesaleMinor", "price", "taban", "cost"]);
    const wholesaleMinor = toMinor(wholesaleRaw);
    if (wholesaleMinor == null) {
      return { ok: false, error: `Satır ${i + 1}: taban fiyat geçersiz.` };
    }
    const stockRaw = tagValue(block, ["stock", "availableQty", "qty", "quantity"]);
    const availableQty = stockRaw && /^\d+$/.test(stockRaw) ? Number(stockRaw) : 0;
    const barcodeRaw = tagValue(block, ["barcode", "barkod"]);
    const msrpRaw = tagValue(block, ["msrp", "msrpMinor", "listPrice"]);
    const msrpMinor = msrpRaw ? toMinor(msrpRaw) : null;
    const desiRaw = tagValue(block, ["desi", "desiGrams", "weight"]);
    const desiGrams = desiRaw && /^\d+$/.test(desiRaw) ? Number(desiRaw) : 0;
    const vatRaw = tagValue(block, ["vat", "vatBps", "kdv"]);
    const vatBps = vatRaw && /^\d+$/.test(vatRaw) ? Number(vatRaw) : 2_000;
    const parsed = parseSupplierFeedRow({
      externalSku: externalSku.toUpperCase(),
      barcode: barcodeRaw || null,
      title,
      description,
      category,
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
