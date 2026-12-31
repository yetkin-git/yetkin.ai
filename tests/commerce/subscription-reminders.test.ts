import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCommerceSubscriptionReminderMail,
  commerceExpectedRenewalChargeAt,
  commerceReminderBandForPeriodEnd,
  commerceSubscriptionReminderKind,
  runCommerceSubscriptionReminderScan,
} from "@/lib/commerce/subscription-reminders";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  lookupCitizenEmail: vi.fn(),
  sendNoticeSmtp: vi.fn(),
  logEvent: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    commerceSubscription: { findMany: mocks.findMany },
  }),
}));

vi.mock("@/lib/kernel/notice/contact", () => ({
  lookupCitizenEmail: mocks.lookupCitizenEmail,
}));

vi.mock("@/lib/kernel/notice/smtp", () => ({
  sendNoticeSmtp: mocks.sendNoticeSmtp,
}));

vi.mock("@/lib/kernel/observability/log", () => ({
  logEvent: mocks.logEvent,
}));

const ROOT = process.cwd();
const NOW = new Date("2026-12-24T06:00:00.000Z");
const OWNER = "11111111-1111-4111-8111-111111111111";

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function row(over: Record<string, unknown> = {}) {
  return {
    id: "sub-1",
    storeId: "store-1",
    ownerUserId: OWNER,
    status: "ACTIVE",
    listPriceMinor: 149_000,
    expiresAt: new Date("2026-12-31T12:00:00.000Z"),
    trialEndsAt: null,
    currentPeriodEnd: new Date("2026-12-31T12:00:00.000Z"),
    cancelAtPeriodEnd: false,
    autoRenewalAccepted: true,
    autoRenewalConsentAt: new Date("2026-11-01T10:00:00.000Z"),
    paytrUtoken: "utok-1",
    paytrCtoken: "ctok-1",
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://yetkin.test/db");
  vi.stubEnv("NOTICE_SMTP_HOST", "smtp.example.com");
  vi.stubEnv("NOTICE_MAIL_FROM", "yetkin.ai <no-reply@yetkin.ai>");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://yetkin.ai");
  mocks.findMany.mockReset().mockResolvedValue([row()]);
  mocks.lookupCitizenEmail.mockReset().mockResolvedValue("owner@example.com");
  mocks.sendNoticeSmtp.mockReset().mockResolvedValue(undefined);
  mocks.logEvent.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Commerce abonelik hatırlatma penceresi", () => {
  it("Europe/Istanbul takvim günüyle yalnız 7, 3 ve 1 gün kala eşleşir", () => {
    expect(commerceReminderBandForPeriodEnd(new Date("2026-12-31T12:00:00.000Z"), NOW)).toBe(7);
    expect(commerceReminderBandForPeriodEnd(new Date("2026-12-27T12:00:00.000Z"), NOW)).toBe(3);
    expect(commerceReminderBandForPeriodEnd(new Date("2026-12-25T12:00:00.000Z"), NOW)).toBe(1);
    expect(commerceReminderBandForPeriodEnd(new Date("2026-12-26T12:00:00.000Z"), NOW)).toBeNull();
    expect(commerceReminderBandForPeriodEnd(new Date("2026-12-24T12:00:00.000Z"), NOW)).toBeNull();
  });

  it("beklenen çekim tarihi dönem bitişinden sonraki 04:15 Europe/Istanbul yenileme turudur", () => {
    expect(commerceExpectedRenewalChargeAt(new Date("2026-12-31T12:00:00.000Z")).toISOString()).toBe(
      "2027-01-01T01:15:00.000Z",
    );
    expect(commerceExpectedRenewalChargeAt(new Date("2026-12-30T23:00:00.000Z")).toISOString()).toBe(
      "2026-12-31T01:15:00.000Z",
    );
  });

  it("onay, iki kart jetonu ve pozitif tutar birlikte yoksa çekim vaadi üretmez", () => {
    expect(commerceSubscriptionReminderKind(row())).toBe("renewal_charge");
    expect(commerceSubscriptionReminderKind(row({ autoRenewalAccepted: false }))).toBe("access_end");
    expect(commerceSubscriptionReminderKind(row({ autoRenewalConsentAt: null }))).toBe("access_end");
    expect(commerceSubscriptionReminderKind(row({ paytrCtoken: null }))).toBe("access_end");
    expect(commerceSubscriptionReminderKind(row({ paytrUtoken: " " }))).toBe("access_end");
    expect(commerceSubscriptionReminderKind(row({ listPriceMinor: 0 }))).toBe("access_end");
  });

  it("çekim mailinde tarih, tutar ve lisans paneline giden iptal yolu birlikte görünür", () => {
    const mail = buildCommerceSubscriptionReminderMail({
      band: 7,
      kind: "renewal_charge",
      status: "ACTIVE",
      periodEnd: new Date("2026-12-31T12:00:00.000Z"),
      amountMinor: 149_000,
      storeId: "store-1",
    });
    expect(mail.subject).toContain("7 gün kaldı");
    expect(mail.text).toContain("1 Ocak 2027 tarihinde ₺1.490,00 aylık lisans ücreti çekilecek");
    expect(mail.text).toContain("tek tıkla iptal edebilirsin");
    expect(mail.text).toContain("https://yetkin.ai/magazam/store-1/lisans");
  });

  it("onaysız kayıtta tutar ve çekim vaadi yoktur; erişim riski dürüst yazılır", () => {
    const mail = buildCommerceSubscriptionReminderMail({
      band: 3,
      kind: "access_end",
      status: "TRIALING",
      periodEnd: new Date("2026-12-27T12:00:00.000Z"),
      amountMinor: 149_000,
      storeId: "store-1",
    });
    expect(mail.text).toContain("ilk ay tanışma dönemin 27 Aralık 2026 tarihinde bitiyor");
    expect(mail.text).toContain("Dönem sonunda erişimin bitebilir");
    expect(mail.text).not.toContain("₺1.490");
    expect(mail.text).not.toContain("ücreti çekilecek");
    expect(mail.text).toContain("otomatik çekim vaadi taşımaz");
  });

  it("tarama TRIALING/ACTIVE ve iptal edilmemiş kayıtları sorar; yalnız tam pencerede posta gönderir", async () => {
    mocks.findMany.mockResolvedValue([
      row(),
      row({ id: "sub-2", storeId: "store-2", currentPeriodEnd: new Date("2026-12-30T12:00:00.000Z") }),
    ]);
    const result = await runCommerceSubscriptionReminderScan(NOW);
    const query = mocks.findMany.mock.calls[0]?.[0];
    expect(query.where).toMatchObject({
      status: { in: ["TRIALING", "ACTIVE"] },
      cancelAtPeriodEnd: false,
    });
    expect(query.where.OR).toHaveLength(3);
    expect(result).toEqual({ scanned: 2, notified: 1, skipped: 1, reason: "ok" });
    expect(mocks.sendNoticeSmtp).toHaveBeenCalledTimes(1);
    const mail = mocks.sendNoticeSmtp.mock.calls[0]?.[1];
    expect(mail.to).toBe("owner@example.com");
    expect(mail.text).toContain("1 Ocak 2027 tarihinde ₺1.490,00 aylık lisans ücreti çekilecek");
  });

  it("iptal bayraklı satır geri dönerse bile hatırlatma göndermez", async () => {
    mocks.findMany.mockResolvedValue([row({ cancelAtPeriodEnd: true })]);
    const result = await runCommerceSubscriptionReminderScan(NOW);
    expect(result).toEqual({ scanned: 1, notified: 0, skipped: 1, reason: "ok" });
    expect(mocks.sendNoticeSmtp).not.toHaveBeenCalled();
  });

  it("SMTP yapılandırması yoksa taramaya başlamadan mail-unconfigured döner", async () => {
    vi.stubEnv("NOTICE_SMTP_HOST", "");
    const result = await runCommerceSubscriptionReminderScan(NOW);
    expect(result).toEqual({ scanned: 0, notified: 0, skipped: 0, reason: "mail-unconfigured" });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("veritabanı yoksa no-database döner", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const result = await runCommerceSubscriptionReminderScan(NOW);
    expect(result).toEqual({ scanned: 0, notified: 0, skipped: 0, reason: "no-database" });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("günlük 09:00 Europe/Istanbul Inngest işi kayıtlıdır", () => {
    const jobs = readSrc("lib/kernel/jobs/inngest.ts");
    expect(jobs).toContain('id: "commerce-subscription-reminders"');
    expect(jobs).toContain('cron: "TZ=Europe/Istanbul 0 9 * * *"');
    expect(jobs).toContain("runCommerceSubscriptionReminderScan");
    expect(jobs).toContain("commerceSubscriptionReminders,");
  });
});
