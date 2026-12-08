import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CITIZEN_TEST_ACCOUNT_EMAIL } from "@/lib/kernel/auth/super-admin";
import { hasTezgahAdminBypass } from "@/lib/tezgah/admin-bypass";
import { TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE } from "@/lib/tezgah/catalog";
import {
  consumeTezgahPaidOnlySlot,
  consumeTezgahQuota,
  peekTezgahQuota,
  resetTezgahQuotaForTests,
} from "@/lib/tezgah/quota";
import { openTemplateGate } from "@/lib/tezgah/template-gate";
import { checkHostedSiteDomainGate } from "@/lib/tezgah/hosting/plans";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const MEMBER_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_EMAIL = "yapinet360@gmail.com";
const CONFIRMED = "2026-01-01T00:00:00.000Z";
const NOW = new Date("2026-12-08T12:00:00+03:00");

const ORIGINAL_ID = process.env.SUPER_ADMIN_USER_ID;
const ORIGINAL_EMAIL = process.env.CANONICAL_SUPER_ADMIN_EMAIL;
const ORIGINAL_NODE = process.env.NODE_ENV;

describe("Tezgâh Super Admin ürün muafiyeti", () => {
  beforeEach(() => {
    resetTezgahQuotaForTests();
    process.env.SUPER_ADMIN_USER_ID = ADMIN_ID;
    process.env.CANONICAL_SUPER_ADMIN_EMAIL = ADMIN_EMAIL;
    (process.env as { NODE_ENV?: string }).NODE_ENV = "development";
  });

  afterEach(() => {
    resetTezgahQuotaForTests();
    if (ORIGINAL_ID == null) {
      delete process.env.SUPER_ADMIN_USER_ID;
    } else {
      process.env.SUPER_ADMIN_USER_ID = ORIGINAL_ID;
    }
    if (ORIGINAL_EMAIL == null) {
      delete process.env.CANONICAL_SUPER_ADMIN_EMAIL;
    } else {
      process.env.CANONICAL_SUPER_ADMIN_EMAIL = ORIGINAL_EMAIL;
    }
    (process.env as { NODE_ENV?: string }).NODE_ENV = ORIGINAL_NODE;
    vi.restoreAllMocks();
  });

  it("yetkin.vision@gmail.com ve normal üye bypass alamaz; misafir kapalıdır", () => {
    expect(
      hasTezgahAdminBypass({
        userId: ADMIN_ID,
        email: CITIZEN_TEST_ACCOUNT_EMAIL,
        emailConfirmedAt: CONFIRMED,
      }),
    ).toBe(false);
    expect(
      hasTezgahAdminBypass({
        userId: MEMBER_ID,
        email: "uye@ornek.com",
        emailConfirmedAt: CONFIRMED,
      }),
    ).toBe(false);
    expect(
      hasTezgahAdminBypass({
        userId: ADMIN_ID,
        guest: true,
        email: ADMIN_EMAIL,
        emailConfirmedAt: CONFIRMED,
      }),
    ).toBe(false);
    expect(
      hasTezgahAdminBypass({
        userId: `guest:${"a".repeat(64)}`,
        email: ADMIN_EMAIL,
        emailConfirmedAt: CONFIRMED,
      }),
    ).toBe(false);
  });

  it("SUPER_ADMIN aktörü isSuperAdminActor SSOT ile bypass alır", () => {
    expect(
      hasTezgahAdminBypass({
        userId: ADMIN_ID,
        email: ADMIN_EMAIL,
        emailConfirmedAt: CONFIRMED,
      }),
    ).toBe(true);
    expect(
      hasTezgahAdminBypass({
        userId: ADMIN_ID,
        email: ADMIN_EMAIL,
      }),
    ).toBe(true);
  });

  it("kota peek/consume: admin lane=admin, sayaç düşmez; vatandaş normal kural", async () => {
    const identity = { email: ADMIN_EMAIL, emailConfirmedAt: CONFIRMED };
    const peek = await peekTezgahQuota(ADMIN_ID, false, NOW, "lite", identity);
    expect(peek).toMatchObject({ allowed: true, lane: "admin", unlimited: true });

    const first = await consumeTezgahQuota(ADMIN_ID, false, NOW, null, "lite", identity);
    const second = await consumeTezgahQuota(ADMIN_ID, false, NOW, null, "lite", identity);
    expect(first).toMatchObject({ allowed: true, lane: "admin", used: 0 });
    expect(second).toMatchObject({ allowed: true, lane: "admin", used: 0 });

    const citizen = await peekTezgahQuota(
      MEMBER_ID,
      false,
      NOW,
      "lite",
      { email: CITIZEN_TEST_ACCOUNT_EMAIL, emailConfirmedAt: CONFIRMED },
    );
    expect(citizen.lane).not.toBe("admin");
    expect(citizen.unlimited).toBe(false);
  });

  it("tetkik ömür boyu + paid slot: admin geçer; vatandaş paid'de 402", async () => {
    const identity = { email: ADMIN_EMAIL, emailConfirmedAt: CONFIRMED };
    const tetkik = await consumeTezgahQuota(ADMIN_ID, false, NOW, null, "tetkik", identity);
    expect(tetkik).toMatchObject({ allowed: true, lane: "admin", poolKey: "tetkik" });
    const again = await consumeTezgahQuota(ADMIN_ID, false, NOW, null, "tetkik", identity);
    expect(again).toMatchObject({ allowed: true, lane: "admin" });

    const paid = await consumeTezgahPaidOnlySlot(
      ADMIN_ID,
      false,
      NOW,
      null,
      "lite",
      TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
      identity,
    );
    expect(paid).toMatchObject({ allowed: true, lane: "admin" });

    const memberPaid = await consumeTezgahPaidOnlySlot(
      MEMBER_ID,
      false,
      NOW,
      null,
      "lite",
      TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
      { email: "uye@ornek.com", emailConfirmedAt: CONFIRMED },
    );
    expect(memberPaid).toMatchObject({ allowed: false, status: 402 });
  });

  it("şablon kapısı: admin Basit indirme ve Standart/Kurumsal paid açar", async () => {
    const identity = { email: ADMIN_EMAIL, emailConfirmedAt: CONFIRMED };
    const download = await openTemplateGate({
      actorId: ADMIN_ID,
      guest: false,
      now: NOW,
      mode: "download",
      request: { level: "basit" },
      email: identity.email,
      emailConfirmedAt: identity.emailConfirmedAt,
    });
    expect(download).toMatchObject({ ok: true });
    if (download.ok) {
      expect(download.slot.lane).toBe("admin");
    }

    const paid = await openTemplateGate({
      actorId: ADMIN_ID,
      guest: false,
      now: NOW,
      mode: "paid",
      request: { level: "kurumsal" },
      email: identity.email,
      emailConfirmedAt: identity.emailConfirmedAt,
    });
    expect(paid).toMatchObject({ ok: true });
    if (paid.ok) {
      expect(paid.slot.lane).toBe("admin");
    }

    const citizen = await openTemplateGate({
      actorId: MEMBER_ID,
      guest: false,
      now: NOW,
      mode: "paid",
      request: { level: "standart" },
      email: CITIZEN_TEST_ACCOUNT_EMAIL,
      emailConfirmedAt: CONFIRMED,
    });
    expect(citizen).toMatchObject({ ok: false, status: 402 });
  });

  it("hosted domain kapısı: üye basit pakette kapalı; admin bypass yardımcısı ayrı katmanda", () => {
    const future = new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000);
    expect(
      checkHostedSiteDomainGate({ status: "active", tier: "basit", subscriptionEndsAt: future }, NOW),
    ).toMatchObject({ ok: false, reason: "upgrade_required" });
    expect(
      hasTezgahAdminBypass({
        userId: ADMIN_ID,
        email: ADMIN_EMAIL,
        emailConfirmedAt: CONFIRMED,
      }),
    ).toBe(true);
    expect(
      hasTezgahAdminBypass({
        userId: MEMBER_ID,
        email: CITIZEN_TEST_ACCOUNT_EMAIL,
        emailConfirmedAt: CONFIRMED,
      }),
    ).toBe(false);
  });

  it("ürün uçları session/public sınırını korur; kenar auth=admin'e düşmez", () => {
    const publish = readFileSync("app/api/tezgah/dukkan/publish/route.ts", "utf8");
    const revise = readFileSync("app/api/tezgah/dukkan/revise/route.ts", "utf8");
    const domain = readFileSync("app/api/tezgah/dukkan/domain/route.ts", "utf8");
    const dukkan = readFileSync("app/api/tezgah/dukkan/generate/route.ts", "utf8");
    const quota = readFileSync("lib/tezgah/quota.ts", "utf8");
    const bypass = readFileSync("lib/tezgah/admin-bypass.ts", "utf8");
    expect(publish).toContain('export const auth = "session"');
    expect(revise).toContain('export const auth = "session"');
    expect(domain).toContain('export const auth = "session"');
    expect(dukkan).toContain('export const auth = "public"');
    expect(publish).not.toContain('auth = "admin"');
    expect(revise).not.toContain('auth = "admin"');
    expect(bypass).toContain("isSuperAdminActor");
    expect(bypass).toContain("guest === true");
    expect(quota).toContain('lane: "admin"');
    expect(quota).toContain("hasTezgahAdminBypass");
  });
});
