import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadVerifiedGuestPurchase } from "@/lib/kernel/payments/verified-purchase";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    paymentOrder: { findUnique: mocks.findUnique },
  }),
}));

const ROOT = process.cwd();
const MERCHANT_OID = "TZGUEST0123456789";

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function clearedGuestOrder(over: Record<string, unknown> = {}) {
  return {
    merchantOid: MERCHANT_OID,
    guestEmail: "misafir@example.com",
    userId: null,
    purpose: "tezgah-license:tezgah-pro",
    orderPurpose: "TEZGAH_PRO",
    status: "CLEARED",
    amountMinor: 59_000,
    currencyCode: "TRY",
    claimMailSentAt: null,
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://yetkin.test/db");
  mocks.findUnique.mockReset().mockResolvedValue(clearedGuestOrder());
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("misafir Tezgâh Pro claim postası doğruluğu", () => {
  it("claimMailSentAt yoksa ödeme doğrulanır ama posta gönderildi sayılmaz", async () => {
    const result = await loadVerifiedGuestPurchase({ merchantOid: MERCHANT_OID });
    expect(result).toMatchObject({
      merchantOid: MERCHANT_OID,
      amountMinor: 59_000,
      currencyCode: "TRY",
      claimMailSent: false,
    });
    expect(mocks.findUnique.mock.calls[0]?.[0]?.select).toMatchObject({ claimMailSentAt: true });
  });

  it("claimMailSentAt varsa posta gönderim kanıtı true döner", async () => {
    mocks.findUnique.mockResolvedValue(clearedGuestOrder({ claimMailSentAt: new Date("2026-12-20T09:00:00Z") }));
    const result = await loadVerifiedGuestPurchase({ merchantOid: MERCHANT_OID });
    expect(result?.claimMailSent).toBe(true);
  });

  it("satış yüzeyi posta kanıtı yoksa gönderildi iddiası basmaz ve destek yolu verir", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(page).toContain("guestVerified?.claimMailSent === true");
    expect(page).toContain('data-claim-mail-sent={guestClaimMailSent ? "1" : "0"}');
    expect(page).toContain("aktivasyon e-postası henüz doğrulanamadı");
    expect(page).toContain("spam klasörünü kontrol et");
    expect(page).toContain('href="/iletisim"');

    const signal = readSrc("components/tezgah/guest-return-signal.tsx");
    expect(signal).toContain("destekle iletişime geç");
    expect(signal).toContain('href="/iletisim"');
  });
});
