import { describe, expect, it } from "vitest";
import { computeSupplierTrustScore } from "@/lib/commerce/supplier/trust-score";
import { isValidTckn, isValidVkn } from "@/lib/kernel/identity/tckn-vkn";
import { parseOptionalTaxId, sealSupplierTaxId } from "@/lib/commerce/supplier/validate";

const NOW = "2026-12-13T12:00:00.000Z";

function hoursAgo(hours: number): string {
  return new Date(Date.parse(NOW) - hours * 3_600_000).toISOString();
}

describe("tedarikçi güven skoru", () => {
  it("VKN / TCKN checksum ile taxVerified mühürler; ham numara hash'te kalır", () => {
    expect(isValidVkn("1234567808")).toBe(true);
    expect(isValidTckn("10000000078")).toBe(true);
    const vkn = parseOptionalTaxId("1234567808");
    expect(vkn.ok).toBe(true);
    if (!vkn.ok || "omit" in vkn || vkn.clear) {
      return;
    }
    expect(vkn.taxVerified).toBe(true);
    expect(vkn.taxIdHint).toBe("7808");
    expect(vkn.taxIdHash).toBe(sealSupplierTaxId("1234567808").taxIdHash);
    expect(vkn.taxIdHash).not.toContain("1234567808");

    expect(parseOptionalTaxId("1234567809").ok).toBe(false);
    expect(parseOptionalTaxId("10000000079").ok).toBe(false);
  });

  it("kimlik doğrulanmış tedarikçiye 25 puan verir", () => {
    const verified = computeSupplierTrustScore({
      taxVerified: true,
      lastSyncedAt: null,
      activeItemCount: 0,
      staleItemCount: 0,
      forwards: [],
      now: NOW,
    });
    const plain = computeSupplierTrustScore({
      taxVerified: false,
      lastSyncedAt: null,
      activeItemCount: 0,
      staleItemCount: 0,
      forwards: [],
      now: NOW,
    });
    expect(verified.breakdown.identity).toBe(25);
    expect(plain.breakdown.identity).toBe(0);
    expect(verified.tier).toBe("NEW_SUPPLIER");
  });

  it("feed tazeliği düştükçe puan kaybeder", () => {
    const fresh = computeSupplierTrustScore({
      taxVerified: false,
      lastSyncedAt: hoursAgo(6),
      activeItemCount: 10,
      staleItemCount: 0,
      forwards: [],
      now: NOW,
    });
    const week = computeSupplierTrustScore({
      taxVerified: false,
      lastSyncedAt: hoursAgo(100),
      activeItemCount: 10,
      staleItemCount: 0,
      forwards: [],
      now: NOW,
    });
    const stale = computeSupplierTrustScore({
      taxVerified: false,
      lastSyncedAt: hoursAgo(200),
      activeItemCount: 2,
      staleItemCount: 8,
      forwards: [],
      now: NOW,
    });
    expect(fresh.freshnessLabel).toBe("FRESH_24H");
    expect(week.freshnessLabel).toBe("WEEK");
    expect(stale.freshnessLabel).toBe("STALE");
    expect(fresh.breakdown.freshness).toBeGreaterThan(week.breakdown.freshness);
    expect(week.breakdown.freshness).toBeGreaterThan(stale.breakdown.freshness);
  });

  it("kargo SLA: takip kodu oranı ve ortalama sentAt→ackedAt hesabı", () => {
    const forwards = [
      {
        status: "ACKED" as const,
        cargoTrackingCode: "TRK1",
        sentAt: hoursAgo(30),
        ackedAt: hoursAgo(10),
      },
      {
        status: "ACKED" as const,
        cargoTrackingCode: "TRK2",
        sentAt: hoursAgo(40),
        ackedAt: hoursAgo(16),
      },
      {
        status: "ACKED" as const,
        cargoTrackingCode: "",
        sentAt: hoursAgo(50),
        ackedAt: hoursAgo(20),
      },
      {
        status: "SENT" as const,
        cargoTrackingCode: "",
        sentAt: hoursAgo(5),
        ackedAt: null,
      },
    ];
    const scored = computeSupplierTrustScore({
      taxVerified: true,
      lastSyncedAt: hoursAgo(2),
      activeItemCount: 20,
      staleItemCount: 0,
      forwards,
      now: NOW,
    });
    expect(scored.hasEnoughOrderHistory).toBe(true);
    expect(scored.onTimeRatePct).toBe(67);
    expect(scored.avgShipHours).toBe(24.7);
    expect(scored.breakdown.cargoSla).toBeGreaterThan(0);
  });

  it("yeni tedarikçi: 3 sipariş yokken SLA nötr kalır (haksız ceza yok)", () => {
    const scored = computeSupplierTrustScore({
      taxVerified: false,
      lastSyncedAt: hoursAgo(1),
      activeItemCount: 5,
      staleItemCount: 0,
      forwards: [
        {
          status: "SENT",
          cargoTrackingCode: "",
          sentAt: hoursAgo(10),
          ackedAt: null,
        },
      ],
      now: NOW,
    });
    expect(scored.hasEnoughOrderHistory).toBe(false);
    expect(scored.breakdown.cargoSla).toBe(15);
    expect(scored.tier).toBe("NEW_SUPPLIER");
    expect(scored.autoSuspendedFromDirectory).toBe(false);
  });

  it("FAILED oranı >%25 ise autoSuspendedFromDirectory true üretir", () => {
    const forwards = [
      { status: "FAILED" as const, cargoTrackingCode: "", sentAt: null, ackedAt: null },
      { status: "FAILED" as const, cargoTrackingCode: "", sentAt: null, ackedAt: null },
      { status: "ACKED" as const, cargoTrackingCode: "X", sentAt: hoursAgo(40), ackedAt: hoursAgo(20) },
      { status: "ACKED" as const, cargoTrackingCode: "Y", sentAt: hoursAgo(50), ackedAt: hoursAgo(30) },
    ];
    // 2/4 = 50% > 25%
    const scored = computeSupplierTrustScore({
      taxVerified: true,
      lastSyncedAt: hoursAgo(3),
      activeItemCount: 8,
      staleItemCount: 0,
      forwards,
      now: NOW,
    });
    expect(scored.autoSuspendedFromDirectory).toBe(true);
    expect(scored.tier).toBe("LOW_SLA");
    expect(scored.breakdown.errorRate).toBe(0);
  });

  it("doğrulanmış + taze + iyi SLA → VERIFIED_TOP", () => {
    const forwards = Array.from({ length: 4 }, (_, index) => ({
      status: "ACKED" as const,
      cargoTrackingCode: `TRK${index}`,
      sentAt: hoursAgo(30 + index),
      ackedAt: hoursAgo(10 + index),
    }));
    const scored = computeSupplierTrustScore({
      taxVerified: true,
      lastSyncedAt: hoursAgo(4),
      activeItemCount: 40,
      staleItemCount: 0,
      forwards,
      now: NOW,
    });
    expect(scored.score).toBeGreaterThanOrEqual(80);
    expect(scored.tier).toBe("VERIFIED_TOP");
    expect(scored.autoSuspendedFromDirectory).toBe(false);
  });
});
