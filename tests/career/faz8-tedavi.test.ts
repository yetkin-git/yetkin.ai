import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sealFindFirst: vi.fn(),
  sealFindMany: vi.fn(),
  sealUpdate: vi.fn(),
  sealDeleteMany: vi.fn(),
  paymentOrderFindMany: vi.fn(),
  paymentOrderCount: vi.fn(),
  deskFindMany: vi.fn(),
  deskDeleteMany: vi.fn(),
  inboxDeleteMany: vi.fn(),
  portfolioDeleteMany: vi.fn(),
  stampsDeleteMany: vi.fn(),
  sittingsDeleteMany: vi.fn(),
  cvDeleteMany: vi.fn(),
  contactsDeleteMany: vi.fn(),
  contactsUpdateMany: vi.fn(),
  applicationsUpdateMany: vi.fn(),
  transaction: vi.fn(),
  logEvent: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    yetkinCvSeal: {
      findFirst: mocks.sealFindFirst,
      findMany: mocks.sealFindMany,
      update: mocks.sealUpdate,
      deleteMany: mocks.sealDeleteMany,
    },
    paymentOrder: {
      findMany: mocks.paymentOrderFindMany,
      count: mocks.paymentOrderCount,
    },
    careerDeskTask: {
      findMany: mocks.deskFindMany,
      deleteMany: mocks.deskDeleteMany,
    },
    commerceInboxEntry: { deleteMany: mocks.inboxDeleteMany },
    careerPortfolioItem: { deleteMany: mocks.portfolioDeleteMany },
    careerVisaStamp: { deleteMany: mocks.stampsDeleteMany },
    yetkinCvSitting: { deleteMany: mocks.sittingsDeleteMany },
    careerCv: { deleteMany: mocks.cvDeleteMany },
    careerContactRequest: {
      deleteMany: mocks.contactsDeleteMany,
      updateMany: mocks.contactsUpdateMany,
    },
    kurumsalJobApplication: { updateMany: mocks.applicationsUpdateMany },
    $transaction: mocks.transaction,
  }),
}));

vi.mock("@/lib/kernel/observability/log", () => ({ logEvent: mocks.logEvent }));

import { eraseCareerPersonalData } from "@/lib/career/cv-privacy";
import {
  parseYetkinCvStart,
  YETKINCV_DEFAULT_FREE_ROLE_ID,
  YETKINCV_FREE_ROLES,
} from "@/lib/career/yetkincv";
import {
  buildYetkinCvPublicationPurpose,
  fulfillYetkinCvPublication,
  isYetkinCvPublicationPurpose,
  loadYetkinCvPublicationOrderGate,
  parseYetkinCvPublicationPurposeHash,
  YETKINCV_PUBLICATION_ORDER_PURPOSE,
} from "@/lib/career/yetkincv-publication";
import { isClearedLicensePurpose } from "@/lib/kernel/payments/license-gap";
import {
  CAREER_PUBLICATION_LEDGER_PURPOSE,
  classifyPaymentOrderPurpose,
  isCardRefundBlockedForOrder,
  ledgerCreditLineForOrder,
  PAYMENT_ORDER_PURPOSE,
} from "@/lib/kernel/payments/order-purpose";
import {
  getYetkinCvSealProofRow,
  listYetkinCvSealProofRows,
} from "@/lib/kernel/proof/prisma-read";

function src(path: string): string {
  return readFileSync(join(process.cwd(), path), "utf8");
}

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation(async (operations: Promise<unknown>[]) => Promise.all(operations));
  mocks.paymentOrderFindMany.mockResolvedValue([]);
  mocks.paymentOrderCount.mockResolvedValue(0);
  mocks.deskFindMany.mockResolvedValue([{ inboxEntryId: "inbox-1" }, { inboxEntryId: "inbox-2" }]);
  for (const mock of [
    mocks.sealDeleteMany,
    mocks.deskDeleteMany,
    mocks.inboxDeleteMany,
    mocks.portfolioDeleteMany,
    mocks.stampsDeleteMany,
    mocks.sittingsDeleteMany,
    mocks.cvDeleteMany,
    mocks.contactsDeleteMany,
  ]) {
    mock.mockResolvedValue({ count: 2 });
  }
  mocks.contactsUpdateMany.mockResolvedValue({ count: 3 });
  mocks.applicationsUpdateMany.mockResolvedValue({ count: 1 });
});

describe("Faz 8 P1-04 — serbest sınav rolü corporate olamaz", () => {
  it("varsayılan rol specialist'tir ve serbest rol listesi corporate taşımaz", () => {
    expect(YETKINCV_DEFAULT_FREE_ROLE_ID).toBe("specialist");
    expect(YETKINCV_FREE_ROLES.map((row) => row.id)).toEqual(["specialist", "freelancer"]);
  });

  it("API gövdesinde corporate serbest sınav rolü olarak reddedilir", () => {
    const cvText = "Depo ve iade sürecinde sorumluluk aldım.";
    expect(parseYetkinCvStart({ roleId: "corporate", verticalId: "ecommerce", cvText }).ok).toBe(false);
    expect(parseYetkinCvStart({ roleId: "specialist", verticalId: "ecommerce", cvText }).ok).toBe(true);
  });

  it("istasyon corporate'u ne varsayılan ne seçenek olarak basar", () => {
    const station = src("components/career/yetkincv-station.tsx");
    expect(station).toContain("YETKINCV_DEFAULT_FREE_ROLE_ID");
    expect(station).toContain("YETKINCV_FREE_ROLES.map");
    expect(station).toContain('id="yetkincv"');
    expect(station).toContain('HashAnchorScroll targetId="yetkincv"');
    expect(station).not.toContain('useState<YetkinCvRoleId>("corporate")');
  });
});

describe("Faz 8 P1-03 — yayın satın alımı sertifikaya bağlıdır", () => {
  it("hash'li niyet kurulur, çözülür ve CAREER_PUBLICATION olarak sınıflanır", () => {
    const purpose = buildYetkinCvPublicationPurpose(HASH_A);
    expect(purpose).toBe(`${YETKINCV_PUBLICATION_ORDER_PURPOSE}:${HASH_A}`);
    expect(parseYetkinCvPublicationPurposeHash(purpose)).toBe(HASH_A);
    expect(isYetkinCvPublicationPurpose(purpose)).toBe(true);
    expect(isYetkinCvPublicationPurpose(YETKINCV_PUBLICATION_ORDER_PURPOSE)).toBe(true);
    expect(classifyPaymentOrderPurpose(purpose)).toBe(PAYMENT_ORDER_PURPOSE.CAREER_PUBLICATION);
    expect(isClearedLicensePurpose(purpose)).toBe(true);
    expect(isCardRefundBlockedForOrder({ purpose })).toBe(true);
    expect(ledgerCreditLineForOrder({ purpose, merchantOid: "OID1" }).purpose).toBe(
      CAREER_PUBLICATION_LEDGER_PURPOSE,
    );
  });

  it("bozuk hash'li niyet ürün sayılmaz", () => {
    const bad = `${YETKINCV_PUBLICATION_ORDER_PURPOSE}:not-a-hash`;
    expect(isYetkinCvPublicationPurpose(bad)).toBe(false);
    expect(classifyPaymentOrderPurpose(bad)).toBeNull();
    expect(() => buildYetkinCvPublicationPurpose("bad")).toThrow();
  });

  it("fulfillment hash'li siparişi yalnız aynı sertifikaya uygular", async () => {
    mocks.sealFindFirst.mockResolvedValue({
      id: "seal-1",
      sealedPublication: false,
      score: 91,
      publicationPaidMerchantOid: null,
    });
    const result = await fulfillYetkinCvPublication({
      id: "order-1",
      userId: "user-1",
      merchantOid: "OID-HASH",
      amountMinor: 29_000,
      currencyCode: "TRY",
      status: "CLEARED",
      createdAt: new Date("2026-01-01T00:00:00Z"),
      purpose: buildYetkinCvPublicationPurpose(HASH_A),
    });
    expect(result).toEqual({ applied: true, reason: "published" });
    const findArgs = mocks.sealFindFirst.mock.calls[0]?.[0] as { where: Record<string, unknown> };
    expect(findArgs.where).toMatchObject({ userId: "user-1", certificateHash: HASH_A });
    expect(mocks.sealUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "seal-1" },
        data: expect.objectContaining({
          sealedPublication: true,
          publicationPaidMerchantOid: "OID-HASH",
        }),
      }),
    );
  });

  it("aynı sertifika başka merchantOid ile zaten yayınlanmışsa ikinci fulfillment yazmaz", async () => {
    mocks.sealFindFirst.mockResolvedValue({
      id: "seal-1",
      sealedPublication: true,
      score: 91,
      publicationPaidMerchantOid: "FIRST-OID",
    });
    const result = await fulfillYetkinCvPublication({
      id: "order-2",
      userId: "user-1",
      merchantOid: "SECOND-OID",
      amountMinor: 29_000,
      currencyCode: "TRY",
      status: "CLEARED",
      createdAt: new Date("2026-01-01T00:00:00Z"),
      purpose: buildYetkinCvPublicationPurpose(HASH_A),
    });
    expect(result).toEqual({ applied: false, reason: "already_published" });
    expect(mocks.sealUpdate).not.toHaveBeenCalled();
  });

  it("başka hash'in PENDING siparişi engeller; aynı hash PENDING'i yeniden kullanılır", async () => {
    mocks.paymentOrderFindMany.mockResolvedValue([
      {
        merchantOid: "OPEN-OTHER",
        status: "PENDING",
        purpose: buildYetkinCvPublicationPurpose(HASH_B),
      },
    ]);
    mocks.paymentOrderCount.mockResolvedValue(2);
    const blocked = await loadYetkinCvPublicationOrderGate({ userId: "user-1", certificateHash: HASH_A });
    expect(blocked.blockingOrder?.merchantOid).toBe("OPEN-OTHER");
    expect(blocked.failedAttempts).toBe(2);

    mocks.paymentOrderFindMany.mockResolvedValue([
      {
        merchantOid: "OPEN-SAME",
        status: "PENDING",
        purpose: buildYetkinCvPublicationPurpose(HASH_A),
      },
    ]);
    const reusable = await loadYetkinCvPublicationOrderGate({ userId: "user-1", certificateHash: HASH_A });
    expect(reusable.blockingOrder).toBeNull();
    expect(reusable.reusablePendingOrder?.merchantOid).toBe("OPEN-SAME");
  });

  it("rota ve CTA certificateHash taşır; merchantOid sabit ürün anahtarından veya açık siparişten gelir", () => {
    const route = src("app/api/career/yetkincv/purchase/route.ts");
    const cta = src("components/career/yetkincv-publication-cta.tsx");
    const checkout = src("lib/kernel/payments/single-purchase-checkout.ts");
    expect(route).toContain("certificateHash");
    expect(route).toContain("buildYetkinCvPublicationPurpose");
    expect(route).toContain("loadYetkinCvPublicationOrderGate");
    expect(route).toContain("merchantOidKey");
    expect(route).toContain("merchantOidOverride: gate.reusablePendingOrder?.merchantOid");
    expect(cta).toContain("certificateHash,");
    expect(checkout).toContain("input.merchantOidKey ?? input.idempotencyKey");
    expect(checkout).toContain("input.merchantOidOverride");
    expect(checkout).toContain('order?.status === "PAID"');
  });
});

describe("Faz 8 P1-02 — kurumsal eleme oturumu sınırsız açılmaz", () => {
  it("yeni corporate oturumdan önce 30 günlük kullanıcı bazlı sayım yapılır", () => {
    const load = src("lib/sales/kurumsal-screening-load.ts");
    expect(load).toContain("assertKurumsalScreeningAttemptBudget");
    expect(load).toContain("roleKey: SCREENING_ROLE");
    expect(load).toContain("YETKINCV_ATTEMPT_WINDOW_MS");
    expect(load).toContain("YETKINCV_MAX_ATTEMPTS");
    const guard = load.indexOf("await assertKurumsalScreeningAttemptBudget({ userId: input.userId, now });");
    const start = load.indexOf("const started = await startYetkinCvSitting({");
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(start).toBeGreaterThan(guard);
  });
});

describe("Faz 8 P1-01 — corporate eleme mührü genel kanıt/rozete sızmaz", () => {
  it("proof okuma sorguları corporate rolünü dışlar", async () => {
    mocks.sealFindFirst.mockResolvedValue(null);
    await getYetkinCvSealProofRow("seal-1");
    const getArgs = mocks.sealFindFirst.mock.calls[0]?.[0] as { where: Record<string, unknown> };
    expect(getArgs.where).toMatchObject({ id: "seal-1", roleKey: { not: "corporate" } });

    mocks.sealFindMany.mockResolvedValue([]);
    await listYetkinCvSealProofRows("user-1");
    const listArgs = mocks.sealFindMany.mock.calls[0]?.[0] as { where: Record<string, unknown> };
    expect(listArgs.where).toMatchObject({ userId: "user-1", roleKey: { not: "corporate" } });
  });

  it("otomatik rozet basımı yalnız public YetkinCV rollerine bağlıdır", () => {
    const store = src("lib/career/yetkincv-store.ts");
    expect(store).toContain("YETKINCV_PUBLIC_ROLE_KEYS.includes(input.roleKey as YetkinCvRoleId)");
    expect(store).toContain("roleKey: sitting.roleKey");
    expect(store).toContain("roleKey: existing.roleKey");
  });
});

describe("Faz 8 P1-05 — KVKK silme kapsamı", () => {
  it("kurumsal başvuru bağlantısı koparılır, kariyer inbox silinir ve isteyen iletişim kaydı anonimleşir", async () => {
    const result = await eraseCareerPersonalData("user-1", { requesterEmail: "User@Example.com" });
    expect(result.applicationsAnonymized).toBe(1);
    expect(result.deskTasksDeleted).toBe(2);
    expect(result.inboxEntriesDeleted).toBe(2);
    expect(result.requesterContactsAnonymized).toBe(3);

    const applicationArgs = mocks.applicationsUpdateMany.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(applicationArgs.where).toEqual({ candidateUserId: "user-1" });
    expect(applicationArgs.data).toMatchObject({
      candidateUserId: null,
      certificateCode: null,
      sittingId: null,
    });

    expect(mocks.contactsUpdateMany).toHaveBeenCalledWith({
      where: {
        requesterEmail: { equals: "user@example.com", mode: "insensitive" },
        talentUserId: { not: "user-1" },
      },
      data: {
        requesterName: "Anonim aday",
        requesterEmail: "anonim@yetkin.local",
        message: "Kişisel veri KVKK talebiyle silindi.",
      },
    });

    const inboxArgs = mocks.inboxDeleteMany.mock.calls[0]?.[0] as { where: Record<string, unknown> };
    expect(inboxArgs.where).toEqual({
      id: { in: ["inbox-1", "inbox-2"] },
      kind: "EXPERT_TASK",
    });
    expect(mocks.deskDeleteMany).toHaveBeenCalledWith({ where: { userId: "user-1" } });
  });
});

describe("Faz 8 P2/P3 — düşük riskli iyileştirmeler", () => {
  it("iletişim e-postası oturumdan türetilir; çelişen gövde reddedilir", () => {
    const route = src("app/api/career/contact/route.ts");
    expect(route).toContain("const user = await requireSession(request);");
    expect(route).toContain("const requesterEmail = user.email.trim().toLowerCase();");
    expect(route).toContain("requesterEmailInput !== requesterEmail");
  });

  it("vitrin hero ve boş durum kurumsal B2B bağlantısı taşır", () => {
    const page = src("app/(public)/career/vitrin/page.tsx");
    const matches = page.match(/\/kurumsal/g) ?? [];
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(page).toContain("Eleme ilanı aç / Kurumsal paketleri incele");
    expect(page).toContain("Eleme ilanı aç");
  });

  it("başvuru formu puan paylaşımını açıkça söyler", () => {
    const gate = src("components/kurumsal/job-apply-gate.tsx");
    expect(gate).toContain("Mevcut YetkinCV puanların da bu başvuruyla şirketle paylaşılır.");
  });

  it("kurumsal ilan POST'u hem sunucu replay kapısını hem istemci Idempotency-Key'ini taşır", () => {
    const route = src("app/api/kurumsal/ilanlar/route.ts");
    const cockpit = src("components/kurumsal/screening-cockpit.tsx");
    expect(route).toContain("requireRailV1IdempotencyKey");
    expect(route).toContain("settleHttpIdempotency");
    expect(route).toContain("hashIdempotencyPayload");
    expect(cockpit).toContain("useIdempotencyKey");
    expect(cockpit).toContain("createJobIdempotency.headers()");
    expect(cockpit).toContain("createJobIdempotency.rotate()");
  });
});
