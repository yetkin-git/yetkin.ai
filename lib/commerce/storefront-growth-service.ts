/**
 * Vitrin pixel + kupon CRUD ve kamu quote. Stok düşmez.
 */

import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import {
  assertCommerceFeature,
  normalizeCommercePlan,
  planGateFailure,
  type CommercePlanFeature,
} from "@/lib/commerce/plan-gates";
import {
  applyCoupon,
  isStoreCouponType,
  normalizeCouponCode,
  type CouponFloorInput,
  type CouponLineInput,
  type StoreCouponType,
} from "@/lib/commerce/storefront-coupon";
import {
  activeStorefrontPixels,
  validateStorefrontPixels,
} from "@/lib/commerce/storefront-pixels";
import { commerceFail, type CommerceFailure, type CommerceResult } from "@/lib/commerce/types";

const MISSING = "Mağaza bulunamadı.";

async function requireOwnedStore(userId: string, storeId: string) {
  return getPrisma().commerceStore.findFirst({
    where: { id: storeId, ownerUserId: userId },
    select: { id: true, planCode: true },
  });
}

/**
 * Pixel/kupon STARTER'da açıktır; ücretli lisans katmanı uygulanmaz
 * (lead magnet + mağaza CRUD STARTER OK).
 */
async function enforceStarterFeature(
  userId: string,
  storeId: string,
  feature: CommercePlanFeature,
): Promise<CommerceFailure | null> {
  const row = await requireOwnedStore(userId, storeId);
  if (!row) {
    return commerceFail(404, MISSING);
  }
  const gate = assertCommerceFeature(normalizeCommercePlan(row.planCode), feature);
  if (!gate.ok) {
    return planGateFailure(gate);
  }
  return null;
}

function mapPixels(row: {
  ga4MeasurementId: string;
  metaPixelId: string;
  tiktokPixelId: string;
  enabled: boolean;
  updatedAt: Date;
}) {
  return {
    ga4MeasurementId: row.ga4MeasurementId,
    metaPixelId: row.metaPixelId,
    tiktokPixelId: row.tiktokPixelId,
    enabled: row.enabled,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCoupon(row: {
  id: string;
  code: string;
  type: StoreCouponType;
  value: number;
  minSubtotalMinor: number;
  maxRedemptions: number | null;
  redeemedCount: number;
  startsAt: Date;
  endsAt: Date | null;
  active: boolean;
  respectFloor: boolean;
  createdAt: Date;
}) {
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    value: row.value,
    minSubtotalMinor: row.minSubtotalMinor,
    maxRedemptions: row.maxRedemptions,
    redeemedCount: row.redeemedCount,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt?.toISOString() ?? null,
    active: row.active,
    respectFloor: row.respectFloor,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getStorePixels(
  userId: string,
  storeId: string,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await requireOwnedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const row = await getPrisma().commerceStorefrontPixels.findUnique({ where: { storeId } });
  return {
    ok: true,
    data: {
      pixels: row
        ? mapPixels(row)
        : {
            ga4MeasurementId: "",
            metaPixelId: "",
            tiktokPixelId: "",
            enabled: false,
            updatedAt: null,
          },
    },
  };
}

export async function patchStorePixels(
  userId: string,
  storeId: string,
  raw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await requireOwnedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const denied = await enforceStarterFeature(userId, storeId, "storePixels");
  if (denied) {
    return denied;
  }
  const parsed = validateStorefrontPixels(raw);
  if (!parsed.ok) {
    return commerceFail(422, parsed.error);
  }
  const row = await getPrisma().commerceStorefrontPixels.upsert({
    where: { storeId },
    create: { storeId, ...parsed.value },
    update: { ...parsed.value },
  });
  return { ok: true, data: { pixels: mapPixels(row) } };
}

export async function listStoreCoupons(
  userId: string,
  storeId: string,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await requireOwnedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const rows = await getPrisma().commerceStoreCoupon.findMany({
    where: { storeId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { ok: true, data: { coupons: rows.map(mapCoupon) } };
}

function parseCouponBody(raw: unknown):
  | {
      ok: true;
      value: {
        code: string;
        type: StoreCouponType;
        value: number;
        minSubtotalMinor: number;
        maxRedemptions: number | null;
        startsAt: Date;
        endsAt: Date | null;
        active: boolean;
        respectFloor: boolean;
      };
    }
  | { ok: false; error: string } {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Kupon gövdesi geçersiz." };
  }
  const body = raw as Record<string, unknown>;
  if (typeof body.code !== "string") {
    return { ok: false, error: "Kupon kodu yaz." };
  }
  const code = normalizeCouponCode(body.code);
  if (code.length < 2) {
    return { ok: false, error: "Kupon kodu en az 2 karakter olmalı." };
  }
  if (!isStoreCouponType(body.type)) {
    return { ok: false, error: "Kupon tipi PERCENT_BPS veya FIXED_MINOR olmalı." };
  }
  const value = typeof body.value === "number" ? body.value : Number(body.value);
  if (!Number.isInteger(value) || value < 1) {
    return { ok: false, error: "İndirim değeri geçersiz." };
  }
  if (body.type === "PERCENT_BPS" && value > 10_000) {
    return { ok: false, error: "Yüzde indirim en fazla %100 (10000 bps)." };
  }
  const minSubtotalMinor =
    body.minSubtotalMinor == null
      ? 0
      : typeof body.minSubtotalMinor === "number"
        ? body.minSubtotalMinor
        : Number(body.minSubtotalMinor);
  if (!Number.isInteger(minSubtotalMinor) || minSubtotalMinor < 0) {
    return { ok: false, error: "Minimum sepet tutarı geçersiz." };
  }
  let maxRedemptions: number | null = null;
  if (body.maxRedemptions != null && body.maxRedemptions !== "") {
    const max =
      typeof body.maxRedemptions === "number" ? body.maxRedemptions : Number(body.maxRedemptions);
    if (!Number.isInteger(max) || max < 1) {
      return { ok: false, error: "Maksimum kullanım geçersiz." };
    }
    maxRedemptions = max;
  }
  if (typeof body.startsAt !== "string" && !(body.startsAt instanceof Date)) {
    return { ok: false, error: "Başlangıç tarihi yaz." };
  }
  const startsAt = body.startsAt instanceof Date ? body.startsAt : new Date(String(body.startsAt));
  if (Number.isNaN(startsAt.getTime())) {
    return { ok: false, error: "Başlangıç tarihi geçersiz." };
  }
  let endsAt: Date | null = null;
  if (body.endsAt != null && body.endsAt !== "") {
    endsAt = body.endsAt instanceof Date ? body.endsAt : new Date(String(body.endsAt));
    if (Number.isNaN(endsAt.getTime())) {
      return { ok: false, error: "Bitiş tarihi geçersiz." };
    }
  }
  return {
    ok: true,
    value: {
      code,
      type: body.type,
      value,
      minSubtotalMinor,
      maxRedemptions,
      startsAt,
      endsAt,
      active: body.active !== false,
      respectFloor: body.respectFloor !== false,
    },
  };
}

export async function createStoreCoupon(
  userId: string,
  storeId: string,
  raw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await requireOwnedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const denied = await enforceStarterFeature(userId, storeId, "storeCoupons");
  if (denied) {
    return denied;
  }
  const parsed = parseCouponBody(raw);
  if (!parsed.ok) {
    return commerceFail(422, parsed.error);
  }
  try {
    const row = await getPrisma().commerceStoreCoupon.create({
      data: { storeId, ...parsed.value },
    });
    return { ok: true, data: { coupon: mapCoupon(row) } };
  } catch {
    return commerceFail(409, "Bu kupon kodu zaten kayıtlı.");
  }
}

export async function patchStoreCoupon(
  userId: string,
  storeId: string,
  couponId: string,
  raw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await requireOwnedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const denied = await enforceStarterFeature(userId, storeId, "storeCoupons");
  if (denied) {
    return denied;
  }
  const existing = await getPrisma().commerceStoreCoupon.findFirst({
    where: { id: couponId, storeId },
  });
  if (!existing) {
    return commerceFail(404, "Kupon bulunamadı.");
  }
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "Kupon gövdesi geçersiz.");
  }
  const body = raw as Record<string, unknown>;
  const data: {
    active?: boolean;
    endsAt?: Date | null;
    maxRedemptions?: number | null;
    minSubtotalMinor?: number;
    respectFloor?: boolean;
    value?: number;
  } = {};
  if ("active" in body) {
    data.active = body.active === true;
  }
  if ("respectFloor" in body) {
    data.respectFloor = body.respectFloor !== false;
  }
  if ("endsAt" in body) {
    if (body.endsAt == null || body.endsAt === "") {
      data.endsAt = null;
    } else {
      const endsAt = body.endsAt instanceof Date ? body.endsAt : new Date(String(body.endsAt));
      if (Number.isNaN(endsAt.getTime())) {
        return commerceFail(422, "Bitiş tarihi geçersiz.");
      }
      data.endsAt = endsAt;
    }
  }
  if ("maxRedemptions" in body) {
    if (body.maxRedemptions == null || body.maxRedemptions === "") {
      data.maxRedemptions = null;
    } else {
      const max =
        typeof body.maxRedemptions === "number" ? body.maxRedemptions : Number(body.maxRedemptions);
      if (!Number.isInteger(max) || max < 1) {
        return commerceFail(422, "Maksimum kullanım geçersiz.");
      }
      data.maxRedemptions = max;
    }
  }
  if ("minSubtotalMinor" in body) {
    const min =
      typeof body.minSubtotalMinor === "number"
        ? body.minSubtotalMinor
        : Number(body.minSubtotalMinor);
    if (!Number.isInteger(min) || min < 0) {
      return commerceFail(422, "Minimum sepet tutarı geçersiz.");
    }
    data.minSubtotalMinor = min;
  }
  if ("value" in body) {
    const value = typeof body.value === "number" ? body.value : Number(body.value);
    if (!Number.isInteger(value) || value < 1) {
      return commerceFail(422, "İndirim değeri geçersiz.");
    }
    if (existing.type === "PERCENT_BPS" && value > 10_000) {
      return commerceFail(422, "Yüzde indirim en fazla %100 (10000 bps).");
    }
    data.value = value;
  }
  const row = await getPrisma().commerceStoreCoupon.update({
    where: { id: couponId },
    data,
  });
  return { ok: true, data: { coupon: mapCoupon(row) } };
}

export async function deleteStoreCoupon(
  userId: string,
  storeId: string,
  couponId: string,
): Promise<CommerceResult<Record<string, unknown>>> {
  const store = await requireOwnedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING);
  }
  const denied = await enforceStarterFeature(userId, storeId, "storeCoupons");
  if (denied) {
    return denied;
  }
  const existing = await getPrisma().commerceStoreCoupon.findFirst({
    where: { id: couponId, storeId },
    select: { id: true },
  });
  if (!existing) {
    return commerceFail(404, "Kupon bulunamadı.");
  }
  await getPrisma().commerceStoreCoupon.delete({ where: { id: couponId } });
  return { ok: true, data: { deleted: true, id: couponId } };
}

function parseQuoteLines(raw: unknown): CouponLineInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 40) {
    return null;
  }
  const lines: CouponLineInput[] = [];
  for (const item of raw) {
    if (item == null || typeof item !== "object" || Array.isArray(item)) {
      return null;
    }
    const row = item as Record<string, unknown>;
    if (typeof row.variantId !== "string" || row.variantId.length < 1) {
      return null;
    }
    const qty = typeof row.qty === "number" ? row.qty : Number(row.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return null;
    }
    lines.push({ variantId: row.variantId, qty, unitPriceMinor: 0 });
  }
  return lines;
}

/**
 * Kamu fiyat önizlemesi. Stok düşmez; tutarlar sunucu fiyatından okunur.
 */
export async function quoteStorefrontBySlug(
  slug: string,
  raw: unknown,
): Promise<CommerceResult<Record<string, unknown>>> {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "İstek geçersiz.");
  }
  const body = raw as Record<string, unknown>;
  const draftLines = parseQuoteLines(body.lines);
  if (!draftLines) {
    return commerceFail(422, "Satır listesi geçersiz.");
  }
  const codeRaw = typeof body.code === "string" ? body.code : "";
  const code = normalizeCouponCode(codeRaw);
  if (code.length < 2) {
    return commerceFail(422, "Kupon kodu yaz.");
  }

  const store = await getPrisma().commerceStore.findUnique({
    where: { slug },
    select: { id: true, status: true },
  });
  if (!store || store.status !== "ACTIVE") {
    return commerceFail(404, "Vitrin bulunamadı.");
  }

  const variantIds = [...new Set(draftLines.map((line) => line.variantId))];
  const variants = await getPrisma().commerceVariant.findMany({
    where: {
      storeId: store.id,
      id: { in: variantIds },
      status: "ACTIVE",
      product: { status: "ACTIVE" },
    },
    select: {
      id: true,
      amountMinor: true,
      channelPriceRules: {
        where: { channel: "OWN_STORE" },
        select: { manualFloorMinor: true },
        take: 1,
      },
    },
  });
  if (variants.length !== variantIds.length) {
    return commerceFail(422, "Satırdaki ürün vitrinde yok.");
  }
  const priceById = new Map(
    variants.map((row) => [row.id, row.amountMinor == null ? null : row.amountMinor]),
  );
  const floors: CouponFloorInput[] = [];
  for (const row of variants) {
    const floor = row.channelPriceRules[0]?.manualFloorMinor;
    if (floor != null && Number.isInteger(floor) && floor >= 0) {
      floors.push({ variantId: row.id, manualFloorMinor: floor });
    }
  }

  const lines: CouponLineInput[] = [];
  for (const draft of draftLines) {
    const unit = priceById.get(draft.variantId);
    if (unit == null) {
      return commerceFail(422, "Satır fiyatı eksik.");
    }
    lines.push({ variantId: draft.variantId, qty: draft.qty, unitPriceMinor: unit });
  }

  const coupon = await getPrisma().commerceStoreCoupon.findUnique({
    where: { storeId_code: { storeId: store.id, code } },
  });
  if (!coupon) {
    return commerceFail(404, "Kupon bulunamadı.");
  }

  const applied = applyCoupon({
    lines,
    floors,
    coupon: {
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      minSubtotalMinor: coupon.minSubtotalMinor,
      maxRedemptions: coupon.maxRedemptions,
      redeemedCount: coupon.redeemedCount,
      startsAt: coupon.startsAt,
      endsAt: coupon.endsAt,
      active: coupon.active,
      respectFloor: coupon.respectFloor,
    },
  });
  if (!applied.ok) {
    return commerceFail(422, applied.error);
  }
  return {
    ok: true,
    data: {
      quote: {
        ...applied,
        stockMutated: false,
      },
    },
  };
}

export async function loadPublicStorefrontPixels(storeId: string) {
  const row = await getPrisma().commerceStorefrontPixels.findUnique({ where: { storeId } });
  if (!row) {
    return null;
  }
  const active = activeStorefrontPixels(row);
  return { enabled: row.enabled, ...active };
}
