/**
 * Kayıtsız sanal POS komisyon denetimi. Kuruş matematiği; DB yok.
 */

import { formatMinorCompact } from "@/lib/kernel/money/format";
import { parsePercentInput, parseTlInput, tlToMinor } from "@/lib/commerce/marketplace-profit-audit";

export const POS_FEE_AUDIT_PATH = "/sanal-pos-komisyon-hesaplama" as const;

export const POS_PROVIDERS = [
  { id: "paytr", label: "PayTR" },
  { id: "iyzico", label: "iyzico" },
  { id: "param", label: "Param" },
  { id: "other", label: "Diğer" },
] as const;

export type PosProviderId = (typeof POS_PROVIDERS)[number]["id"];

/** Tahmini tek çekim oranı (%). Satıcı paneli oranı yazar. */
const RATE_PRESET_PERCENT: Record<PosProviderId, number> = {
  paytr: 2.99,
  iyzico: 3.29,
  param: 2.79,
  other: 3.0,
};

/** Tahmini sabit işlem ücreti (TL). */
const FIXED_PRESET_TL: Record<PosProviderId, number> = {
  paytr: 0.25,
  iyzico: 0.25,
  param: 0.0,
  other: 0.25,
};

export const POS_FEE_PRESET_NOTE =
  "Tahmini oran. POS panelindeki komisyon ve sabit ücreti yazabilirsin." as const;

export const POS_FEE_CTA = "E-ticaret planlarını incele" as const;
export const POS_FEE_FORMULA_LINE =
  "Net tahsilat; satıştan yüzde komisyon ve sabit işlem ücreti düşünce kalır." as const;

export const POS_FEE_ERRORS = {
  provider: "POS sağlayıcısını listeden seç.",
  amount: "Satış tutarını TL olarak yaz.",
  rate: "Komisyon oranını 0 ile 100 arasında yaz.",
  fixed: "Sabit ücreti TL olarak yaz. Yoksa 0 yaz.",
  installments: "Taksit sayısını 1 ile 12 arasında yaz.",
} as const;

export type PosFeeError = keyof typeof POS_FEE_ERRORS;

export type PosFeeAudit = {
  provider: PosProviderId;
  providerLabel: string;
  grossMinor: number;
  rateBps: number;
  percentFeeMinor: number;
  fixedFeeMinor: number;
  /** Taksit çarpanı maliyeti (kuruş). Tek çekimde 0. */
  installmentFeeMinor: number;
  totalFeeMinor: number;
  netMinor: number;
  /** 10000 = %100 efektif maliyet. */
  effectiveCostBps: number;
  grossLabel: string;
  feeLabel: string;
  netLabel: string;
  effectiveCostLabel: string;
};

export type PosFeeAuditOk = { ok: true; audit: PosFeeAudit };
export type PosFeeAuditFail = { ok: false; error: PosFeeError; message: string };

export function suggestPosRatePercent(provider: string): number | null {
  const row = RATE_PRESET_PERCENT[provider as PosProviderId];
  return typeof row === "number" ? row : null;
}

export function suggestPosFixedTl(provider: string): number | null {
  const row = FIXED_PRESET_TL[provider as PosProviderId];
  return typeof row === "number" ? row : null;
}

function providerById(id: string): (typeof POS_PROVIDERS)[number] | null {
  return POS_PROVIDERS.find((row) => row.id === id) ?? null;
}

function formatPosPercent(bps: number): string {
  const whole = Math.trunc(bps / 100);
  const frac = bps % 100;
  const body = frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, "0")}`;
  return `${body} %`;
}

/**
 * Taksit ek maliyeti (kuruş). Tek çekim = 0.
 * Basit sektör modeli: (taksit − 1) × %0,8 gross üzerinden (bps 80).
 */
export function installmentSurchargeMinor(grossMinor: number, installments: number): number {
  if (!Number.isInteger(installments) || installments < 1 || installments > 12) {
    return -1;
  }
  if (installments === 1) {
    return 0;
  }
  const surchargeBps = (installments - 1) * 80;
  return Math.round((grossMinor * surchargeBps) / 10_000);
}

export function auditPosFee(input: {
  provider: string;
  amountRaw: string;
  rateRaw: string;
  fixedRaw: string;
  installmentsRaw: string;
}): PosFeeAuditOk | PosFeeAuditFail {
  const provider = providerById(input.provider);
  if (!provider) {
    return { ok: false, error: "provider", message: POS_FEE_ERRORS.provider };
  }
  const amountTl = parseTlInput(input.amountRaw);
  if (amountTl == null || amountTl <= 0) {
    return { ok: false, error: "amount", message: POS_FEE_ERRORS.amount };
  }
  const ratePercent = parsePercentInput(input.rateRaw);
  if (ratePercent == null) {
    return { ok: false, error: "rate", message: POS_FEE_ERRORS.rate };
  }
  const fixedTl = parseTlInput(input.fixedRaw);
  if (fixedTl == null) {
    return { ok: false, error: "fixed", message: POS_FEE_ERRORS.fixed };
  }
  const installmentsTrimmed = input.installmentsRaw.trim().replace(/\s+/g, "");
  if (!/^\d{1,2}$/.test(installmentsTrimmed)) {
    return { ok: false, error: "installments", message: POS_FEE_ERRORS.installments };
  }
  const installments = Number(installmentsTrimmed);
  if (!Number.isInteger(installments) || installments < 1 || installments > 12) {
    return { ok: false, error: "installments", message: POS_FEE_ERRORS.installments };
  }

  const grossMinor = tlToMinor(amountTl);
  const rateBps = Math.round(ratePercent * 100);
  const percentFeeMinor = Math.round((grossMinor * rateBps) / 10_000);
  const fixedFeeMinor = tlToMinor(fixedTl);
  const installmentFeeMinor = installmentSurchargeMinor(grossMinor, installments);
  if (installmentFeeMinor < 0) {
    return { ok: false, error: "installments", message: POS_FEE_ERRORS.installments };
  }
  const totalFeeMinor = percentFeeMinor + fixedFeeMinor + installmentFeeMinor;
  const netMinor = grossMinor - totalFeeMinor;
  const effectiveCostBps =
    grossMinor === 0 ? 0 : Math.round((totalFeeMinor * 10_000) / grossMinor);

  return {
    ok: true,
    audit: {
      provider: provider.id,
      providerLabel: provider.label,
      grossMinor,
      rateBps,
      percentFeeMinor,
      fixedFeeMinor,
      installmentFeeMinor,
      totalFeeMinor,
      netMinor,
      effectiveCostBps,
      grossLabel: formatMinorCompact(grossMinor, "TRY"),
      feeLabel: formatMinorCompact(totalFeeMinor, "TRY"),
      netLabel: formatMinorCompact(netMinor, "TRY"),
      effectiveCostLabel: formatPosPercent(effectiveCostBps),
    },
  };
}
