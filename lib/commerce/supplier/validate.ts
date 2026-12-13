/**
 * Tedarik feed satırı ve aktarım gövdesi doğrulama.
 */

import { createHash } from "node:crypto";
import { parseBarcode, parseSku } from "@/lib/commerce/validate";
import {
  SUPPLIER_FEED_FORMATS,
  type SupplierCatalogAttribute,
  type SupplierFeedFormat,
  type SupplierFeedRow,
} from "@/lib/commerce/supplier/types";
import { digitsOnly, isValidTckn, isValidVkn } from "@/lib/kernel/identity/tckn-vkn";
import { sha256Hex } from "@/lib/kernel/crypto/sha256";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HTTPS_RE = /^https:\/\/[^\s]{1,480}$/i;

export function isSupplierFeedFormat(value: unknown): value is SupplierFeedFormat {
  return typeof value === "string" && (SUPPLIER_FEED_FORMATS as readonly string[]).includes(value);
}

export function parseContactEmail(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const email = value.trim().toLowerCase().slice(0, 160);
  if (!email || !EMAIL_RE.test(email)) {
    return null;
  }
  return email;
}

export function parseOptionalHttpsUrl(value: unknown): string | null | undefined {
  if (value == null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const url = value.trim().slice(0, 500);
  if (!HTTPS_RE.test(url)) {
    return undefined;
  }
  return url;
}

export function parseDisplayName(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const name = value.trim().slice(0, 120);
  return name.length >= 2 ? name : null;
}

export function parseOptionalPhone(value: unknown): string | null | undefined {
  if (value == null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const phone = value.trim().slice(0, 20);
  if (!/^[0-9+()\s-]{7,20}$/.test(phone)) {
    return undefined;
  }
  return phone;
}

export function parseCategorySummary(value: unknown): string | null {
  if (value == null || value === "") {
    return "";
  }
  if (typeof value !== "string") {
    return null;
  }
  return value.trim().slice(0, 120);
}

export function parseCity(value: unknown): string | null {
  if (value == null || value === "") {
    return "";
  }
  if (typeof value !== "string") {
    return null;
  }
  return value.trim().slice(0, 60);
}

export function parseIsPublicDirectory(value: unknown): boolean | undefined {
  if (value == null) {
    return undefined;
  }
  if (typeof value === "boolean") {
    return value;
  }
  return undefined;
}

/** VKN (10) / TCKN (11) — checksum sonrası hash+hint; ham numara saklanmaz. */
export function sealSupplierTaxId(digits: string): { taxIdHash: string; taxIdHint: string } {
  return {
    taxIdHash: sha256Hex(digits),
    taxIdHint: digits.slice(-4),
  };
}

/**
 * İsteğe bağlı vergi kimliği.
 * - alan yok → omit
 * - null / "" → clear
 * - rakam dizgesi → checksum + seal
 */
export function parseOptionalTaxId(
  value: unknown,
):
  | { ok: true; omit: true }
  | { ok: true; clear: true }
  | { ok: true; clear: false; taxIdHash: string; taxIdHint: string; taxVerified: true }
  | { ok: false; error: string } {
  if (value === undefined) {
    return { ok: true, omit: true };
  }
  if (value == null || value === "") {
    return { ok: true, clear: true };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "VKN / TCKN geçersiz." };
  }
  const digits = digitsOnly(value);
  if (digits.length === 10) {
    if (!isValidVkn(digits)) {
      return { ok: false, error: "VKN 10 hane ve geçerli olmalıdır." };
    }
    return { ok: true, clear: false, ...sealSupplierTaxId(digits), taxVerified: true };
  }
  if (digits.length === 11) {
    if (!isValidTckn(digits)) {
      return { ok: false, error: "TCKN 11 hane ve geçerli olmalıdır." };
    }
    return { ok: true, clear: false, ...sealSupplierTaxId(digits), taxVerified: true };
  }
  return { ok: false, error: "VKN 10 veya TCKN 11 hane olmalıdır." };
}

function intField(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    return null;
  }
  return value;
}

function parseAttributes(value: unknown): SupplierCatalogAttribute[] | null {
  if (value == null) {
    return [];
  }
  if (!Array.isArray(value)) {
    return null;
  }
  const rows: SupplierCatalogAttribute[] = [];
  for (const item of value) {
    if (item == null || typeof item !== "object" || Array.isArray(item)) {
      return null;
    }
    const row = item as Record<string, unknown>;
    const column = typeof row.column === "string" ? row.column.trim().slice(0, 80) : "";
    const cell = typeof row.value === "string" ? row.value.trim().slice(0, 200) : "";
    if (!column || !cell) {
      return null;
    }
    rows.push({ column, value: cell });
  }
  return rows.slice(0, 40);
}

function parseImageUrls(value: unknown): string[] | null {
  if (value == null) {
    return [];
  }
  if (!Array.isArray(value)) {
    return null;
  }
  const urls: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      return null;
    }
    const url = item.trim().slice(0, 500);
    if (!url || !HTTPS_RE.test(url)) {
      return null;
    }
    urls.push(url);
  }
  return urls.slice(0, 12);
}

/** Feed satırı doğrula. wholesaleMinor kuruş; 0 kabul edilmez. */
export function parseSupplierFeedRow(raw: unknown): { ok: true; value: SupplierFeedRow } | { ok: false; error: string } {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Feed satırı geçersiz." };
  }
  const body = raw as Record<string, unknown>;
  const skuRaw = typeof body.externalSku === "string" ? body.externalSku : typeof body.sku === "string" ? body.sku : "";
  const externalSku = parseSku(skuRaw.toUpperCase());
  if (!externalSku) {
    return { ok: false, error: "Harici SKU büyük harf, rakam ve . _ - içerir." };
  }
  let barcode: string | null = null;
  if (body.barcode != null && body.barcode !== "") {
    barcode = typeof body.barcode === "string" ? parseBarcode(body.barcode) : null;
    if (!barcode) {
      return { ok: false, error: "Barkod 8, 12, 13 veya 14 rakam olmalıdır." };
    }
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 8_000) : "";
  const category = typeof body.category === "string" ? body.category.trim().slice(0, 80) : "";
  if (!title || !description || !category) {
    return { ok: false, error: "Başlık, açıklama ve kategori zorunludur." };
  }
  const wholesaleMinor = intField(body.wholesaleMinor, 1, 2_147_483_647);
  if (wholesaleMinor == null) {
    return { ok: false, error: "Taban fiyat kuruş tam sayısı olmalıdır." };
  }
  const msrpMinor =
    body.msrpMinor == null || body.msrpMinor === ""
      ? null
      : intField(body.msrpMinor, 1, 2_147_483_647);
  if (body.msrpMinor != null && body.msrpMinor !== "" && msrpMinor == null) {
    return { ok: false, error: "MSRP kuruş tam sayısı olmalıdır." };
  }
  const availableQty = body.availableQty == null ? 0 : intField(body.availableQty, 0, 2_147_483_647);
  if (availableQty == null) {
    return { ok: false, error: "Ayna stok adedi geçersiz." };
  }
  const desiGrams = body.desiGrams == null ? 0 : intField(body.desiGrams, 0, 2_147_483_647);
  if (desiGrams == null) {
    return { ok: false, error: "Desi gram geçersiz." };
  }
  const vatBps = body.vatBps == null ? 2_000 : intField(body.vatBps, 0, 10_000);
  if (vatBps == null) {
    return { ok: false, error: "KDV baz puanı geçersiz." };
  }
  const attributes = parseAttributes(body.attributes);
  if (!attributes) {
    return { ok: false, error: "Özellik listesi geçersiz." };
  }
  const imageUrls = parseImageUrls(body.imageUrls);
  if (!imageUrls) {
    return { ok: false, error: "Görsel adresleri https olmalıdır." };
  }
  return {
    ok: true,
    value: {
      externalSku,
      barcode,
      title,
      description,
      category,
      attributes,
      imageUrls,
      wholesaleMinor,
      msrpMinor,
      availableQty,
      desiGrams,
      vatBps,
    },
  };
}

/** İçerik hash — özgünleştirme / diff için. Fiyat ve stok hash'e girmez. */
export function supplierContentHash(row: Pick<SupplierFeedRow, "title" | "description" | "category" | "attributes">): string {
  const normalized = JSON.stringify({
    title: row.title.trim().toLocaleLowerCase("tr-TR"),
    description: row.description.trim().toLocaleLowerCase("tr-TR"),
    category: row.category.trim().toLocaleLowerCase("tr-TR"),
    attributes: row.attributes.map((a) => ({ column: a.column, value: a.value })),
  });
  return createHash("sha256").update(normalized).digest("hex");
}

/** Sprint 1 stub: başlık/açıklamaya satıcı öneki; LLM yok. */
export function stubRewriteCatalogCopy(input: {
  title: string;
  description: string;
  category: string;
}): { title: string; description: string; rewrittenHash: string } {
  const title = input.title.trim().slice(0, 200);
  const description = input.description.trim().slice(0, 8_000);
  const rewrittenTitle = title.length > 190 ? title : `${title}`.slice(0, 200);
  const rewrittenDescription = description;
  const rewrittenHash = supplierContentHash({
    title: rewrittenTitle,
    description: rewrittenDescription,
    category: input.category,
    attributes: [],
  });
  return { title: rewrittenTitle, description: rewrittenDescription, rewrittenHash };
}

export function parseImportBody(raw: unknown):
  | {
      ok: true;
      value: {
        catalogItemId: string;
        targetMarginBps: number;
        salePriceMinor: number | null;
        floorLocked: boolean;
      };
    }
  | { ok: false; error: string } {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Aktarım gövdesi geçersiz." };
  }
  const body = raw as Record<string, unknown>;
  const catalogItemId = typeof body.catalogItemId === "string" ? body.catalogItemId.trim() : "";
  if (!catalogItemId || catalogItemId.length > 64) {
    return { ok: false, error: "Katalog kalemi seçilmelidir." };
  }
  const targetMarginBps = body.targetMarginBps == null ? 1_500 : intField(body.targetMarginBps, 0, 9_000);
  if (targetMarginBps == null) {
    return { ok: false, error: "Hedef marj baz puanı geçersiz." };
  }
  let salePriceMinor: number | null = null;
  if (body.salePriceMinor != null) {
    salePriceMinor = intField(body.salePriceMinor, 1, 2_147_483_647);
    if (salePriceMinor == null) {
      return { ok: false, error: "Satış fiyatı kuruş tam sayısı olmalıdır." };
    }
  }
  const floorLocked = body.floorLocked === false ? false : true;
  return { ok: true, value: { catalogItemId, targetMarginBps, salePriceMinor, floorLocked } };
}
