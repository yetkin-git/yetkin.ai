import { describe, expect, it } from "vitest";
import {
  applyCoupon,
  normalizeCouponCode,
  previewUnitAfterPercent,
} from "@/lib/commerce/storefront-coupon";
import {
  activeStorefrontPixels,
  hasAnyActivePixel,
  validateStorefrontPixels,
} from "@/lib/commerce/storefront-pixels";

const baseCoupon = {
  code: "INDIRIM10",
  type: "PERCENT_BPS" as const,
  value: 1_000,
  minSubtotalMinor: 0,
  maxRedemptions: null,
  redeemedCount: 0,
  startsAt: new Date("2026-01-01T00:00:00.000Z"),
  endsAt: null,
  active: true,
  respectFloor: true,
};

describe("storefront coupon", () => {
  it("normalizeCouponCode büyük harfe çevirir", () => {
    expect(normalizeCouponCode("  yaz 10 ")).toBe("YAZ10");
  });

  it("yüzde indirimi kuruşta uygular", () => {
    const result = applyCoupon({
      lines: [{ variantId: "v1", qty: 1, unitPriceMinor: 10_000 }],
      coupon: baseCoupon,
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.discountMinor).toBe(1_000);
    expect(result.totalMinor).toBe(9_000);
    expect(result.floorClamped).toBe(false);
  });

  it("respectFloor iken net taban altına inmez", () => {
    const result = applyCoupon({
      lines: [{ variantId: "v1", qty: 1, unitPriceMinor: 10_000 }],
      floors: [{ variantId: "v1", manualFloorMinor: 9_500 }],
      coupon: { ...baseCoupon, value: 2_000 },
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.discountMinor).toBe(500);
    expect(result.totalMinor).toBe(9_500);
    expect(result.floorClamped).toBe(true);
  });

  it("taban tüm indirimi yutunca hata döner", () => {
    const result = applyCoupon({
      lines: [{ variantId: "v1", qty: 1, unitPriceMinor: 10_000 }],
      floors: [{ variantId: "v1", manualFloorMinor: 10_000 }],
      coupon: { ...baseCoupon, value: 1_000 },
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toContain("taban");
  });

  it("sabit indirimi uygular", () => {
    const result = applyCoupon({
      lines: [
        { variantId: "v1", qty: 2, unitPriceMinor: 5_000 },
      ],
      coupon: {
        ...baseCoupon,
        type: "FIXED_MINOR",
        value: 1_500,
        respectFloor: false,
      },
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.subtotalMinor).toBe(10_000);
    expect(result.discountMinor).toBe(1_500);
    expect(result.totalMinor).toBe(8_500);
  });

  it("süresi dolmuş kuponu reddeder", () => {
    const result = applyCoupon({
      lines: [{ variantId: "v1", qty: 1, unitPriceMinor: 10_000 }],
      coupon: {
        ...baseCoupon,
        endsAt: new Date("2026-02-01T00:00:00.000Z"),
      },
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(result.ok).toBe(false);
  });

  it("previewUnitAfterPercent kampanya bps ile uyumludur", () => {
    expect(previewUnitAfterPercent(10_000, 1_000)).toBe(9_000);
  });
});

describe("storefront pixels", () => {
  it("GA4 G- öneki ve Meta/TikTok numerik doğrular", () => {
    const ok = validateStorefrontPixels({
      ga4MeasurementId: "G-ABCDE123",
      metaPixelId: "1234567890",
      tiktokPixelId: "9876543210",
      enabled: true,
    });
    expect(ok.ok).toBe(true);

    const badGa = validateStorefrontPixels({
      ga4MeasurementId: "GTM-ABC",
      metaPixelId: "",
      tiktokPixelId: "",
      enabled: false,
    });
    expect(badGa.ok).toBe(false);

    const badMeta = validateStorefrontPixels({
      ga4MeasurementId: "",
      metaPixelId: "abc",
      tiktokPixelId: "",
      enabled: false,
    });
    expect(badMeta.ok).toBe(false);
  });

  it("enabled=false iken aktif piksel yok", () => {
    const active = activeStorefrontPixels({
      ga4MeasurementId: "G-ABCDE123",
      metaPixelId: "1234567890",
      tiktokPixelId: "",
      enabled: false,
    });
    expect(hasAnyActivePixel(active)).toBe(false);
  });

  it("enabled=true ve geçerli ID varken basılır", () => {
    const active = activeStorefrontPixels({
      ga4MeasurementId: "G-ABCDE123",
      metaPixelId: "",
      tiktokPixelId: "",
      enabled: true,
    });
    expect(active.ga4MeasurementId).toBe("G-ABCDE123");
    expect(hasAnyActivePixel(active)).toBe(true);
  });
});
