import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expireStaleReservations } from "@/lib/tezgah/grant/reservation-ttl";
import { GRANT_REVERIFY_AFTER_DAYS } from "@/lib/yetkinhibe/grant-catalog-core";
import { runGrantCatalogVerify } from "@/lib/yetkinhibe/grant-catalog-verify";

const mocks = vi.hoisted(() => ({
  getPrisma: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: mocks.getPrisma,
}));

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  mocks.getPrisma.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Faz 2B-1 grant bakım DATABASE_URL guard'ları", () => {
  it("tezgah rezerv süpürgesi DB yoksa getPrisma çağırmadan expired=0 döner", async () => {
    await expect(expireStaleReservations()).resolves.toEqual({ expired: 0 });
    expect(mocks.getPrisma).not.toHaveBeenCalled();
  });

  it("hibe katalog doğrulaması DB yoksa getPrisma çağırmadan sıfır sonuç döner", async () => {
    await expect(runGrantCatalogVerify()).resolves.toEqual({
      scanned: 0,
      closedWarnings: 0,
      staleWarnings: 0,
      refreshed: 0,
      refreshFailed: 0,
      quarantined: 0,
      thresholdDays: GRANT_REVERIFY_AFTER_DAYS,
    });
    expect(mocks.getPrisma).not.toHaveBeenCalled();
  });
});
