import { beforeEach, describe, expect, it, vi } from "vitest";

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

vi.mock("@/lib/kernel/admin/social-env", () => ({
  loadMergedSocialEnv: () => ({}),
  readSocialCredentials: () => ({
    linkedinAccessToken: null,
    linkedinOrganizationId: null,
    linkedinApiVersion: "202610",
    xApiKey: "x-api-key-value-1234",
    xApiSecret: "x-api-secret-value-1234",
    xAccessToken: "x-access-token-value-1234",
    xAccessTokenSecret: "x-access-secret-value-1234",
    metaAdsAccessToken: null,
    metaAppSecret: null,
    metaPageId: "123",
    metaPageAccessToken: "meta-page-token-value-1234",
    metaInstagramUserId: "17890000000000000",
  }),
}));

function inboundRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "inbound-1",
    externalId: "meta:ig:c1",
    platform: "INSTAGRAM",
    authorHandle: "esnaf",
    text: "Hibe kesin mi?",
    receivedAt: new Date("2026-11-29T00:00:00.000Z"),
    status: "DRAFT",
    parentExternalId: "media-1",
    replyDraft: "Taslak https://yetkin.ai/hibe",
    replyModule: "TUBITAK_1507",
    replyExternalId: null,
    lastError: "",
    createdAt: new Date("2026-11-29T00:00:00.000Z"),
    updatedAt: new Date("2026-11-29T00:00:00.000Z"),
    ...overrides,
  };
}

describe("gelen kutu gönderim kilidi", () => {
  beforeEach(() => {
    for (const fn of [findUnique, updateMany, update, create, findMany, generateSocialReply, publishSocialInboundReply]) {
      fn.mockReset();
    }
    updateMany.mockResolvedValue({ count: 1 });
  });

  it("ikinci onay tıkı platforma çıkmaz; ilk sonucu döner", async () => {
    findUnique.mockResolvedValue(
      inboundRow({ status: "SENT", replyExternalId: "reply-9" }),
    );
    const { sendSocialInboundReply } = await import("@/lib/kernel/admin/social-inbound-write");
    const result = await sendSocialInboundReply({ id: "inbound-1" });
    expect(result.sent).toBe(true);
    expect(result.duplicate).toBe(true);
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
  });

  it("eşzamanlı ikinci istek SENDING görürse 409", async () => {
    findUnique.mockResolvedValueOnce(inboundRow({ status: "SENDING" }));
    const { sendSocialInboundReply } = await import("@/lib/kernel/admin/social-inbound-write");
    await expect(sendSocialInboundReply({ id: "inbound-1" })).rejects.toMatchObject({ status: 409 });
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
  });

  it("claim yarışı kaybedilirse 409; platform çağrısı yok", async () => {
    findUnique
      .mockResolvedValueOnce(inboundRow())
      .mockResolvedValueOnce(inboundRow({ status: "SENDING" }));
    updateMany.mockResolvedValueOnce({ count: 0 });
    const { sendSocialInboundReply } = await import("@/lib/kernel/admin/social-inbound-write");
    await expect(sendSocialInboundReply({ id: "inbound-1" })).rejects.toMatchObject({ status: 409 });
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
  });

  it("taslak üretilmeden send çağrısı 400 döner", async () => {
    findUnique.mockResolvedValue(
      inboundRow({ status: "NEW", replyDraft: "" }),
    );
    const { sendSocialInboundReply } = await import("@/lib/kernel/admin/social-inbound-write");
    await expect(sendSocialInboundReply({ id: "inbound-1" })).rejects.toMatchObject({ status: 400 });
    expect(publishSocialInboundReply).not.toHaveBeenCalled();
  });

  it("başarılı gönderim SENT + platform kimliği yazar", async () => {
    findUnique
      .mockResolvedValueOnce(inboundRow())
      .mockResolvedValueOnce(inboundRow({ status: "SENDING" }));
    publishSocialInboundReply.mockResolvedValueOnce({
      ok: true,
      attempted: true,
      reason: "",
      externalReplyId: "reply-42",
    });
    update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
      inboundRow({ ...data }),
    );

    const { sendSocialInboundReply } = await import("@/lib/kernel/admin/social-inbound-write");
    const result = await sendSocialInboundReply({ id: "inbound-1" });
    expect(result.sent).toBe(true);
    expect(result.view.status).toBe("SENT");
    expect(result.view.replyExternalId).toBe("reply-42");
    // Claim gerçekten SENDING yazdı.
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "SENDING" }) }),
    );
  });

  it("platform hatası FAILED yazar, kilit açık kalır", async () => {
    findUnique.mockResolvedValueOnce(inboundRow());
    publishSocialInboundReply.mockResolvedValueOnce({
      ok: false,
      attempted: true,
      reason: "Meta 400: hata",
      externalReplyId: null,
    });
    update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
      inboundRow({ ...data }),
    );
    const { sendSocialInboundReply } = await import("@/lib/kernel/admin/social-inbound-write");
    const result = await sendSocialInboundReply({ id: "inbound-1" });
    expect(result.sent).toBe(false);
    expect(result.view.status).toBe("FAILED");
    expect(result.view.lastError).toContain("Meta 400");
  });

  it("operatör seçtiği modül sessizce ezilmez", async () => {
    findUnique.mockResolvedValue(inboundRow({ replyModule: null, text: "Ürün kartı lazım" }));
    generateSocialReply.mockResolvedValueOnce({
      draft: "Taslak https://yetkin.ai/e-ticaret",
      source: "template",
      note: "no-key",
    });
    update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
      inboundRow({ ...data }),
    );
    const { draftSocialInboundReply } = await import("@/lib/kernel/admin/social-inbound-write");
    const { resolveSocialSwitches } = await import("@/lib/kernel/admin/social-policy");
    const result = await draftSocialInboundReply({
      id: "inbound-1",
      module: "COMMERCE",
      userId: "00000000-0000-4000-8000-000000000001",
      switches: resolveSocialSwitches({
        autopublishEnabled: true,
        metaEnabled: true,
        linkedinEnabled: true,
        xEnabled: true,
        geminiAutoReplyEnabled: true,
        autoReplyConfidenceFloor: 80,
        specialDaysEnabled: true,
      }),
    });
    expect(generateSocialReply).toHaveBeenCalledWith(
      expect.objectContaining({ module: "COMMERCE" }),
    );
    expect(result.view.replyModule).toBe("COMMERCE");
  });
});
