/**
 * Tedarikçi taban fiyat kilidi.
 * wholesaleMinor → manualFloorMinor; satış fiyatı tabanın altına inemez.
 * floorLocked=false yalnız GROWTH+ ve açık onay ile (çağıran taraf doğrular).
 */

import "server-only";

import { evaluateRepriceDecision } from "@/lib/commerce/repricer";
import { commerceFail, type CommerceFailure } from "@/lib/commerce/types";
import { getPrisma } from "@/lib/kernel/db";

export const SUPPLIER_FLOOR_REJECT_MESSAGE =
  "Satış fiyatı tedarikçi taban fiyatının altına inemez.";

/** Saf kapı: sale < floor → red. floorLocked false ise geçer. */
export function assertSalePriceAboveFloor(input: {
  salePriceMinor: number;
  floorMinor: number;
  floorLocked?: boolean;
}): { ok: true } | { ok: false; status: 422; message: string } {
  if (input.floorLocked === false) {
    return { ok: true };
  }
  if (!Number.isInteger(input.salePriceMinor) || input.salePriceMinor < 1) {
    return { ok: false, status: 422, message: "Satış fiyatı kuruş tam sayısı olmalıdır." };
  }
  if (!Number.isInteger(input.floorMinor) || input.floorMinor < 1) {
    return { ok: false, status: 422, message: "Taban fiyat geçersiz." };
  }
  if (input.salePriceMinor < input.floorMinor) {
    return { ok: false, status: 422, message: SUPPLIER_FLOOR_REJECT_MESSAGE };
  }
  return { ok: true };
}

/** Aktarımda önerilen satış: wholesale + marj (bps). */
export function suggestedSaleFromWholesale(wholesaleMinor: number, targetMarginBps: number): number {
  if (!Number.isInteger(wholesaleMinor) || wholesaleMinor < 1) {
    return wholesaleMinor;
  }
  if (!Number.isInteger(targetMarginBps) || targetMarginBps < 0) {
    return wholesaleMinor;
  }
  const bump = Math.ceil((wholesaleMinor * targetMarginBps) / 10_000);
  return wholesaleMinor + bump;
}

/**
 * Repricer kararında floorLocked iken tabanın altına inilmez.
 * Saf test: HOLD_AT_FLOOR.
 */
export function evaluateSupplierFloorReprice(input: {
  basePriceMinor: number;
  floorPriceMinor: number;
  competitorPriceMinor: number | null;
  strategy?: "FIXED" | "UNDERCUT_STEP" | "MATCH_LOWEST";
  stepMinor?: number;
  floorLocked?: boolean;
}) {
  const decision = evaluateRepriceDecision({
    basePriceMinor: input.basePriceMinor,
    floorPriceMinor: input.floorPriceMinor,
    competitorPriceMinor: input.competitorPriceMinor,
    strategy: input.strategy ?? "UNDERCUT_STEP",
    stepMinor: input.stepMinor ?? 100,
  });
  if (input.floorLocked === false) {
    return decision;
  }
  if (decision.newPriceMinor < input.floorPriceMinor) {
    return {
      decision: "HOLD_AT_FLOOR" as const,
      newPriceMinor: input.floorPriceMinor,
      alert: null,
    };
  }
  return decision;
}

/**
 * Varyant fiyat PATCH kapısı. SUPPLIER_FEED + floorLocked ürünlerde
 * amountMinor tabanın altına yazılamaz.
 */
export async function assertVariantSalePriceFloor(
  storeId: string,
  variantId: string,
  amountMinor: number | null,
): Promise<CommerceFailure | null> {
  if (amountMinor == null) {
    return null;
  }
  const prisma = getPrisma();
  const variant = await prisma.commerceVariant.findFirst({
    where: { id: variantId, storeId },
    select: {
      product: {
        select: {
          source: true,
          supplierLinkId: true,
          supplierLink: {
            select: {
              floorLocked: true,
              catalogItem: { select: { wholesaleMinor: true } },
            },
          },
        },
      },
    },
  });
  if (!variant?.product?.supplierLinkId || variant.product.source !== "SUPPLIER_FEED") {
    return null;
  }
  const link = variant.product.supplierLink;
  if (!link || link.floorLocked !== true) {
    return null;
  }
  const floor = link.catalogItem?.wholesaleMinor;
  if (floor == null || floor < 1) {
    return null;
  }
  const gate = assertSalePriceAboveFloor({
    salePriceMinor: amountMinor,
    floorMinor: floor,
    floorLocked: true,
  });
  if (!gate.ok) {
    return commerceFail(gate.status, gate.message);
  }
  return null;
}
