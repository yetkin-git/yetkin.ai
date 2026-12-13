/**
 * Kayıtsız desi / kargo maliyeti denetimi. Kuruş matematiği; DB yok.
 * Baremler sektör varsayılanıdır; mağaza tarife satırı değildir.
 */

import { formatMinorCompact } from "@/lib/kernel/money/format";
import { cargoForWeight, type ShippingBand } from "@/lib/commerce/profit";
import { parseTlInput } from "@/lib/commerce/marketplace-profit-audit";

export const DESI_SHIPPING_AUDIT_PATH = "/kargo-desi-hesaplama" as const;

/** 1 desi = 3000 cm³; faturalamada 1 desi ≈ 1000 g eşdeğeri. */
export const CM3_PER_DESI = 3_000;

export const DESI_SHIPPING_CTA = "E-ticaret planlarını incele" as const;
export const DESI_SHIPPING_FORMULA_LINE =
  "Desi; en × boy × yükseklik (cm) ÷ 3000 ile bulunur. Tahmini kargo desi baremine bakar." as const;

/**
 * Varsayılan kargo baremi (gram = desi×1000). Fiyat kuruş.
 * Mağaza `CommerceShippingTariff` yokken kamu hesaplayıcı bunları kullanır.
 */
export const DEFAULT_DESI_SHIPPING_BANDS: readonly ShippingBand[] = [
  { bandMinGrams: 0, bandMaxGrams: 1_000, priceMinor: 5_990 },
  { bandMinGrams: 1_001, bandMaxGrams: 2_000, priceMinor: 7_490 },
  { bandMinGrams: 2_001, bandMaxGrams: 3_000, priceMinor: 8_990 },
  { bandMinGrams: 3_001, bandMaxGrams: 5_000, priceMinor: 11_490 },
  { bandMinGrams: 5_001, bandMaxGrams: 10_000, priceMinor: 16_990 },
  { bandMinGrams: 10_001, bandMaxGrams: 20_000, priceMinor: 24_990 },
  { bandMinGrams: 20_001, bandMaxGrams: 30_000, priceMinor: 34_990 },
] as const;

export const DESI_SHIPPING_ERRORS = {
  length: "Eni cm olarak yaz (1–200).",
  width: "Boyu cm olarak yaz (1–200).",
  height: "Yüksekliği cm olarak yaz (1–200).",
  weight: "Gerçek ağırlığı kg olarak yaz. Bilmiyorsan 0 yaz.",
  band: "Bu desi için varsayılan kargo baremi yok.",
} as const;

export type DesiShippingError = keyof typeof DESI_SHIPPING_ERRORS;

export type DesiShippingAudit = {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumeCm3: number;
  volumetricDesi: number;
  weightKg: number;
  /** Faturalanan desi: hacimsel desi ile kg ağırlığın büyüğü. */
  billableDesi: number;
  billableGrams: number;
  cargoMinor: number;
  cargoLabel: string;
  desiLabel: string;
};

export type DesiShippingAuditOk = { ok: true; audit: DesiShippingAudit };
export type DesiShippingAuditFail = { ok: false; error: DesiShippingError; message: string };

function parseCm(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!trimmed || trimmed.startsWith("-")) {
    return null;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 1 || value > 200) {
    return null;
  }
  return value;
}

function parseWeightKg(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "0") {
    return 0;
  }
  const tl = parseTlInput(raw);
  if (tl == null || tl < 0 || tl > 100) {
    return null;
  }
  return tl;
}

/** Hacimsel desi; en az 0,01. */
export function volumetricDesiFromCm(lengthCm: number, widthCm: number, heightCm: number): number {
  const volumeCm3 = lengthCm * widthCm * heightCm;
  return Math.max(0.01, Math.round((volumeCm3 / CM3_PER_DESI) * 100) / 100);
}

export function billableDesiOf(volumetric: number, weightKg: number): number {
  return Math.max(volumetric, weightKg);
}

export function desiToGrams(desi: number): number {
  return Math.max(0, Math.ceil(desi * 1_000));
}

export function auditDesiShipping(input: {
  lengthRaw: string;
  widthRaw: string;
  heightRaw: string;
  weightRaw: string;
  bands?: readonly ShippingBand[];
}): DesiShippingAuditOk | DesiShippingAuditFail {
  const lengthCm = parseCm(input.lengthRaw);
  if (lengthCm == null) {
    return { ok: false, error: "length", message: DESI_SHIPPING_ERRORS.length };
  }
  const widthCm = parseCm(input.widthRaw);
  if (widthCm == null) {
    return { ok: false, error: "width", message: DESI_SHIPPING_ERRORS.width };
  }
  const heightCm = parseCm(input.heightRaw);
  if (heightCm == null) {
    return { ok: false, error: "height", message: DESI_SHIPPING_ERRORS.height };
  }
  const weightKg = parseWeightKg(input.weightRaw);
  if (weightKg == null) {
    return { ok: false, error: "weight", message: DESI_SHIPPING_ERRORS.weight };
  }

  const volumeCm3 = Math.round(lengthCm * widthCm * heightCm);
  const volumetricDesi = volumetricDesiFromCm(lengthCm, widthCm, heightCm);
  const billableDesi = billableDesiOf(volumetricDesi, weightKg);
  const billableGrams = desiToGrams(billableDesi);
  const bands = input.bands ?? DEFAULT_DESI_SHIPPING_BANDS;
  const cargoMinor = cargoForWeight(bands, billableGrams);
  if (cargoMinor == null) {
    return { ok: false, error: "band", message: DESI_SHIPPING_ERRORS.band };
  }

  const desiLabel =
    Number.isInteger(billableDesi) || Math.abs(billableDesi - Math.round(billableDesi)) < 0.005
      ? String(Math.round(billableDesi))
      : billableDesi.toFixed(2).replace(".", ",");

  return {
    ok: true,
    audit: {
      lengthCm,
      widthCm,
      heightCm,
      volumeCm3,
      volumetricDesi,
      weightKg,
      billableDesi,
      billableGrams,
      cargoMinor,
      cargoLabel: formatMinorCompact(cargoMinor, "TRY"),
      desiLabel,
    },
  };
}
