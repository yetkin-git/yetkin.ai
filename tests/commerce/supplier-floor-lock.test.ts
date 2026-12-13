import { describe, expect, it } from "vitest";
import {
  assertSalePriceAboveFloor,
  evaluateSupplierFloorReprice,
  suggestedSaleFromWholesale,
  SUPPLIER_FLOOR_REJECT_MESSAGE,
} from "@/lib/commerce/supplier/floor-lock";
import { evaluateRepriceDecision } from "@/lib/commerce/repricer";

describe("tedarik taban fiyat kilidi", () => {
  it("satış tabanın altındaysa 422 reddeder", () => {
    const denied = assertSalePriceAboveFloor({
      salePriceMinor: 900,
      floorMinor: 1_000,
      floorLocked: true,
    });
    expect(denied).toEqual({
      ok: false,
      status: 422,
      message: SUPPLIER_FLOOR_REJECT_MESSAGE,
    });
  });

  it("satış tabana eşit veya üstündeyse geçer", () => {
    expect(
      assertSalePriceAboveFloor({ salePriceMinor: 1_000, floorMinor: 1_000, floorLocked: true }),
    ).toEqual({ ok: true });
    expect(
      assertSalePriceAboveFloor({ salePriceMinor: 1_500, floorMinor: 1_000, floorLocked: true }),
    ).toEqual({ ok: true });
  });

  it("floorLocked false iken tabanın altına izin verir", () => {
    expect(
      assertSalePriceAboveFloor({ salePriceMinor: 500, floorMinor: 1_000, floorLocked: false }),
    ).toEqual({ ok: true });
  });

  it("marjlı önerilen satış wholesale + bps", () => {
    expect(suggestedSaleFromWholesale(10_000, 1_500)).toBe(11_500);
    expect(suggestedSaleFromWholesale(999, 1_000)).toBe(1_099);
  });

  it("repricer underrcut tabana dayanırsa HOLD_AT_FLOOR", () => {
    const held = evaluateSupplierFloorReprice({
      basePriceMinor: 3_000,
      floorPriceMinor: 1_500,
      competitorPriceMinor: 1_550,
      strategy: "UNDERCUT_STEP",
      stepMinor: 100,
      floorLocked: true,
    });
    expect(held).toEqual({ decision: "HOLD_AT_FLOOR", newPriceMinor: 1_500, alert: null });

    const raw = evaluateRepriceDecision({
      basePriceMinor: 3_000,
      floorPriceMinor: 1_500,
      competitorPriceMinor: 1_550,
      strategy: "UNDERCUT_STEP",
      stepMinor: 100,
    });
    expect(raw.decision).toBe("HOLD_AT_FLOOR");
    expect(raw.newPriceMinor).toBe(1_500);
  });
});
