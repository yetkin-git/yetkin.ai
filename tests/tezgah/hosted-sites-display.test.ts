import { describe, expect, it } from "vitest";
import {
  HOSTED_SITE_INDEFINITE_END_LABEL,
  HOSTED_SITE_UNLIMITED_REVISION_LABEL,
  formatHostedRevisionQuotaRemaining,
  formatHostedSubscriptionEndsAt,
} from "@/lib/tezgah/hosting/site-display";

describe("hosted site display labels", () => {
  it("revizyon: normal sayı, eşiğin üstü ve null → Sınırsız", () => {
    expect(formatHostedRevisionQuotaRemaining(0)).toBe("0");
    expect(formatHostedRevisionQuotaRemaining(5)).toBe("5");
    expect(formatHostedRevisionQuotaRemaining(40)).toBe("40");
    expect(formatHostedRevisionQuotaRemaining(999)).toBe("999");
    expect(formatHostedRevisionQuotaRemaining(1000)).toBe(HOSTED_SITE_UNLIMITED_REVISION_LABEL);
    expect(formatHostedRevisionQuotaRemaining(999_999)).toBe(HOSTED_SITE_UNLIMITED_REVISION_LABEL);
    expect(formatHostedRevisionQuotaRemaining(null)).toBe(HOSTED_SITE_UNLIMITED_REVISION_LABEL);
    expect(formatHostedRevisionQuotaRemaining(undefined)).toBe(HOSTED_SITE_UNLIMITED_REVISION_LABEL);
  });

  it("bitiş: yok/bozuk → —, yıl ≥ 9999 → Süresiz, aksi halde tr-TR tarih", () => {
    expect(formatHostedSubscriptionEndsAt(null)).toBe("—");
    expect(formatHostedSubscriptionEndsAt(undefined)).toBe("—");
    expect(formatHostedSubscriptionEndsAt("not-a-date")).toBe("—");
    expect(formatHostedSubscriptionEndsAt("9999-12-31T00:00:00.000Z")).toBe(
      HOSTED_SITE_INDEFINITE_END_LABEL,
    );
    expect(formatHostedSubscriptionEndsAt("9999-01-01T00:00:00.000Z")).toBe(
      HOSTED_SITE_INDEFINITE_END_LABEL,
    );
    expect(formatHostedSubscriptionEndsAt("2026-12-07T10:00:00.000Z")).toMatch(/2026/);
    expect(formatHostedSubscriptionEndsAt("2026-12-07T10:00:00.000Z")).not.toBe(
      HOSTED_SITE_INDEFINITE_END_LABEL,
    );
  });
});
