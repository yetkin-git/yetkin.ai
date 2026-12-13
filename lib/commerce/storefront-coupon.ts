/**
 * Mağaza kupon motoru — saf matematik. Stok düşmez; quote ve checkout aynı kapıyı kullanır.
 */

import { applyDiscount, bpsOf } from "@/lib/commerce/profit";

export const STORE_COUPON_TYPES = ["PERCENT_BPS", "FIXED_MINOR"] as const;
export type StoreCouponType = (typeof STORE_COUPON_TYPES)[number];

export type CouponLineInput = {
  variantId: string;
  qty: number;
  unitPriceMinor: number;
};

export type CouponFloorInput = {
  variantId: string;
  /** Birim taban fiyat (kuruş). Yoksa satır floorsız sayılır. */
  manualFloorMinor: number;
};

export type CouponSnapshot = {
  code: string;
  type: StoreCouponType;
  value: number;
  minSubtotalMinor: number;
  maxRedemptions: number | null;
  redeemedCount: number;
  startsAt: Date | string;
  endsAt: Date | string | null;
  active: boolean;
  respectFloor: boolean;
};

export type ApplyCouponOk = {
  ok: true;
  code: string;
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
  floorSumMinor: number;
  floorClamped: boolean;
};

export type ApplyCouponFail = {
  ok: false;
  error: string;
};

export function normalizeCouponCode(raw: string): string {
  return raw.replace(/\s+/g, "").trim().toLocaleUpperCase("tr-TR").slice(0, 32);
}

export function isStoreCouponType(value: unknown): value is StoreCouponType {
  return typeof value === "string" && (STORE_COUPON_TYPES as readonly string[]).includes(value);
}

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function lineSubtotal(lines: readonly CouponLineInput[]): number {
  let sum = 0;
  for (const line of lines) {
    if (!Number.isInteger(line.qty) || line.qty < 1) {
      return -1;
    }
    if (!Number.isInteger(line.unitPriceMinor) || line.unitPriceMinor < 0) {
      return -1;
    }
    sum += line.unitPriceMinor * line.qty;
  }
  return sum;
}

function floorSum(lines: readonly CouponLineInput[], floors: readonly CouponFloorInput[]): number {
  const byVariant = new Map(floors.map((row) => [row.variantId, row.manualFloorMinor]));
  let sum = 0;
  for (const line of lines) {
    const floor = byVariant.get(line.variantId);
    if (floor == null) {
      continue;
    }
    if (!Number.isInteger(floor) || floor < 0) {
      continue;
    }
    sum += floor * line.qty;
  }
  return sum;
}

function rawDiscountMinor(subtotalMinor: number, coupon: CouponSnapshot): number {
  if (coupon.type === "PERCENT_BPS") {
    return bpsOf(subtotalMinor, coupon.value);
  }
  return Math.min(subtotalMinor, Math.max(0, coupon.value));
}

/**
 * Kuponu satırlara uygular. `respectFloor` iken net tutar taban toplamının altına inmez
 * (indirim kısılır). Taban tüm satırı yutuyorsa hata döner.
 */
export function applyCoupon(input: {
  lines: readonly CouponLineInput[];
  coupon: CouponSnapshot;
  floors?: readonly CouponFloorInput[];
  now?: Date;
}): ApplyCouponOk | ApplyCouponFail {
  const now = input.now ?? new Date();
  if (!input.coupon.active) {
    return { ok: false, error: "Bu kupon kapalı." };
  }
  const startsAt = asDate(input.coupon.startsAt);
  if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() > now.getTime()) {
    return { ok: false, error: "Bu kupon henüz başlamadı." };
  }
  if (input.coupon.endsAt != null) {
    const endsAt = asDate(input.coupon.endsAt);
    if (Number.isNaN(endsAt.getTime()) || endsAt.getTime() < now.getTime()) {
      return { ok: false, error: "Bu kuponun süresi doldu." };
    }
  }
  if (
    input.coupon.maxRedemptions != null &&
    input.coupon.redeemedCount >= input.coupon.maxRedemptions
  ) {
    return { ok: false, error: "Bu kuponun kullanım hakkı doldu." };
  }
  if (input.lines.length === 0) {
    return { ok: false, error: "Sepet boş." };
  }
  const subtotalMinor = lineSubtotal(input.lines);
  if (subtotalMinor < 0) {
    return { ok: false, error: "Satır tutarı geçersiz." };
  }
  if (subtotalMinor < input.coupon.minSubtotalMinor) {
    return { ok: false, error: "Sepet tutarı kupon eşiğinin altında." };
  }
  if (input.coupon.type === "PERCENT_BPS") {
    if (!Number.isInteger(input.coupon.value) || input.coupon.value < 1 || input.coupon.value > 10_000) {
      return { ok: false, error: "Yüzde indirim geçersiz." };
    }
  } else if (!Number.isInteger(input.coupon.value) || input.coupon.value < 1) {
    return { ok: false, error: "Sabit indirim geçersiz." };
  }

  let discountMinor = rawDiscountMinor(subtotalMinor, input.coupon);
  const floors = input.floors ?? [];
  const floorSumMinor = floorSum(input.lines, floors);
  let floorClamped = false;

  if (input.coupon.respectFloor && floorSumMinor > 0) {
    const maxDiscount = Math.max(0, subtotalMinor - floorSumMinor);
    if (discountMinor > maxDiscount) {
      discountMinor = maxDiscount;
      floorClamped = true;
    }
    if (discountMinor <= 0 && rawDiscountMinor(subtotalMinor, input.coupon) > 0) {
      return {
        ok: false,
        error: "İndirim taban fiyatın altına inemez.",
      };
    }
  }

  const totalMinor = subtotalMinor - discountMinor;
  return {
    ok: true,
    code: normalizeCouponCode(input.coupon.code),
    subtotalMinor,
    discountMinor,
    totalMinor,
    floorSumMinor,
    floorClamped,
  };
}

/** Yüzde kupon için satır birim fiyatına aynı bps uygula (önizleme). */
export function previewUnitAfterPercent(unitPriceMinor: number, discountBps: number): number {
  return applyDiscount(unitPriceMinor, discountBps);
}
