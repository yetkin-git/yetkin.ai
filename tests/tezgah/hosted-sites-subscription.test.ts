import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {} as Record<string, unknown>,
  logEvent: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({ getPrisma: () => mocks.prisma }));
vi.mock("@/lib/kernel/observability/log", () => ({ logEvent: mocks.logEvent }));
vi.mock("@/lib/kernel/ai/product-models", () => ({ resolveProductModel: async () => "test-model" }));

import { PAYMENT_ORDER_PURPOSE, classifyPaymentOrderPurpose, isCardRefundBlockedForOrder, ledgerCreditLineForOrder, ledgerDeliveredProductDebitLine } from "@/lib/kernel/payments/order-purpose";
import { isLedgerCreditPurpose } from "@/lib/kernel/ledger/credit-purposes";
import { evaluateClearedLicenseGaps } from "@/lib/kernel/payments/license-gap";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";
import { catalogOpenableUnit } from "@/lib/kernel/admin/catalog-write";
import {
  HOSTED_SITE_PERIOD_MS,
  HOSTED_SITE_PLANS,
  checkHostedSiteDomainGate,
  computeHostedSiteGrant,
  hostedSiteOrderPurpose,
  parseHostedSiteOrderPurpose,
} from "@/lib/tezgah/hosting/plans";
import { extractHtmlDocument, sealRevisedHtml } from "@/lib/tezgah/hosting/revise-guard";
import { approveHostedRevision, reviseHostedSite } from "@/lib/tezgah/hosting/revise";
import { fulfillHostedSiteOrder } from "@/lib/tezgah/hosting/subscription";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

const NOW = new Date("2026-12-07T10:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const PAGE = "<!doctype html><html><head><title>x</title></head><body><h1>Merhaba</h1></body></html>";
const SITE_ID = "ckabcdef1234567890abcdefg";

describe("Faz 2 / Adım 2 — yayın paketleri", () => {
  it("ödeme dönüşü Sitelerim masasına iner", () => {
    expect(read("lib/tezgah/hosting/plans.ts")).toContain('HOSTED_SITE_RETURN_DESK = "sitelerim"');
    expect(read("lib/tezgah/hosting/subscription.ts")).toContain("HOSTED_SITE_RETURN_DESK");
    expect(read("lib/kernel/payments/paytr/checkout.ts")).toContain('"sitelerim"');
  });

  it("üç paketin aylık revizyon hakkı ve özellik kapıları", () => {
    expect(HOSTED_SITE_PLANS.basit).toMatchObject({ monthlyRevisionQuota: 5, customDomain: false, seoSchema: false });
    expect(HOSTED_SITE_PLANS.standart).toMatchObject({ monthlyRevisionQuota: 15, customDomain: true, seoSchema: false });
    expect(HOSTED_SITE_PLANS.kurumsal).toMatchObject({ monthlyRevisionQuota: 40, customDomain: true, seoSchema: true });
    expect(HOSTED_SITE_PERIOD_MS).toBe(30 * DAY);
  });

  it("paket kodunda fiyat yoktur; birim kataloğa açılabilir ve satır yoksa satış yoktur", () => {
    for (const plan of Object.values(HOSTED_SITE_PLANS)) {
      expect(JSON.stringify(plan)).not.toMatch(/TL|₺|amountMinor/);
      expect(catalogOpenableUnit("tezgah", plan.unitKey)).not.toBeNull();
    }
  });

  it("ödeme niyeti biçimi gidiş-dönüş çalışır; bozuk niyet reddedilir", () => {
    const purpose = hostedSiteOrderPurpose("standart", SITE_ID);
    expect(purpose).toBe(`hosted-site:standart:${SITE_ID}`);
    expect(parseHostedSiteOrderPurpose(purpose)).toEqual({ tier: "standart", siteId: SITE_ID });
    for (const bad of ["hosted-site:", "hosted-site:pro:" + SITE_ID, "hosted-site:basit:", "hosted-site:basit:a b", "tezgah-license:pro", null, undefined]) {
      expect(parseHostedSiteOrderPurpose(bad)).toBeNull();
    }
  });
});

describe("Faz 2 / Adım 2 — abonelik hesabı (saf)", () => {
  const fresh = { status: "draft", tier: "basit", subscriptionEndsAt: null, revisionQuotaRemaining: 0 };

  it("ilk alım: now + 30 gün ve paket hakkı", () => {
    const grant = computeHostedSiteGrant(fresh, "standart", NOW);
    expect(grant).toEqual({
      status: "active",
      tier: "standart",
      subscriptionEndsAt: new Date(NOW.getTime() + 30 * DAY),
      revisionQuotaRemaining: 15,
    });
  });

  it("uzatma: mevcut bitişe +30 gün; kalan hak taşınır ve yeni dönem hakkı eklenir", () => {
    const ends = new Date(NOW.getTime() + 10 * DAY);
    const grant = computeHostedSiteGrant(
      { status: "active", tier: "standart", subscriptionEndsAt: ends, revisionQuotaRemaining: 4 },
      "standart",
      NOW,
    );
    expect(grant.subscriptionEndsAt).toEqual(new Date(ends.getTime() + 30 * DAY));
    expect(grant.revisionQuotaRemaining).toBe(4 + 15);
  });

  it("süresi dolmuş site now'dan başlar; eski hak taşınmaz", () => {
    const grant = computeHostedSiteGrant(
      { status: "active", tier: "kurumsal", subscriptionEndsAt: new Date(NOW.getTime() - DAY), revisionQuotaRemaining: 30 },
      "basit",
      NOW,
    );
    expect(grant.subscriptionEndsAt).toEqual(new Date(NOW.getTime() + 30 * DAY));
    expect(grant.revisionQuotaRemaining).toBe(5);
    expect(grant.tier).toBe("basit");
  });

  it("yayındaki üst paket düşürülmez; yükseltme uygulanır", () => {
    const live = { status: "active", subscriptionEndsAt: new Date(NOW.getTime() + 5 * DAY), revisionQuotaRemaining: 2 };
    expect(computeHostedSiteGrant({ ...live, tier: "kurumsal" }, "basit", NOW).tier).toBe("kurumsal");
    expect(computeHostedSiteGrant({ ...live, tier: "basit" }, "kurumsal", NOW).tier).toBe("kurumsal");
  });
});

describe("Faz 2 / Adım 2 — özel alan adı kilidi", () => {
  const FUTURE = new Date(NOW.getTime() + DAY);
  const PAST = new Date(NOW.getTime() - DAY);

  it("yalnız aktif + standart/kurumsal geçer", () => {
    expect(checkHostedSiteDomainGate({ status: "active", tier: "standart", subscriptionEndsAt: FUTURE }, NOW)).toEqual({ ok: true });
    expect(checkHostedSiteDomainGate({ status: "active", tier: "kurumsal", subscriptionEndsAt: FUTURE }, NOW)).toEqual({ ok: true });
  });

  it("basit paket yükseltme uyarısı alır", () => {
    const gate = checkHostedSiteDomainGate({ status: "active", tier: "basit", subscriptionEndsAt: FUTURE }, NOW);
    expect(gate).toMatchObject({ ok: false, reason: "upgrade_required" });
    expect(gate.ok ? "" : gate.message).toMatch(/Standart veya Site Yayını Kurumsal/);
  });

  it("pasif, taslak, askıdaki, süresi dolmuş veya bitişsiz site geçemez", () => {
    for (const site of [
      { status: "draft", tier: "kurumsal", subscriptionEndsAt: FUTURE },
      { status: "suspended", tier: "kurumsal", subscriptionEndsAt: FUTURE },
      { status: "active", tier: "kurumsal", subscriptionEndsAt: PAST },
      { status: "active", tier: "kurumsal", subscriptionEndsAt: null },
    ]) {
      expect(checkHostedSiteDomainGate(site, NOW)).toMatchObject({ ok: false, reason: "not_active" });
    }
  });

  it("rota ve kütüphane kapıyı çağırır; 403 döner", () => {
    const attach = read("lib/tezgah/hosting/attach-domain.ts");
    expect(attach).toContain("checkHostedSiteDomainGate(site, now)");
    expect(attach).toMatch(/status: 403, error: gate\.message/);
    expect(attach.indexOf("checkHostedSiteDomainGate(site, now)")).toBeLessThan(attach.indexOf("await attachDomainToVercel("));
  });
});

describe("Faz 2 / Adım 2 — PayTR kasa kilitleri", () => {
  it("niyet HOSTED_SITE olarak sınıflanır; iadeye kapalıdır; defter etiketi cüzdan yüklemesi değildir", () => {
    const purpose = hostedSiteOrderPurpose("basit", SITE_ID);
    expect(classifyPaymentOrderPurpose(purpose)).toBe(PAYMENT_ORDER_PURPOSE.HOSTED_SITE);
    expect(classifyPaymentOrderPurpose("HOSTED_SITE")).toBe("HOSTED_SITE");
    expect(isCardRefundBlockedForOrder({ purpose })).toBe(true);
    const credit = ledgerCreditLineForOrder({ purpose, merchantOid: "OID" });
    expect(credit).toMatchObject({ purpose: "hosted-site", idempotencyKey: "hosted-site:OID" });
    expect(credit.label).not.toBe("Cüzdan yükleme");
    expect(isLedgerCreditPurpose(credit.purpose)).toBe(true);
    const debit = ledgerDeliveredProductDebitLine({ purpose, merchantOid: "OID" });
    expect(debit?.idempotencyKey).toBe("hosted-site-debit:OID");
  });

  it("kart iadesi SQL'i ve şema/migrasyon HOSTED_SITE'ı bilir", () => {
    const refund = read("lib/kernel/payments/prisma-wallet-card-refund.ts");
    expect(refund).toContain("'HOSTED_SITE'");
    expect(refund).toContain("purpose NOT LIKE 'hosted-site:%'");
    expect(read("prisma/schema/kernel.prisma")).toMatch(/enum PaymentOrderPurpose \{[\s\S]*HOSTED_SITE[\s\S]*\}/);
    const migration = read("prisma/migrations/20261207120000_hosted_site_subscription/migration.sql");
    expect(migration).toContain(`ADD VALUE IF NOT EXISTS 'HOSTED_SITE'`);
    expect(migration).toContain('"applied_merchant_oids"');
    expect(migration).not.toMatch(/CREATE POLICY/);
  });

  it("lisans boşluğu taraması: ödenmiş ama uzamamış site siparişi alarm üretir", () => {
    const order = { id: "o1", userId: "u1", merchantOid: "OID-1", purpose: hostedSiteOrderPurpose("basit", SITE_ID), amountMinor: 1000 };
    const base = { orders: [order], academySeats: [], juniorSeats: [], commerceSeats: [], refundedMerchantOids: [] };
    expect(evaluateClearedLicenseGaps(base).gaps).toHaveLength(1);
    expect(evaluateClearedLicenseGaps(base).gaps[0]).toMatchObject({ product: "hosted", reason: "missing_subscription" });
    expect(evaluateClearedLicenseGaps({ ...base, hostedSiteAppliedOids: ["OID-1"] }).gaps).toHaveLength(0);
    expect(evaluateClearedLicenseGaps({ ...base, refundedMerchantOids: ["OID-1"] }).compensated).toHaveLength(1);
  });

  it("Tezgâh lisans kancası site aboneliğini teslim eder; kasa yalnız katalogdan tahsil eder", () => {
    const hook = read("lib/tezgah/register-paytr-license-hook.ts");
    expect(hook).toContain("PAYMENT_ORDER_PURPOSE.HOSTED_SITE");
    expect(hook).toContain("fulfillHostedSiteOrder");
    const sub = read("lib/tezgah/hosting/subscription.ts");
    expect(sub).toContain("placeSingleCatalogPurchase");
    expect(sub).toContain("FOR UPDATE");
    expect(sub).not.toMatch(/amountMinor:\s*\d/);
    const route = read("app/api/tezgah/dukkan/subscribe/route.ts");
    expect(route).toContain("requireRailV1IdempotencyKey");
    expect(route).toContain("checkoutLegalConsentSchema");
    expect(route).not.toMatch(/body\.amount|parsed\.data\.amount|amountMinor/);
  });

  it("yeni rotalar oturum zorunlu ve web-only yazma siciline kayıtlıdır", () => {
    for (const path of [
      "/api/tezgah/dukkan/subscribe",
      "/api/tezgah/dukkan/revise",
      "/api/tezgah/dukkan/approve-revision",
    ]) {
      expect(ROUTE_AUTH_MAP[path as keyof typeof ROUTE_AUTH_MAP]).toBe("session");
      expect(WEB_ONLY_WRITE_ROUTES.some((row) => row.method === "POST" && row.path === path)).toBe(true);
      const file = `app${path}/route.ts`;
      const src = read(file);
      expect(src).toContain('export const auth = "session" as const;');
      expect(src).toContain("requireSession(request)");
    }
  });
});

describe("Faz 2 / Adım 2 — teslim (atomik, idempotent)", () => {
  type Site = {
    id: string;
    userId: string;
    status: string;
    tier: string;
    publishedHtml: string | null;
    subscriptionEndsAt: Date | null;
    revisionQuotaRemaining: number;
    appliedMerchantOids: string;
  };
  let site: Site;
  let updates: Array<Record<string, unknown>>;

  beforeEach(() => {
    site = {
      id: SITE_ID,
      userId: "u1",
      status: "draft",
      tier: "basit",
      publishedHtml: PAGE,
      subscriptionEndsAt: null,
      revisionQuotaRemaining: 0,
      appliedMerchantOids: "",
    };
    updates = [];
    const tx = {
      $queryRaw: async (query: { values?: unknown[] }) =>
        query.values?.[0] === site.id && query.values?.[1] === site.userId ? [{ id: site.id }] : [],
      hostedSite: {
        findUnique: async () => ({ ...site }),
        update: async ({ data }: { data: Record<string, unknown> }) => {
          updates.push(data);
          Object.assign(site, data);
          return site;
        },
      },
    };
    mocks.prisma = { $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) };
  });

  const order = (over: Partial<Parameters<typeof fulfillHostedSiteOrder>[0]> = {}) => ({
    userId: "u1",
    merchantOid: "OID-1",
    purpose: hostedSiteOrderPurpose("standart", SITE_ID),
    amountMinor: 49900,
    currencyCode: "TRY",
    status: "CLEARED",
    ...over,
  });

  it("CLEARED sipariş durum, katman, bitiş ve hakkı tek güncellemede yazar", async () => {
    const result = await fulfillHostedSiteOrder(order(), NOW);
    expect(result).toEqual({ applied: true, reason: "subscription_extended" });
    expect(updates).toHaveLength(1);
    expect(site).toMatchObject({
      status: "active",
      tier: "standart",
      subscriptionEndsAt: new Date(NOW.getTime() + 30 * DAY),
      revisionQuotaRemaining: 15,
    });
    expect(JSON.parse(site.appliedMerchantOids)).toEqual(["OID-1"]);
  });

  it("aynı merchantOid ikinci kez süre veya hak açmaz", async () => {
    await fulfillHostedSiteOrder(order(), NOW);
    const second = await fulfillHostedSiteOrder(order(), NOW);
    expect(second).toEqual({ applied: false, reason: "already_applied" });
    expect(updates).toHaveLength(1);
    expect(site.revisionQuotaRemaining).toBe(15);
  });

  it("farklı sipariş uzatır: mevcut bitişe +30 gün", async () => {
    await fulfillHostedSiteOrder(order(), NOW);
    const firstEnd = site.subscriptionEndsAt as Date;
    await fulfillHostedSiteOrder(order({ merchantOid: "OID-2" }), new Date(NOW.getTime() + DAY));
    expect(site.subscriptionEndsAt).toEqual(new Date(firstEnd.getTime() + 30 * DAY));
    expect(site.revisionQuotaRemaining).toBe(30);
  });

  it("başkasının sitesi, askıdaki site ve CLEARED olmayan sipariş teslim edilmez", async () => {
    expect(await fulfillHostedSiteOrder(order({ userId: "u2" }), NOW)).toMatchObject({ applied: false, reason: "site_not_found" });
    site.status = "suspended";
    expect(await fulfillHostedSiteOrder(order(), NOW)).toMatchObject({ applied: false, reason: "suspended" });
    site.status = "draft";
    expect(await fulfillHostedSiteOrder(order({ status: "PAID" }), NOW)).toMatchObject({ applied: false, reason: "not_cleared" });
    expect(await fulfillHostedSiteOrder(order({ purpose: "hosted-site:zzz:x" }), NOW)).toMatchObject({ applied: false, reason: "unparsed_purpose" });
    expect(updates).toHaveLength(0);
  });
});

describe("Faz 2 / Adım 2 — LLM çıktı kapısı", () => {
  it("kod çitini ve belge dışı metni atar", () => {
    expect(extractHtmlDocument("```html\n" + PAGE + "\n```")).toBe(PAGE);
    expect(extractHtmlDocument("İşte sayfa:\n" + PAGE + "\nBitti.")).toBe(PAGE);
    expect(extractHtmlDocument("düz metin")).toBeNull();
  });

  it("betik, olay özniteliği, javascript:, çerçeve içeren çıktıyı reddeder", () => {
    expect(sealRevisedHtml(PAGE.replace("<h1>", "<script>alert(1)</script><h1>"), "kurumsal").ok).toBe(false);
    expect(sealRevisedHtml(PAGE.replace("<h1>", '<h1 onclick="x()">'), "kurumsal").ok).toBe(false);
    expect(sealRevisedHtml(PAGE.replace("<h1>", '<a href="javascript:x()">a</a><h1>'), "kurumsal").ok).toBe(false);
    expect(sealRevisedHtml(PAGE.replace("<h1>", '<iframe src="https://x.test"></iframe><h1>'), "kurumsal").ok).toBe(false);
    expect(sealRevisedHtml("", "basit").ok).toBe(false);
  });

  it("JSON-LD yalnız kurumsal pakette kalır", () => {
    const ld = PAGE.replace("</head>", '<script type="application/ld+json">{"@type":"LocalBusiness"}</script></head>');
    const kurumsal = sealRevisedHtml(ld, "kurumsal");
    expect(kurumsal.ok && kurumsal.html).toContain("ld+json");
    for (const tier of ["basit", "standart"]) {
      const sealed = sealRevisedHtml(ld, tier);
      expect(sealed.ok).toBe(true);
      expect(sealed.ok && sealed.html).not.toContain("ld+json");
    }
  });
});

describe("Faz 2 / Adım 2 — sohbetle düzenleme", () => {
  type Row = {
    id: string;
    userId: string;
    status: string;
    tier: string;
    publishedHtml: string | null;
    draftHtml: string | null;
    siteMeta: unknown;
    subscriptionEndsAt: Date | null;
    revisionQuotaRemaining: number;
  };
  let row: Row;

  function matches(where: Record<string, unknown>): boolean {
    for (const [key, cond] of Object.entries(where)) {
      const value = row[key as keyof Row];
      if (cond !== null && typeof cond === "object" && !(cond instanceof Date)) {
        const c = cond as Record<string, unknown>;
        if ("gt" in c && !((value as Date | number) > (c.gt as Date | number))) return false;
        if ("not" in c && value === c.not) return false;
      } else if (value !== cond) {
        return false;
      }
    }
    return true;
  }

  beforeEach(() => {
    row = {
      id: SITE_ID,
      userId: "u1",
      status: "active",
      tier: "standart",
      publishedHtml: PAGE,
      draftHtml: null,
      siteMeta: { businessName: "Ahmet" },
      subscriptionEndsAt: new Date(NOW.getTime() + 10 * DAY),
      revisionQuotaRemaining: 2,
    };
    mocks.prisma = {
      hostedSite: {
        findFirst: async ({ where }: { where: { slug: string; userId: string } }) =>
          where.slug === "ornek" && where.userId === row.userId ? { ...row } : null,
        findUnique: async () => ({ ...row }),
        updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
          if (!matches(where)) return { count: 0 };
          for (const [key, value] of Object.entries(data)) {
            if (value && typeof value === "object" && "decrement" in value) {
              (row as Record<string, unknown>)[key] = (row[key as keyof Row] as number) - (value as { decrement: number }).decrement;
            } else if (value && typeof value === "object" && "increment" in value) {
              (row as Record<string, unknown>)[key] = (row[key as keyof Row] as number) + (value as { increment: number }).increment;
            } else {
              (row as Record<string, unknown>)[key] = value;
            }
          }
          return { count: 1 };
        },
      },
    };
  });

  const revised = PAGE.replace("<h1>Merhaba</h1>", "<h1>Merhaba</h1><p>Kampanya!</p>");
  const deps = (text: string | null) => ({
    now: () => NOW,
    invoke: vi.fn(async () => (text === null ? null : { text, model: "m", provider: "gemini" as const, usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 } })),
  });

  it("hakkı 1 düşer, taslağı yazar; published_html değişmez", async () => {
    const d = deps(revised);
    const result = await reviseHostedSite({ userId: "u1", slug: "ornek", instruction: "Kampanya bandı ekle" }, d);
    expect(result).toMatchObject({ ok: true, revisionQuotaRemaining: 1 });
    expect(row.draftHtml).toBe(revised);
    expect(row.publishedHtml).toBe(PAGE);
    expect(row.revisionQuotaRemaining).toBe(1);
    const call = d.invoke.mock.calls[0] as unknown as [{ user: string }];
    expect(call[0].user).toContain("Kampanya bandı ekle");
    expect(call[0].user).toContain(PAGE);
  });

  it("taslak varsa onun üstüne çalışır", async () => {
    row.draftHtml = revised;
    const d = deps(revised);
    await reviseHostedSite({ userId: "u1", slug: "ornek", instruction: "Bir şey daha" }, d);
    const call = d.invoke.mock.calls[0] as unknown as [{ user: string }];
    expect(call[0].user).toContain("Kampanya!");
  });

  it("hak sıfırsa LLM çağrılmaz ve 402 döner", async () => {
    row.revisionQuotaRemaining = 0;
    const d = deps(revised);
    const result = await reviseHostedSite({ userId: "u1", slug: "ornek", instruction: "Kampanya" }, d);
    expect(result).toMatchObject({ ok: false, status: 402 });
    expect(d.invoke).not.toHaveBeenCalled();
    expect(row.draftHtml).toBeNull();
  });

  it("LLM başarısız veya çıktı güvensizse hak geri yazılır ve taslak değişmez", async () => {
    expect(await reviseHostedSite({ userId: "u1", slug: "ornek", instruction: "Kampanya" }, deps(null))).toMatchObject({ ok: false, status: 503 });
    expect(row.revisionQuotaRemaining).toBe(2);
    const evil = PAGE.replace("<h1>", "<script>steal()</script><h1>");
    expect(await reviseHostedSite({ userId: "u1", slug: "ornek", instruction: "Kampanya" }, deps(evil))).toMatchObject({ ok: false, status: 422 });
    expect(row.revisionQuotaRemaining).toBe(2);
    expect(row.draftHtml).toBeNull();
  });

  it("başkasının sitesi 404; pasif ve askıdaki site 403; LLM çağrılmaz", async () => {
    const d = deps(revised);
    expect(await reviseHostedSite({ userId: "u2", slug: "ornek", instruction: "Kampanya" }, d)).toMatchObject({ ok: false, status: 404 });
    row.status = "draft";
    expect(await reviseHostedSite({ userId: "u1", slug: "ornek", instruction: "Kampanya" }, d)).toMatchObject({ ok: false, status: 403 });
    row.status = "suspended";
    expect(await reviseHostedSite({ userId: "u1", slug: "ornek", instruction: "Kampanya" }, d)).toMatchObject({ ok: false, status: 403 });
    row.status = "active";
    row.subscriptionEndsAt = new Date(NOW.getTime() - DAY);
    expect(await reviseHostedSite({ userId: "u1", slug: "ornek", instruction: "Kampanya" }, d)).toMatchObject({ ok: false, status: 403 });
    expect(d.invoke).not.toHaveBeenCalled();
    expect(row.revisionQuotaRemaining).toBe(2);
  });

  it("onay: draft_html → published_html, taslak temizlenir, hak düşmez", async () => {
    row.draftHtml = revised;
    const result = await approveHostedRevision({ userId: "u1", slug: "ornek" });
    expect(result).toEqual({ ok: true, slug: "ornek", path: "/v/ornek" });
    expect(row.publishedHtml).toBe(revised);
    expect(row.draftHtml).toBeNull();
    expect(row.revisionQuotaRemaining).toBe(2);
  });

  it("onay: taslak yoksa 409, başkasının sitesi 404, bozuk taslak 422 ve yayın değişmez", async () => {
    expect(await approveHostedRevision({ userId: "u1", slug: "ornek" })).toMatchObject({ ok: false, status: 409 });
    row.draftHtml = revised;
    expect(await approveHostedRevision({ userId: "u2", slug: "ornek" })).toMatchObject({ ok: false, status: 404 });
    row.draftHtml = PAGE.replace("<h1>", "<script>x()</script><h1>");
    expect(await approveHostedRevision({ userId: "u1", slug: "ornek" })).toMatchObject({ ok: false, status: 422 });
    expect(row.publishedHtml).toBe(PAGE);
  });
});

describe("Faz 2 / Adım 2 — çerçevesiz yayın ve yönetim arayüzü", () => {
  it("vitrin sayfası (hosted) rota grubundadır; (public) kabuğu yüklenmez", () => {
    expect(() => readFileSync(join(ROOT, "app/(public)/v/[slug]/page.tsx"), "utf8")).toThrow();
    const page = read("app/(hosted)/v/[slug]/page.tsx");
    expect(page).toContain("isHostedSiteLive");
    expect(page).toContain("srcDoc");
    expect(page).not.toMatch(/import[^;]*(PublicTopBar|LegalSiteFooter|SurfaceShell)/);
    const layout = read("app/(hosted)/layout.tsx");
    expect(layout).not.toMatch(/import[^;]*(PublicTopBar|LegalSiteFooter|SurfaceShell)/);
    expect(read("app/(public)/layout.tsx")).toContain("PublicTopBar");
  });

  it("yönetim paneli fiyat sabiti taşımaz ve üç adımlı akışı kurar", () => {
    const panel = read("components/tezgah/hosted-sites-panel.tsx");
    expect(panel).toContain("/api/tezgah/dukkan/subscribe");
    expect(panel).toContain("/api/tezgah/dukkan/domain");
    expect(panel).toContain("/api/tezgah/dukkan/revise");
    expect(panel).toContain("/api/tezgah/dukkan/approve-revision");
    expect(panel).toContain("/api/tezgah/dukkan/visibility");
    expect(panel).toContain("/api/tezgah/dukkan/delete");
    expect(panel).toContain("/api/tezgah/dukkan/site-meta");
    expect(panel).toContain("Yayından Kaldır");
    expect(panel).toContain("Tekrar Yayına Al");
    expect(panel).toContain("Yayında Değil");
    expect(panel).toContain("Site kotası");
    expect(panel).toContain("Onayla ve Yayınla");
    expect(panel).toContain("Önizle");
    expect(panel).toContain("30 Gün Daha Uzat");
    expect(panel).toContain("data-hosted-dns-guide");
    expect(panel).toContain("SEO Başlık");
    expect(panel).toContain("PROFILE_BILLING_SURFACE_HREF");
    expect(panel).not.toContain('href="/profil"');
    expect(panel).not.toContain("dangerouslySetInnerHTML");
    expect(panel).not.toMatch(/sandbox=\{?"[^"]*allow-(scripts|same-origin)/);
    expect(panel).not.toMatch(/PREVIEW_SANDBOX\s*=\s*"[^"]*allow-(scripts|same-origin)/);
    const page = read("app/tezgah/sitelerim/page.tsx");
    expect(page).toContain("getSession()");
    expect(read("lib/tezgah/hosting/owner-board.ts")).toContain("where: { userId }");
    expect(read("lib/tezgah/hosting/owner-board.ts")).toContain("siteQuota");
    expect(read("lib/kernel/identity/types.ts")).toContain('PROFILE_BILLING_SECTION_ID = "fatura-kunyesi"');
  });
});
