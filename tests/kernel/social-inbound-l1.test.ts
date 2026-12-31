import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSocialSwitches, type SocialSettingsRow } from "@/lib/kernel/admin/social-policy";

const findUnique = vi.fn();
const updateMany = vi.fn();
const update = vi.fn();
const writeSuperAdminAudit = vi.fn();

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    socialInboundMessage: { findUnique, updateMany, update },
  }),
}));

vi.mock("@/lib/kernel/admin/audit-log", () => ({ writeSuperAdminAudit }));
vi.mock("@/lib/kernel/admin/prisma-super-admin-audit", () => ({
  bindSuperAdminAuditWriter: vi.fn(() => ({})),
}));
vi.mock("@/lib/kernel/observability/log", () => ({ logEvent: vi.fn() }));

const generateSocialReply = vi.fn();
vi.mock("@/lib/kernel/admin/social-generate", () => ({
  generateSocialReply: (...args: unknown[]) => generateSocialReply(...args),
}));

const publishSocialInboundReply = vi.fn();
vi.mock("@/lib/kernel/admin/social-inbound-reply", () => ({
  publishSocialInboundReply: (...args: unknown[]) => publishSocialInboundReply(...args),
}));

vi.mock("@/lib/kernel/admin/social-env", () => ({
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
}));

const ADMIN_ID = "00000000-0000-4000-8000-000000000001";

function rowOf(overrides: Record<string, unknown> = {}) {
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

/** Gemini + Meta açık. */
function openRow(overrides: Partial<SocialSettingsRow> = {}) {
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

const DRAFT_OK = "Ürün kartı için tezgâha bak: https://yetkin.ai/tezgah";

describe("L1 otomatik yanıt işleyici", () => {
  beforeEach(() => {
    for (const fn of [
      findUnique,
      updateMany,
      update,
      writeSuperAdminAudit,
      generateSocialReply,
      publishSocialInboundReply,
    ]) {
      fn.mockReset();
    }
    updateMany.mockResolvedValue({ count: 1 });
    update.mockResolvedValue({});
    writeSuperAdminAudit.mockResolvedValue(true);
    process.env.SUPER_ADMIN_USER_ID = ADMIN_ID;
  });

  it("standart soru + yüksek güven → L1 gönderir ve auto_replied işaretler", async () => {
    findUnique.mockResolvedValue(rowOf());
    generateSocialReply.mockResolvedValue({
      draft: DRAFT_OK,
      source: "gemini",
      note: "ok",
      confidence: 92,
    });
    publishSocialInboundReply.mockResolvedValue({
      ok: true,
      attempted: true,
      reason: "",
      externalReplyId: "reply-9",
    });

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await processSocialInboundAutoReply({ id: "inbound-1", switches: openRow() });

    expect(result.action).toBe("auto_send");
    expect(result.sent).toBe(true);
    // Claim: NEW + autoReplied:false koşuluyla SENDING.
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "inbound-1", status: "NEW", autoReplied: false },
        data: expect.objectContaining({ status: "SENDING" }),
      }),
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "SENT", autoReplied: true }),
      }),
    );
    expect(writeSuperAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "social.reply.auto" }),
    );
  });

  it("şikâyet metninde model **hiç** çağrılmaz; satır L2'ye düşer", async () => {
    findUnique.mockResolvedValue(rowOf({ text: "Şikayetçiyim, iade istiyorum." }));

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await processSocialInboundAutoReply({ id: "inbound-1", switches: openRow() });

    expect(result.action).toBe("hold_l2");
    expect(result.escalationReason).toBe("sensitive");
    expect(generateSocialReply).not.toHaveBeenCalled();
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ escalationReason: "sensitive" }),
      }),
    );
  });

  it("Gemini şalteri kapalıyken model hiç çağrılmaz; satır auto_reply_disabled ile L2'de kalır", async () => {
    findUnique.mockResolvedValue(rowOf());
    generateSocialReply.mockResolvedValue({
      draft: DRAFT_OK,
      source: "gemini",
      note: "ok",
      confidence: 95,
    });

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await processSocialInboundAutoReply({
      id: "inbound-1",
      switches: openRow({ geminiAutoReplyEnabled: false }),
    });

    expect(result.action).toBe("hold_l2");
    // Durdurucu sebep: preflight'ta model hiç çağrılmaz (SM-09). Eskisi `none`
    // döndürüyor, kapıdan geçemediği için model yine çağrılıyordu.
    expect(result.escalationReason).toBe("auto_reply_disabled");
    expect(generateSocialReply).not.toHaveBeenCalled();
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
    // Taslak yazılmaz: şalter kapalıyken üretim yok; satır taslaksız insan onayına düşer.
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ escalationReason: "auto_reply_disabled" }),
      }),
    );
    const draftWrites = updateMany.mock.calls.filter(
      (call) => call[0]?.data?.replyDraft !== undefined,
    );
    expect(draftWrites).toHaveLength(0);
  });

  it("şablon yanıt (model yok) canlıya gitmez; düşük güvenle L2", async () => {
    findUnique.mockResolvedValue(rowOf());
    generateSocialReply.mockResolvedValue({
      draft: DRAFT_OK,
      source: "template",
      note: "no-key",
      confidence: null,
    });

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await processSocialInboundAutoReply({ id: "inbound-1", switches: openRow() });

    expect(result.action).toBe("hold_l2");
    expect(result.escalationReason).toBe("low_confidence");
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
  });

  it("düşük güven L2'ye düşer; eşik panelden yükseltilebilir", async () => {
    findUnique.mockResolvedValue(rowOf());
    generateSocialReply.mockResolvedValue({
      draft: DRAFT_OK,
      source: "gemini",
      note: "ok",
      confidence: 85,
    });

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await processSocialInboundAutoReply({
      id: "inbound-1",
      switches: openRow({ autoReplyConfidenceFloor: 90 }),
    });

    expect(result.action).toBe("hold_l2");
    expect(result.detail).toBe("confidence_below_floor");
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
  });

  it("platform gönderimi düşerse SENT yazılmaz; satır DRAFT'a iner", async () => {
    findUnique.mockResolvedValue(rowOf());
    generateSocialReply.mockResolvedValue({
      draft: DRAFT_OK,
      source: "gemini",
      note: "ok",
      confidence: 92,
    });
    publishSocialInboundReply.mockResolvedValue({
      ok: false,
      attempted: true,
      reason: "Meta 400: hata",
      externalReplyId: null,
    });

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await processSocialInboundAutoReply({ id: "inbound-1", switches: openRow() });

    expect(result.action).toBe("hold_l2");
    expect(result.sent).toBe(false);
    // Uydurma başarı yok: SENT yazılmadı.
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "DRAFT" }),
      }),
    );
    expect(update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "SENT" }) }),
    );
  });

  it("SENT / SENDING / autoReplied satırlar atlanır (çift L1 yok)", async () => {
    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    for (const row of [
      rowOf({ status: "SENT" }),
      rowOf({ status: "SENDING" }),
      rowOf({ autoReplied: true }),
    ]) {
      findUnique.mockResolvedValue(row);
      const result = await processSocialInboundAutoReply({ id: "inbound-1", switches: openRow() });
      expect(result.action).toBe("skipped");
    }
    expect(generateSocialReply).not.toHaveBeenCalled();
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
  });

  it("claim kaybedilirse platform çağrısı yapılmaz (eşzamanlı adım)", async () => {
    findUnique.mockResolvedValue(rowOf());
    generateSocialReply.mockResolvedValue({
      draft: DRAFT_OK,
      source: "gemini",
      note: "ok",
      confidence: 92,
    });
    updateMany.mockResolvedValue({ count: 0 });

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await processSocialInboundAutoReply({ id: "inbound-1", switches: openRow() });

    expect(result.action).toBe("skipped");
    expect(result.detail).toBe("claim_lost");
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
  });

  it("DM kaydı (externalId :dm:) L2'ye düşer, model çağrılmaz", async () => {
    findUnique.mockResolvedValue(
      rowOf({ platform: "FACEBOOK", externalId: "meta:fb:dm:m1", parentExternalId: null }),
    );

    const { processSocialInboundAutoReply } = await import(
      "@/lib/kernel/admin/social-inbound-write"
    );
    const result = await processSocialInboundAutoReply({ id: "inbound-1", switches: openRow() });

    expect(result.action).toBe("hold_l2");
    expect(result.escalationReason).toBe("dm_request");
    expect(generateSocialReply).not.toHaveBeenCalled();
  });
});

describe("otonom yayın kapısı — kanal şalteri", () => {
  it("panel satırı kapalıysa otonom durur; satır yoksa env yedeği okunur", async () => {
    const { readSocialAutopublishGate } = await import("@/lib/kernel/jobs/social-publish-hook");
    const previousDb = process.env.DATABASE_URL;
    const previousFlag = process.env.SOCIAL_AUTOPUBLISH_ENABLED;
    process.env.DATABASE_URL = process.env.DATABASE_URL?.trim() || "postgresql://local/test";
    // Şalter DB okuması testte bağlanmaz → env yedeğine iner (fail-soft, fail-open değil).
    process.env.SOCIAL_AUTOPUBLISH_ENABLED = "false";
    try {
      // DB erişimi yok: `readSocialSwitches` env yedeğiyle döner → engine_disabled.
      const gate = await readSocialAutopublishGate();
      expect(gate.skip).toBe(true);
      expect(["engine_disabled", "daily_limit_reached"]).toContain(
        gate.skip ? gate.reason : "none",
      );
    } finally {
      if (previousDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDb;
      if (previousFlag === undefined) delete process.env.SOCIAL_AUTOPUBLISH_ENABLED;
      else process.env.SOCIAL_AUTOPUBLISH_ENABLED = previousFlag;
      delete process.env.SUPER_ADMIN_USER_ID;
    }
  });
});
