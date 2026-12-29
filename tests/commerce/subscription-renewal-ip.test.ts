import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isLoopbackAddress, readOutboundPublicIp, runCommerceSubscriptionRenewalScan } from "@/lib/commerce/subscription-renewal";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  update: vi.fn(),
  userFindUnique: vi.fn(),
  charge: vi.fn(),
  logEvent: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    commerceSubscription: { findMany: mocks.findMany, update: mocks.update },
    user: { findUnique: mocks.userFindUnique },
  }),
}));

vi.mock("@/lib/commerce/paytr-stored-card", () => ({
  chargeStoredPaytrCard: mocks.charge,
}));

vi.mock("@/lib/kernel/observability/log", () => ({
  logEvent: mocks.logEvent,
}));

const ROOT = process.cwd();
const NOW = new Date("2026-11-22T10:00:00Z");
/** Dönem bir saat önce bitti; esneklik penceresi içinde, çekim adayı. */
const ENDED = new Date("2026-11-22T09:00:00Z");

function dueRow(over: Record<string, unknown> = {}) {
  return {
    id: "sub-1",
    storeId: "store-1",
    ownerUserId: "user-1",
    status: "ACTIVE",
    listPriceMinor: 9900,
    expiresAt: ENDED,
    currentPeriodEnd: ENDED,
    trialEndsAt: null,
    cancelAtPeriodEnd: false,
    autoRenewalAccepted: true,
    autoRenewalConsentAt: new Date("2026-10-20T10:00:00Z"),
    paytrUtoken: "utok-1",
    paytrCtoken: "ctok-1",
    dunningAttempts: 0,
    lastDunningAt: null,
    ...over,
  };
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  mocks.findMany.mockReset().mockResolvedValue([dueRow()]);
  mocks.update.mockReset().mockResolvedValue({});
  mocks.userFindUnique.mockReset().mockResolvedValue({ email: "owner@example.com" });
  mocks.charge.mockReset().mockResolvedValue({ ok: true });
  mocks.logEvent.mockReset();
  vi.stubEnv("PAYTR_MERCHANT_ID", "merchant-1");
  vi.stubEnv("PAYTR_MERCHANT_KEY", "merchant-key");
  vi.stubEnv("PAYTR_MERCHANT_SALT", "merchant-salt");
  // P0.5 operatör alarmı `console.error` üzerinden gider; test çıktısını kirletmeyiz.
  consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  consoleError.mockRestore();
  vi.unstubAllEnvs();
});

describe("abonelik yenileme: çıkış IP'si ve alıcı e-postası", () => {
  it("OUTBOUND_PUBLIC_IP tanımlıysa çekim o IP ve gerçek hesap e-postasıyla gider", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", " 85.105.141.10 ");
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(mocks.charge).toHaveBeenCalledTimes(1);
    expect(mocks.charge.mock.calls[0]?.[0]).toMatchObject({
      email: "owner@example.com",
      userIp: "85.105.141.10",
      amountMinor: 9900,
      utoken: "utok-1",
      ctoken: "ctok-1",
    });
    expect(result).toEqual({ scanned: 1, charged: 1, pastDue: 0, canceled: 0, blockedConfig: 0 });
    expect(mocks.update.mock.calls[0]?.[0]).toMatchObject({ where: { id: "sub-1" }, data: { status: "ACTIVE" } });
    expect(mocks.logEvent.mock.calls.some((call) => call[0]?.reason === "blocked_config")).toBe(false);
  });

  it("P0.5 — OUTBOUND_PUBLIC_IP yoksa çekim hiç denenmez; blocked_config ve operatör alarmı", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "");
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    // Fail-closed: PayTR CAPI hash'i user_ip taşır, 127.0.0.1 ile asla tutmaz.
    expect(mocks.charge).not.toHaveBeenCalled();
    expect(result).toEqual({ scanned: 1, charged: 0, pastDue: 0, canceled: 0, blockedConfig: 1 });
    // Abonelik PAST_DUE'ya düşmez, deneme sayacı artmaz: deneme hakkı yanmaz.
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        level: "error",
        event: "commerce.subscription.renewal",
        reason: "blocked_config",
      }),
    );
    expect(consoleError).toHaveBeenCalled();
  });

  it("P0.5 — 127.0.0.1 yapılandırılmış sayılmaz; çekim yine yapılmaz", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "127.0.0.1");
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(mocks.charge).not.toHaveBeenCalled();
    expect(result.blockedConfig).toBe(1);
    expect(result.pastDue).toBe(0);
  });

  it("çıkış IP'si okuyucusu geçersiz, yerel, özel, link-local ve ULA adresleri reddeder", () => {
    const env = (value: string): NodeJS.ProcessEnv => ({ NODE_ENV: "test", OUTBOUND_PUBLIC_IP: value });
    expect(readOutboundPublicIp(env(""))).toEqual({ ok: false, reason: "missing" });
    expect(readOutboundPublicIp(env("not-an-ip"))).toEqual({ ok: false, reason: "invalid" });
    expect(readOutboundPublicIp(env("999.1.1.1"))).toEqual({ ok: false, reason: "invalid" });
    for (const value of ["127.0.0.1", "127.0.0.2", "127.8.8.8", "localhost", "::1", "0.0.0.0"]) {
      expect(readOutboundPublicIp(env(value)), value).toEqual({ ok: false, reason: "loopback" });
    }
    for (const value of ["10.0.0.8", "172.16.0.1", "172.31.255.255", "192.168.1.10", "::ffff:10.0.0.1"]) {
      expect(readOutboundPublicIp(env(value)), value).toEqual({ ok: false, reason: "private" });
    }
    expect(readOutboundPublicIp(env("169.254.10.20"))).toEqual({ ok: false, reason: "link_local" });
    expect(readOutboundPublicIp(env("fe80::1"))).toEqual({ ok: false, reason: "link_local" });
    expect(readOutboundPublicIp(env("febf::1"))).toEqual({ ok: false, reason: "link_local" });
    expect(readOutboundPublicIp(env("fc00::1"))).toEqual({ ok: false, reason: "ula" });
    expect(readOutboundPublicIp(env("fd12:3456::1"))).toEqual({ ok: false, reason: "ula" });
    expect(isLoopbackAddress("::ffff:127.0.0.2")).toBe(true);
    expect(readOutboundPublicIp(env("85.105.141.10"))).toEqual({ ok: true, ip: "85.105.141.10" });
    expect(readOutboundPublicIp(env("2001:4860:4860::8888"))).toEqual({ ok: true, ip: "2001:4860:4860::8888" });
  });

  it("hesap e-postası yoksa çekim yapılmaz; sahte adres kullanılmaz, abonelik gecikir", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "85.105.141.10");
    mocks.userFindUnique.mockResolvedValue({ email: "   " });
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(mocks.charge).not.toHaveBeenCalled();
    expect(result).toEqual({ scanned: 1, charged: 0, pastDue: 1, canceled: 0, blockedConfig: 0 });
    expect(mocks.update.mock.calls[0]?.[0]).toMatchObject({ data: { status: "PAST_DUE", dunningAttempts: 1 } });
    expect(mocks.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({ level: "warn", reason: "owner_email_missing", userId: "user-1", applied: false }),
    );
  });

  it("kullanıcı kaydı hiç yoksa da çekim yapılmaz", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "85.105.141.10");
    mocks.userFindUnique.mockResolvedValue(null);
    await runCommerceSubscriptionRenewalScan(NOW);
    expect(mocks.charge).not.toHaveBeenCalled();
  });

  it("çekim reddedilirse abonelik gecikir ve sayaç artar", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "85.105.141.10");
    mocks.charge.mockResolvedValue({ ok: false, reason: "provider_rejected" });
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(result).toEqual({ scanned: 1, charged: 0, pastDue: 1, canceled: 0, blockedConfig: 0 });
  });

  it.each([
    ["missing_credentials", "paytr_credentials_missing", true],
    ["missing_tokens", "card_token_missing", true],
    ["network_error", "network_error", false],
    ["provider_rejected", "provider_rejected", false],
  ] as const)("R-02 sonuç ayrımı: %s", async (chargeReason, logReason, blocked) => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "85.105.141.10");
    mocks.charge.mockResolvedValue({ ok: false, reason: chargeReason });
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(result.blockedConfig).toBe(blocked ? 1 : 0);
    expect(result.pastDue).toBe(blocked ? 0 : 1);
    if (blocked) {
      expect(mocks.update).not.toHaveBeenCalled();
    } else {
      expect(mocks.update.mock.calls[0]?.[0]).toMatchObject({ data: { status: "PAST_DUE", dunningAttempts: 1 } });
    }
    expect(mocks.logEvent).toHaveBeenCalledWith(expect.objectContaining({ reason: logReason }));
  });

  it("satır jetonu eksik/kısmi ise PayTR çağrılmaz; dunning yazılmadan card_token_missing atlanır", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "85.105.141.10");
    mocks.findMany.mockResolvedValue([dueRow({ paytrUtoken: "", paytrCtoken: "ctok-1" })]);
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(mocks.charge).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(result).toEqual({ scanned: 1, charged: 0, pastDue: 0, canceled: 0, blockedConfig: 1 });
    expect(mocks.logEvent).toHaveBeenCalledWith(expect.objectContaining({ reason: "card_token_missing", action: "charge_skipped" }));
  });

  it("PayTR üçlüsü eksikse tarama başında çekim blocked_config sınıfında atlanır", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "85.105.141.10");
    vi.stubEnv("PAYTR_MERCHANT_KEY", "");
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(mocks.charge).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(result).toEqual({ scanned: 1, charged: 0, pastDue: 0, canceled: 0, blockedConfig: 1 });
    expect(mocks.logEvent).toHaveBeenCalledWith(expect.objectContaining({ reason: "paytr_credentials_missing" }));
    expect(consoleError).toHaveBeenCalled();
  });

  it("otomatik yenileme rızası kanıtı yoksa çekim yapılmaz; dönem sonu dunning'siz kapanır", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "85.105.141.10");
    mocks.findMany.mockResolvedValue([dueRow({ autoRenewalAccepted: true, autoRenewalConsentAt: null })]);
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(mocks.charge).not.toHaveBeenCalled();
    expect(result).toEqual({ scanned: 1, charged: 0, pastDue: 0, canceled: 1, blockedConfig: 0 });
    expect(mocks.update.mock.calls[0]?.[0]).toMatchObject({ data: { status: "CANCELED", dunningAttempts: 0 } });
    expect(mocks.logEvent).toHaveBeenCalledWith(expect.objectContaining({ reason: "auto_renewal_consent_missing" }));
  });

  it("iptal adayı (cancel) yapılandırma kapısından geçmez; iptal yine yazılır", async () => {
    vi.stubEnv("OUTBOUND_PUBLIC_IP", "");
    mocks.findMany.mockResolvedValue([dueRow({ cancelAtPeriodEnd: true })]);
    const result = await runCommerceSubscriptionRenewalScan(NOW);
    expect(result.canceled).toBe(1);
    expect(result.blockedConfig).toBe(0);
    expect(mocks.update.mock.calls[0]?.[0]).toMatchObject({ data: { status: "CANCELED" } });
  });

  it("kaynak dosyada sabit yedek e-posta ve IP metni yoktur", () => {
    const source = readFileSync(join(ROOT, "lib/commerce/subscription-renewal.ts"), "utf8");
    expect(source).not.toContain("billing@yetkin.ai");
    // P0.5 — sabit 127.0.0.1 yedeği kaldırıldı; yerel adres reddedilir.
    expect(source).not.toContain('|| "127.0.0.1"');
    expect(source).not.toContain('userIp: "127.0.0.1"');
    expect(source).toContain("blocked_config");
    expect(source).toContain("console.error");
    expect(source).toContain("autoRenewalConsentAt: true");
    expect(source).toContain("inspectPublicIp");
  });
});
