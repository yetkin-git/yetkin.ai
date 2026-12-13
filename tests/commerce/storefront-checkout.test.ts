import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyCoupon } from "@/lib/commerce/storefront-coupon";
import { assertCommerceFeature } from "@/lib/commerce/plan-gates";

const ROOT = join(process.cwd());

describe("storefront checkout kapıları", () => {
  it("STARTER byoPos fail-closed", () => {
    const gate = assertCommerceFeature("STARTER", "byoPos");
    expect(gate.ok).toBe(false);
    if (gate.ok) {
      return;
    }
    expect(gate.status).toBe(403);
  });

  it("kupon + floor checkout motorunda zorunlu (respectFloor)", () => {
    const result = applyCoupon({
      lines: [{ variantId: "v1", qty: 1, unitPriceMinor: 10_000 }],
      floors: [{ variantId: "v1", manualFloorMinor: 9_500 }],
      coupon: {
        code: "INDIRIM20",
        type: "PERCENT_BPS",
        value: 2_000,
        minSubtotalMinor: 0,
        maxRedemptions: null,
        redeemedCount: 0,
        startsAt: new Date("2026-01-01T00:00:00.000Z"),
        endsAt: null,
        active: true,
        respectFloor: true,
      },
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.totalMinor).toBe(9_500);
    expect(result.floorClamped).toBe(true);
  });

  it("checkout rotası public + rate-limit + idempotency", () => {
    const route = readFileSync(
      join(ROOT, "app/api/commerce/storefront/[slug]/checkout/route.ts"),
      "utf8",
    );
    expect(route).toContain('auth = "public"');
    expect(route).toContain("storefrontCheckoutIp");
    expect(route).toContain("readIdempotencyKey");
    expect(route).toContain("settleHttpIdempotency");
    expect(route).not.toContain("@/lib/commerce/paytr-license-bridge");
    expect(route).not.toContain("createPaymentOrder");
  });

  it("checkout servisi platform kasasına yazmaz", () => {
    const source = readFileSync(join(ROOT, "lib/commerce/storefront-pos/checkout.ts"), "utf8");
    expect(source).toContain('channel: "OWN_STORE"');
    expect(source).toContain("platformWalletTouched: false");
    expect(source).toContain("manualFloorMinor");
    expect(source).toContain("applyCoupon");
    expect(source).not.toContain("@/lib/commerce/paytr-license-bridge");
    expect(source).not.toContain("createPaymentOrder");
    expect(source).not.toContain("getPaytrCheckoutCredentials");
    expect(source).not.toContain("PAYTR_MERCHANT_ID");
  });

  it("auth haritası ve web-only yazma yolları kayıtlı", () => {
    const authMap = readFileSync(join(ROOT, "lib/kernel/security/route-auth-map.ts"), "utf8");
    const writes = readFileSync(join(ROOT, "lib/kernel/http/web-only-write-routes.ts"), "utf8");
    expect(authMap).toContain('"/api/commerce/storefront/[slug]/checkout": "public"');
    expect(authMap).toContain('"/api/commerce/stores/[storeId]/pos": "session"');
    expect(writes).toContain("/api/commerce/storefront/[slug]/checkout");
    expect(writes).toContain("/api/commerce/stores/[storeId]/pos");
  });
});
