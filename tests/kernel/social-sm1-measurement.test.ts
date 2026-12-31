import { beforeEach, describe, expect, it, vi } from "vitest";
import { estimateLlmCostMinor, imageOutputTokenEquivalent } from "@/lib/kernel/ai/cost";
import { AI_TOKEN_SOURCES } from "@/lib/kernel/ai/sources";
import {
  acceptModelSocialPack,
  composeBrandPackage,
  socialExternalPostUrl,
} from "@/lib/kernel/admin/social-desk";
import { resolveSocialSwitches, type SocialSettingsRow } from "@/lib/kernel/admin/social-policy";

/**
 * SM-1 ölçüm ve inbound kimlik kapıları:
 * - cost_minor küçük token çağrısında >= 1 (Math.floor buharlaşması yok).
 * - L1 yanıtı sahte kullanıcı kimliği taşımaz: userId null + aggregate hız scope'u.
 * - upsert kesin kimlik listesi döner; backlog taraması yok.
 * - DRAFT satırlar otomatik yolda atlanır; yeniden üretim yalnız açık admin aksiyonu.
 */

const findUnique = vi.fn();
const updateMany = vi.fn();
const update = vi.fn();
const create = vi.fn();
const findMany = vi.fn();

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    socialInboundMessage: { findUnique, updateMany, update, create, findMany },
  }),
}));

vi.mock("@/lib/kernel/observability/log", () => ({ logEvent: vi.fn() }));

vi.mock("@/lib/kernel/admin/audit-log", () => ({
  SUPER_ADMIN_AUDIT_SEAL_MISSED: "Süper yönetici mührü yazılamadı.",
  writeSuperAdminAudit: vi.fn(async () => true),
}));

vi.mock("@/lib/kernel/admin/prisma-super-admin-audit", () => ({
  bindSuperAdminAuditWriter: vi.fn(() => ({})),
}));

const generateSocialReply = vi.fn();
vi.mock("@/lib/kernel/admin/social-generate", () => ({
  generateSocialReply: (...args: unknown[]) => generateSocialReply(...args),
}));

const publishSocialInboundReply = vi.fn();
vi.mock("@/lib/kernel/admin/social-inbound-reply", () => ({
  publishSocialInboundReply: (...args: unknown[]) => publishSocialInboundReply(...args),
}));

vi.mock("@/lib/kernel/admin/social-env", async (importOriginal) => {
  // Gerçek modül üstüne yalnız ortam okuyucular ezilir: social-verify
  // `sanitizeLinkedInApiVersion` gibi gerçek yardımcıları kullanmaya devam eder.
  const actual = await importOriginal<typeof import("@/lib/kernel/admin/social-env")>();
  return {
    ...actual,
    loadMergedSocialEnv: () => ({}),
    readSocialCredentials: () => ({
      linkedinAccessToken: null,
      linkedinOrganizationId: null,
      linkedinApiVersion: "202611",
      xApiKey: null,
      xApiSecret: null,
      xAccessToken: null,
      xAccessTokenSecret: null,
      metaAdsAccessToken: null,
      metaAppSecret: null,
      metaPageId: "123",
      metaPageAccessToken: "meta-page-token-value-1234",
      metaInstagramUserId: "17890000000000000",
    }),
  };
});

function openSwitches(overrides: Partial<SocialSettingsRow> = {}) {
  return resolveSocialSwitches({
    autopublishEnabled: true,
    metaEnabled: true,
    linkedinEnabled: true,
    xEnabled: true,
    geminiAutoReplyEnabled: true,
    autoReplyConfidenceFloor: 80,
    specialDaysEnabled: true,
    ...overrides,
  } satisfies SocialSettingsRow);
}

function inboundRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "inbound-1",
    externalId: "meta:ig:c1",
    platform: "INSTAGRAM",
    authorHandle: "esnaf",
    text: "Ürün kartını nasıl oluştururum?",
    receivedAt: new Date("2026-11-29T00:00:00.000Z"),
    status: "NEW",
    parentExternalId: "media-1",
    replyDraft: "",
    replyModule: null,
    replyExternalId: null,
    lastError: "",
    autoReplied: false,
    aiConfidence: null,
    escalationReason: "",
    createdAt: new Date("2026-11-29T00:00:00.000Z"),
    updatedAt: new Date("2026-11-29T00:00:00.000Z"),
    ...overrides,
  };
}

describe("maliyet tabanı (SM-12)", () => {
  it("küçük token çağrısı cost_minor >= 1 yazar; Math.floor buharlaşması yok", () => {
    // 1 prompt + 1 completion token: floor((1*50 + 1*150)/1_000_000) = 0 olurdu.
    expect(estimateLlmCostMinor({ promptTokens: 1, completionTokens: 1 })).toBe(1);
    expect(estimateLlmCostMinor({ promptTokens: 100, completionTokens: 50 })).toBeGreaterThanOrEqual(1);
    // Sıfır token sıfır maliyet kalır (sahte pozitif yok).
    expect(estimateLlmCostMinor({ promptTokens: 0, completionTokens: 0 })).toBe(0);
    // Büyük çağrılar gerçek oranı öder.
    expect(estimateLlmCostMinor({ promptTokens: 1_000_000, completionTokens: 0 })).toBe(50);
  });

  it("görsel çıktısı muhafazakâr token karşılığı taşır (sahte +1 değil)", () => {
    expect(imageOutputTokenEquivalent({})).toBe(1290);
    expect(imageOutputTokenEquivalent({ GEMINI_IMAGE_OUTPUT_TOKENS: "2000" })).toBe(2000);
    expect(imageOutputTokenEquivalent({ GEMINI_IMAGE_OUTPUT_TOKENS: "bozuk" })).toBe(1290);
  });

  it("sosyal kaynak sicilde tanımlı ve support'tan ayrıdır", () => {
    expect(AI_TOKEN_SOURCES.SOCIAL).toBe("social");
    expect(AI_TOKEN_SOURCES.SOCIAL).not.toBe(AI_TOKEN_SOURCES.SUPPORT);
  });
});

describe("L1 sistem aktörü kimliği (SM-11)", () => {
  beforeEach(() => {
    for (const fn of [findUnique, updateMany, update, create, findMany, generateSocialReply, publishSocialInboundReply]) {
      fn.mockReset();
    }
    updateMany.mockResolvedValue({ count: 1 });
    update.mockResolvedValue({});
    process.env.SUPER_ADMIN_USER_ID = "00000000-0000-4000-8000-000000000001";
  });

  it("generateSocialReply userId:null + social-l1-global scope ile çağrılır (sahte FK yok)", async () => {
    findUnique.mockResolvedValue(inboundRow());
    generateSocialReply.mockResolvedValue({
      draft: "Tezgâha bak: https://yetkin.ai/tezgah",
      source: "gemini",
      note: "ok",
      confidence: 95,
    });
    publishSocialInboundReply.mockResolvedValue({
      ok: true,
      attempted: true,
      reason: "",
      externalReplyId: "r-1",
    });

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    await processSocialInboundAutoReply({ id: "inbound-1", switches: openSwitches() });

    expect(generateSocialReply).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: null,
        rateLimitIdentifier: "social-l1-global",
      }),
    );
    const call = generateSocialReply.mock.calls[0]?.[0] as { userId?: unknown };
    // Sahte `social-inbound:<id>` kimliği asla dönmez.
    expect(String(call.userId)).not.toContain("social-inbound:");
  });

  it("DRAFT satır otomatik yolda atlanır; açık admin aksiyonu yeniden işler", async () => {
    findUnique.mockResolvedValue(inboundRow({ status: "DRAFT", replyDraft: "eski taslak" }));
    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );

    const auto = await processSocialInboundAutoReply({ id: "inbound-1", switches: openSwitches() });
    expect(auto.action).toBe("skipped");
    expect(generateSocialReply).not.toHaveBeenCalled();

    // Açık admin aksiyonu: yeniden üretim yalnız bu bayrakla akar.
    generateSocialReply.mockResolvedValue({
      draft: "Tezgâha bak: https://yetkin.ai/tezgah",
      source: "gemini",
      note: "ok",
      confidence: 40,
    });
    const manual = await processSocialInboundAutoReply({
      id: "inbound-1",
      switches: openSwitches(),
      explicitAdminAction: true,
    });
    expect(manual.action).toBe("hold_l2");
    expect(generateSocialReply).toHaveBeenCalledTimes(1);
  });
});

describe("upsert kesin kimlik listesi (SM-09)", () => {
  beforeEach(() => {
    for (const fn of [create]) {
      fn.mockReset();
    }
  });

  it("createdIds yalnız bu teslimde açılan satırları taşır; replay listeye girmez", async () => {
    create
      .mockResolvedValueOnce({ id: "row-new-1" })
      .mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }))
      .mockResolvedValueOnce({ id: "row-new-2" });

    const { upsertSocialInboundMessages } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await upsertSocialInboundMessages([
      {
        externalId: "meta:ig:c1",
        platform: "INSTAGRAM",
        authorHandle: "a",
        text: "bir",
        receivedAt: new Date(),
        parentExternalId: null,
      },
      {
        externalId: "meta:ig:c2",
        platform: "INSTAGRAM",
        authorHandle: "b",
        text: "iki",
        receivedAt: new Date(),
        parentExternalId: null,
      },
      {
        externalId: "meta:ig:c3",
        platform: "INSTAGRAM",
        authorHandle: "c",
        text: "üç",
        receivedAt: new Date(),
        parentExternalId: null,
      },
    ]);

    expect(result.created).toBe(2);
    expect(result.replayed).toBe(1);
    // Kesin liste: replayed satır yok, sıra korunur, backlog taraması yok.
    expect(result.createdIds).toEqual(["row-new-1", "row-new-2"]);
  });

  it("isUnique tanımayan hata yutulmaz; fırlatılır", async () => {
    create.mockRejectedValueOnce(new Error("connection lost"));
    const { upsertSocialInboundMessages } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    await expect(
      upsertSocialInboundMessages([
        {
          externalId: "meta:ig:c9",
          platform: "INSTAGRAM",
          authorHandle: "a",
          text: "bir",
          receivedAt: new Date(),
          parentExternalId: null,
        },
      ]),
    ).rejects.toThrow("connection lost");
  });
});

describe("açık platforma daraltılmış validasyon (SM-10)", () => {
  function packJson(bodies: Partial<Record<string, string>>): string {
    const template = composeBrandPackage("COMMERCE");
    const posts = template
      .filter((draft) => bodies[draft.platform] !== undefined)
      .map((draft) => ({
        platform: draft.platform,
        title: draft.title,
        body: bodies[draft.platform] ?? draft.body,
        imagePrompt: draft.imagePrompt,
      }));
    return JSON.stringify({ posts });
  }

  it("X kapalıyken X satırı istenmez; bozuk X metni açık platformları düşürmez", () => {
    const valid = composeBrandPackage("COMMERCE");
    const instagram = valid.find((draft) => draft.platform === "INSTAGRAM")!;
    const facebook = valid.find((draft) => draft.platform === "FACEBOOK")!;
    const raw = packJson({
      INSTAGRAM: instagram.body,
      FACEBOOK: facebook.body,
      // X satırı kasıtlı bozuk (link yok) — daraltılmış validasyonda yok sayılmalı.
      X: "link yok kısa",
    });

    const narrowed = acceptModelSocialPack("COMMERCE", raw, ["INSTAGRAM", "FACEBOOK"]);
    expect(narrowed).not.toBeNull();
    expect(narrowed?.map((draft) => draft.platform).sort()).toEqual(["FACEBOOK", "INSTAGRAM"]);

    // Daraltma yoksa (dört platform zorunlu) aynı yük düşer: X bozuk + LinkedIn eksik.
    expect(acceptModelSocialPack("COMMERCE", raw)).toBeNull();
  });

  it("istenmeyen platform satırları doğrulanmadan atlanır; istenen platform eksikse paket düşer", () => {
    const valid = composeBrandPackage("COMMERCE");
    const instagram = valid.find((draft) => draft.platform === "INSTAGRAM")!;
    const raw = packJson({ INSTAGRAM: instagram.body });
    expect(acceptModelSocialPack("COMMERCE", raw, ["INSTAGRAM"])).not.toBeNull();
    // İstenen FACEBOOK yükte yok → zorunluluk sağlanmadı, paket düşer.
    expect(acceptModelSocialPack("COMMERCE", raw, ["INSTAGRAM", "FACEBOOK"])).toBeNull();
  });
});

describe("canlı kimlik bağlantıları (SM-21)", () => {
  it("LinkedIn share/ugcPost ve X tweet kimliği tıklanabilir adrese çevrilir", () => {
    expect(socialExternalPostUrl("LINKEDIN", "urn:li:share:7123456789")).toBe(
      "https://www.linkedin.com/feed/update/urn:li:share:7123456789/",
    );
    expect(socialExternalPostUrl("LINKEDIN", "urn:li:ugcPost:7123456789")).toBe(
      "https://www.linkedin.com/feed/update/urn:li:ugcPost:7123456789/",
    );
    expect(socialExternalPostUrl("X", "1234567890123456789")).toBe(
      "https://x.com/i/web/status/1234567890123456789",
    );
    // Bilinmeyen biçim ve diğer platformlar düz kimlik kalır (uydurma link yok).
    expect(socialExternalPostUrl("LINKEDIN", "abc")).toBeNull();
    expect(socialExternalPostUrl("FACEBOOK", "123_456")).toBeNull();
    expect(socialExternalPostUrl("INSTAGRAM", "")).toBeNull();
    // X flood'unun ilk tweet'i baz alınır.
    expect(socialExternalPostUrl("X", "1234567890123456789,1234567890123456790")).toBe(
      "https://x.com/i/web/status/1234567890123456789",
    );
  });
});

describe("sağlık denetimi hedef kontrolleri (SM-17/SM-18)", () => {
  function linkedinCreds() {
    return {
      linkedinAccessToken: "linkedin-token-value-123456",
      linkedinOrganizationId: "12345678",
      linkedinApiVersion: "202611",
      xApiKey: null,
      xApiSecret: null,
      xAccessToken: null,
      xAccessTokenSecret: null,
      metaAdsAccessToken: null,
      metaAppSecret: null,
      metaPageId: null,
      metaPageAccessToken: null,
      metaInstagramUserId: null,
    };
  }

  it("LinkedIn 200 ama hedef org listede yoksa sağlık düşer", async () => {
    const { verifyConnection } = await import("@/lib/kernel/admin/social-verify");
    const wrongOrg = await verifyConnection("LINKEDIN", linkedinCreds(), async () =>
      new Response(
        JSON.stringify({ elements: [{ organization: "urn:li:organization:99999999" }] }),
        { status: 200 },
      ),
    );
    expect(wrongOrg.ok).toBe(false);
    if (!wrongOrg.ok) {
      expect(wrongOrg.reason).toContain("organizasyon");
    }

    const rightOrg = await verifyConnection("LINKEDIN", linkedinCreds(), async () =>
      new Response(
        JSON.stringify({ elements: [{ organization: "urn:li:organization:12345678" }] }),
        { status: 200 },
      ),
    );
    expect(rightOrg.ok).toBe(true);
  });

  it("Meta sayfa sağlıklı ama IG işletme hesabı yoksa uyarı notu taşır", async () => {
    const { verifyConnection } = await import("@/lib/kernel/admin/social-verify");
    const metaCreds = {
      ...linkedinCreds(),
      metaPageId: "123",
      metaPageAccessToken: "meta-page-token-value-1234",
    };
    const noIg = await verifyConnection("FACEBOOK", metaCreds, async () =>
      new Response(JSON.stringify({ id: "123" }), { status: 200 }),
    );
    expect(noIg.ok).toBe(true);
    if (noIg.ok) {
      expect(noIg.note).toContain("Instagram");
    }

    const withIg = await verifyConnection("FACEBOOK", metaCreds, async () =>
      new Response(
        JSON.stringify({ id: "123", instagram_business_account: { id: "17890000000000000" } }),
        { status: 200 },
      ),
    );
    expect(withIg.ok).toBe(true);
    if (withIg.ok) {
      expect(withIg.note).toBeUndefined();
    }
  });

  it("kapalı kanalda health isteği atılmaz; açık kanal 10 dakika cache'lenir", async () => {
    const { verifySocialConnections } = await import("@/lib/kernel/admin/social-verify");
    let calls = 0;
    const countingFetch = async () => {
      calls += 1;
      return new Response(
        JSON.stringify({ elements: [{ organization: "urn:li:organization:12345678" }] }),
        { status: 200 },
      );
    };
    const off = await verifySocialConnections(linkedinCreds(), countingFetch, {
      switches: {
        autopublishEnabled: true,
        channels: { LINKEDIN: false, META: false, X: false, GEMINI: true },
        autoReplyConfidenceFloor: 80,
        specialDaysEnabled: true,
        source: "database",
      },
    });
    expect(off.linkedin).toEqual({ ok: null, reason: "skipped_disabled" });
    expect(off.meta).toEqual({ ok: null, reason: "skipped_disabled" });
    expect(off.x).toEqual({ ok: null, reason: "skipped_disabled" });
    expect(calls).toBe(0);

    // Açık kanal: ilk çağrı canlı, ikinci çağrı cache'ten (force yoksa).
    const onSwitches = {
      autopublishEnabled: true,
      channels: { LINKEDIN: true, META: false, X: false, GEMINI: true },
      autoReplyConfidenceFloor: 80,
      specialDaysEnabled: true,
      source: "database" as const,
    };
    const first = await verifySocialConnections(linkedinCreds(), countingFetch, { switches: onSwitches });
    const liveCalls = calls;
    expect(first.linkedin.ok).toBe(true);
    expect(liveCalls).toBeGreaterThan(0);
    const second = await verifySocialConnections(linkedinCreds(), countingFetch, { switches: onSwitches });
    expect(second.linkedin.ok).toBe(true);
    expect(calls).toBe(liveCalls);
    // Açık kullanıcı aksiyonu cache'i bypass eder.
    await verifySocialConnections(linkedinCreds(), countingFetch, { switches: onSwitches, force: true });
    expect(calls).toBeGreaterThan(liveCalls);
  });
});
