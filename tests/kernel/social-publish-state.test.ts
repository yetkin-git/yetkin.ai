import { beforeEach, describe, expect, it, vi } from "vitest";
import { SOCIAL_MAX_PUBLISH_ATTEMPTS } from "@/lib/kernel/admin/social-desk";
import { DEFAULT_LINKEDIN_API_VERSION } from "@/lib/kernel/admin/social-env";
import { resolveSocialSwitches, type SocialSettingsRow } from "@/lib/kernel/admin/social-policy";

/** Tüm kanallar + Gemini açık (test ortamında env varsayılanı GEMINI=false'dur). */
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

const findUnique = vi.fn();
const updateMany = vi.fn();
const update = vi.fn();
const deleteMany = vi.fn();
const count = vi.fn();
const findMany = vi.fn();
const create = vi.fn();
const writeSuperAdminAudit = vi.fn();
const logEvent = vi.fn();

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    socialPostQueueItem: {
      findUnique,
      updateMany,
      update,
      deleteMany,
      count,
      findMany,
      create,
    },
  }),
}));

vi.mock("@/lib/kernel/admin/audit-log", () => ({
  writeSuperAdminAudit,
}));

vi.mock("@/lib/kernel/admin/prisma-super-admin-audit", () => ({
  bindSuperAdminAuditWriter: vi.fn(() => ({})),
}));

vi.mock("@/lib/kernel/observability/log", () => ({
  logEvent: (...args: unknown[]) => logEvent(...args),
}));

/** Ağa hiç çıkılmadığını kanıtlamak için sağlık kapısı sahte. */
const verifyConnection = vi.fn();
vi.mock("@/lib/kernel/admin/social-verify", () => ({
  verifyConnection: (...args: unknown[]) => verifyConnection(...args),
}));

const publishSocialDraft = vi.fn();
vi.mock("@/lib/kernel/admin/social-publish", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/kernel/admin/social-publish")>();
  return {
    ...actual,
    publishSocialDraft: (...args: unknown[]) => publishSocialDraft(...args),
  };
});

const generateSocialImage = vi.fn();
vi.mock("@/lib/kernel/admin/social-image", () => ({
  generateSocialImage: (...args: unknown[]) => generateSocialImage(...args),
}));

const CREDS = {
  LINKEDIN_ACCESS_TOKEN: "linkedin-token-value-123456",
  LINKEDIN_ORGANIZATION_ID: "12345678",
  LINKEDIN_API_VERSION: DEFAULT_LINKEDIN_API_VERSION,
  X_API_KEY: "x-api-key-value-1234",
  X_API_SECRET: "x-api-secret-value-1234",
  X_ACCESS_TOKEN: "x-access-token-value-1234",
  X_ACCESS_TOKEN_SECRET: "x-access-secret-value-1234",
  META_PAGE_ID: "123",
  META_PAGE_ACCESS_TOKEN: "meta-page-token-value-1234",
  META_INSTAGRAM_USER_ID: "17890000000000000",
};

function rowOf(overrides: Record<string, unknown> = {}) {
  return {
    id: "row-1",
    module: "AI_TEZGAH",
    platform: "LINKEDIN",
    title: "Başlık",
    body: "Gövde https://yetkin.ai/tezgah",
    imageUrl: null,
    imagePrompt: "",
    targetUrl: "https://yetkin.ai/tezgah",
    status: "DRAFT",
    externalPostId: null,
    lastError: "",
    actorUserId: "00000000-0000-4000-8000-000000000001",
    publishedAt: null,
    scheduledAt: null,
    attempts: 0,
    nextRetryAt: null,
    lastAttemptAt: null,
    autoApproved: false,
    createdAt: new Date("2026-11-29T00:00:00.000Z"),
    updatedAt: new Date("2026-11-29T00:00:00.000Z"),
    ...overrides,
  };
}

function editOf(row: ReturnType<typeof rowOf>) {
  return {
    id: row.id as string,
    title: row.title as string,
    body: row.body as string,
    imageUrl: row.imageUrl as string | null,
    imagePrompt: row.imagePrompt as string,
    targetUrl: row.targetUrl as string,
  };
}

const OUTCOME_OK = {
  ok: true,
  attempted: true,
  partial: false,
  rateLimited: false,
  retryAfterMs: null,
  reason: "",
  externalPostId: "urn:li:share:1",
};

const AUTO_ADMIN_ID = "00000000-0000-4000-8000-000000000099";

describe("social publish durum makinesi", () => {
  beforeEach(() => {
    for (const fn of [
      findUnique,
      updateMany,
      update,
      deleteMany,
      count,
      findMany,
      create,
      verifyConnection,
      publishSocialDraft,
      generateSocialImage,
      writeSuperAdminAudit,
      logEvent,
    ]) {
      fn.mockReset();
    }
    writeSuperAdminAudit.mockResolvedValue(true);
    process.env.LINKEDIN_ACCESS_TOKEN = CREDS.LINKEDIN_ACCESS_TOKEN;
    process.env.LINKEDIN_ORGANIZATION_ID = CREDS.LINKEDIN_ORGANIZATION_ID;
    process.env.X_API_KEY = CREDS.X_API_KEY;
    process.env.X_API_SECRET = CREDS.X_API_SECRET;
    process.env.X_ACCESS_TOKEN = CREDS.X_ACCESS_TOKEN;
    process.env.X_ACCESS_TOKEN_SECRET = CREDS.X_ACCESS_TOKEN_SECRET;
    process.env.META_PAGE_ID = CREDS.META_PAGE_ID;
    process.env.META_PAGE_ACCESS_TOKEN = CREDS.META_PAGE_ACCESS_TOKEN;
    process.env.META_INSTAGRAM_USER_ID = CREDS.META_INSTAGRAM_USER_ID;
    verifyConnection.mockResolvedValue({ ok: true, attempted: true });
    updateMany.mockResolvedValue({ count: 1 });
    update.mockResolvedValue({});
  });

  it("eşzamanlı ikinci yayın claim'i kaybederse 409 fırlatır ve platform çağrısı tek kalır", async () => {
    const row = rowOf();
    findUnique.mockResolvedValueOnce(row);
    // 1. updateMany = takılı PUBLISHING süpürücüsü (0 satır), 2. = claim (kaybetti).
    updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 });
    findUnique.mockResolvedValueOnce(rowOf({ status: "PUBLISHING" }));

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    await expect(publishSocialQueueItem(editOf(row))).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("yayınlanıyor"),
    });
    expect(publishSocialDraft).not.toHaveBeenCalled();
  });

  it("PUBLISHED satır ikinci kez yayınlanmaz; sonuç yayında olarak döner", async () => {
    const row = rowOf({
      status: "PUBLISHED",
      externalPostId: "urn:li:share:9",
      publishedAt: new Date("2026-11-29T01:00:00.000Z"),
    });
    findUnique.mockResolvedValue(row);

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row));
    expect(result.published).toBe(true);
    expect(result.externalPostId).toBe("urn:li:share:9");
    expect(publishSocialDraft).not.toHaveBeenCalled();
  });

  it("kısmi X yayını canlı kimlikle PARTIAL yazar ve yeniden denemede yalnız eksikleri atar", async () => {
    const row = rowOf({
      platform: "X",
      status: "DRAFT",
      body: "Bir.\n---\nİki.",
    });
    findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(rowOf({ ...row, status: "PUBLISHING" }));
    publishSocialDraft.mockResolvedValueOnce({
      ok: false,
      attempted: true,
      partial: true,
      rateLimited: false,
      retryAfterMs: null,
      reason: "X kısmi yayın (tw1). X 500: hata",
      externalPostId: "tw1",
    });

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row));
    expect(result.status).toBe("PARTIAL");
    expect(result.externalPostId).toBe("tw1");
    const patch = updateMany.mock.calls.at(-1)?.[0] as {
      where: { status: string };
      data: { status: string; externalPostId: string; publishedAt: unknown };
    };
    expect(patch.where.status).toBe("PUBLISHING");
    expect(patch.data.status).toBe("PARTIAL");
    expect(patch.data.externalPostId).toBe("tw1");
    expect(patch.data.publishedAt).toBeInstanceOf(Date);
  });

  it("429 yanıtı RETRY + nextRetryAt yazar (FAILED değil)", async () => {
    const row = rowOf();
    findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(rowOf({ status: "PUBLISHING" }));
    publishSocialDraft.mockResolvedValueOnce({
      ok: false,
      attempted: true,
      partial: false,
      rateLimited: true,
      retryAfterMs: 30_000,
      reason: "LinkedIn 429: limit",
      externalPostId: null,
    });

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row));
    expect(result.status).toBe("RETRY");
    expect(result.nextRetryAt).toBeTruthy();
    const patch = updateMany.mock.calls.at(-1)?.[0] as {
      data: { status: string; nextRetryAt: Date };
    };
    expect(patch.data.status).toBe("RETRY");
    expect(patch.data.nextRetryAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("terminal FAILED satır cron seçiminden düşer ve tekil adımda publish.failed üretmez", async () => {
    const terminal = rowOf({
      id: "terminal-row",
      status: "FAILED",
      attempts: SOCIAL_MAX_PUBLISH_ATTEMPTS,
      autoApproved: true,
      scheduledAt: new Date(Date.now() - 60_000),
    });
    const eligible = rowOf({
      id: "eligible-row",
      autoApproved: true,
      scheduledAt: new Date(Date.now() - 60_000),
    });
    findMany.mockResolvedValueOnce([terminal, eligible]);

    const { listDueSocialPublishIds, publishDueSocialQueueItem } = await import(
      "@/lib/kernel/admin/social-write"
    );
    const ids = await listDueSocialPublishIds(10);

    expect(ids).toEqual(["eligible-row"]);
    const query = findMany.mock.calls[0]?.[0] as {
      where: { attempts?: { lt?: number }; autoApproved?: boolean };
    };
    expect(query.where.autoApproved).toBe(true);
    expect(query.where.attempts).toEqual({ lt: SOCIAL_MAX_PUBLISH_ATTEMPTS });

    findUnique.mockResolvedValueOnce(terminal);
    const outcome = await publishDueSocialQueueItem(terminal.id);
    expect(outcome.skipped).toBe("publish_attempts_exhausted");
    expect(outcome.published).toBe(false);
    expect(publishSocialDraft).not.toHaveBeenCalled();
    expect(logEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ event: "social.publish.failed" }),
    );
  });

  it("sağlık kapısı düşerse yayın denenmez ve durum BLOCKED olur", async () => {
    const row = rowOf();
    findUnique.mockResolvedValueOnce(row);
    verifyConnection.mockResolvedValueOnce({
      ok: false,
      attempted: true,
      reason: "LinkedIn jetonu geçersiz veya süresi dolmuş. Yayın denenmez.",
    });

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row));
    expect(result.status).toBe("BLOCKED");
    expect(result.published).toBe(false);
    expect(publishSocialDraft).not.toHaveBeenCalled();
  });

  it("Instagram görseli yoksa üretir, kovaya yazar ve o URL ile yayınlar", async () => {
    const row = rowOf({
      platform: "INSTAGRAM",
      imageUrl: null,
      imagePrompt: "Sade masa, açık mavi ekran, fiyat etiketi yok.",
    });
    findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(rowOf({ ...row, status: "PUBLISHING" }));
    generateSocialImage.mockResolvedValueOnce({
      ok: true,
      imageUrl: "https://cdn.yetkin.ai/media/social/abc.png",
      objectKey: "media/social/abc.png",
      model: "gemini-image",
    });
    publishSocialDraft.mockResolvedValueOnce({ ...OUTCOME_OK, externalPostId: "ig-1" });

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(
      { ...editOf(row), imageUrl: null },
      { switches: openSwitches() },
    );
    expect(publishSocialDraft).toHaveBeenCalledWith(
      expect.objectContaining({ imageUrl: "https://cdn.yetkin.ai/media/social/abc.png" }),
      expect.anything(),
    );
    expect(result.status).toBe("PUBLISHED");
    const patch = updateMany.mock.calls.at(-1)?.[0] as { data: { imageUrl: string } };
    expect(patch.data.imageUrl).toBe("https://cdn.yetkin.ai/media/social/abc.png");
    // Görsel URL platform publish'ten **önce** kalıcı yazılır (SM-08): publish
    // öncesi bir updateMany çağrısı imageUrl'i taşır.
    const earlyPersist = updateMany.mock.calls.find(
      (call) =>
        call[0]?.where?.status === "PUBLISHING" &&
        call[0]?.data?.imageUrl === "https://cdn.yetkin.ai/media/social/abc.png" &&
        Object.keys(call[0].data).length === 1,
    );
    expect(earlyPersist).toBeTruthy();
  });

  it("Instagram görseli Gemini şalteri kapalıyken hiç üretilmez; satır BLOCKED kalır", async () => {
    const row = rowOf({
      platform: "INSTAGRAM",
      imageUrl: null,
      imagePrompt: "Sade masa, açık mavi ekran.",
    });
    findUnique.mockResolvedValueOnce(row);

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(
      { ...editOf(row), imageUrl: null },
      { switches: openSwitches({ geminiAutoReplyEnabled: false }) },
    );
    expect(result.status).toBe("BLOCKED");
    expect(result.reason).toContain("Gemini şalteri kapalı");
    // 0 model çağrısı: şalter kapalıyken görsel üretimi denenmez (SM-08).
    expect(generateSocialImage).not.toHaveBeenCalled();
    expect(publishSocialDraft).not.toHaveBeenCalled();
  });

  it("Instagram görseli üretilemezse BLOCKED olur ve platforma çıkılmaz", async () => {
    const row = rowOf({
      platform: "INSTAGRAM",
      imageUrl: null,
      imagePrompt: "Sade masa, açık mavi ekran.",
    });
    findUnique.mockResolvedValueOnce(row);
    generateSocialImage.mockResolvedValueOnce({
      ok: false,
      attempted: false,
      reason: "Görsel kovası yapılandırılmamış.",
    });

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(
      { ...editOf(row), imageUrl: null },
      { switches: openSwitches() },
    );
    expect(result.status).toBe("BLOCKED");
    expect(publishSocialDraft).not.toHaveBeenCalled();
  });

  it("Instagram görseli ve açıklaması da yoksa ağa çıkmadan reddeder", async () => {
    const row = rowOf({ platform: "INSTAGRAM", imageUrl: null, imagePrompt: "" });
    findUnique.mockResolvedValueOnce(row);

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem({ ...editOf(row), imageUrl: null });
    expect(result.published).toBe(false);
    expect(result.reason).toContain("Görsel");
    expect(generateSocialImage).not.toHaveBeenCalled();
    expect(publishSocialDraft).not.toHaveBeenCalled();
  });

  it("403 kalıcı hatasında ilk denemede BLOCKED olur; otomatik retry yazılmaz (SM-20)", async () => {
    const row = rowOf();
    findUnique.mockResolvedValueOnce(row);
    publishSocialDraft.mockResolvedValueOnce({
      ok: false,
      attempted: true,
      partial: false,
      rateLimited: false,
      permanent: true,
      retryAfterMs: null,
      reason: "Facebook 403: yetki yok",
      externalPostId: null,
    });

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row), { switches: openSwitches() });
    expect(result.status).toBe("BLOCKED");
    expect(result.published).toBe(false);
    const patch = updateMany.mock.calls.at(-1)?.[0] as {
      data: { status: string; nextRetryAt: Date | null };
    };
    expect(patch.data.status).toBe("BLOCKED");
    expect(patch.data.nextRetryAt).toBeNull();
  });

  it("terminal FAILED mesajı kök hatayı korur (En fazla N deneme — Son hata)", async () => {
    const row = rowOf({
      attempts: SOCIAL_MAX_PUBLISH_ATTEMPTS,
      status: "FAILED",
      lastError: "Facebook 403: sayfa yetkisi yok",
    });
    findUnique.mockResolvedValueOnce(row);

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row), { switches: openSwitches() });
    expect(result.status).toBe("FAILED");
    expect(result.reason).toContain("En fazla 3");
    // Kök hata ezilmez: terminal mesaj önceki platform hatasını taşır.
    expect(result.reason).toContain("Facebook 403: sayfa yetkisi yok");
    const patch = update.mock.calls.at(-1)?.[0] as { data: { lastError: string } };
    expect(patch.data.lastError).toContain("Son hata: Facebook 403");
  });

  it("otonom yayında SUPER_ADMIN_USER_ID tanımlıysa social.publish.auto denetim satırı yazar", async () => {
    const previous = process.env.SUPER_ADMIN_USER_ID;
    process.env.SUPER_ADMIN_USER_ID = AUTO_ADMIN_ID;
    const row = rowOf();
    findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(rowOf({ status: "PUBLISHING" }));
    publishSocialDraft.mockResolvedValueOnce(OUTCOME_OK);

    try {
      const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
      const result = await publishSocialQueueItem(editOf(row), {
        requestId: "autopublish:row-1",
      });
      expect(result.published).toBe(true);
      expect(writeSuperAdminAudit).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          actorUserId: AUTO_ADMIN_ID,
          action: "social.publish.auto",
          target: "row-1",
          detail: expect.stringContaining("externalPostId="),
        }),
      );
    } finally {
      if (previous === undefined) {
        delete process.env.SUPER_ADMIN_USER_ID;
      } else {
        process.env.SUPER_ADMIN_USER_ID = previous;
      }
    }
  });

  it("manuel yayında social.publish yazar; auto eylemi açılmaz", async () => {
    const previous = process.env.SUPER_ADMIN_USER_ID;
    process.env.SUPER_ADMIN_USER_ID = AUTO_ADMIN_ID;
    const actor = "00000000-0000-4000-8000-000000000001";
    const row = rowOf();
    findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(rowOf({ status: "PUBLISHING" }));
    publishSocialDraft.mockResolvedValueOnce(OUTCOME_OK);

    try {
      const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
      await publishSocialQueueItem(editOf(row), { actorUserId: actor });
      expect(writeSuperAdminAudit).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          actorUserId: actor,
          action: "social.publish",
        }),
      );
      expect(writeSuperAdminAudit).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ action: "social.publish.auto" }),
      );
    } finally {
      if (previous === undefined) {
        delete process.env.SUPER_ADMIN_USER_ID;
      } else {
        process.env.SUPER_ADMIN_USER_ID = previous;
      }
    }
  });

  it("SUPER_ADMIN_USER_ID yoksa otonom yayın denetim satırı açmaz", async () => {
    const previous = process.env.SUPER_ADMIN_USER_ID;
    delete process.env.SUPER_ADMIN_USER_ID;
    const row = rowOf();
    findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(rowOf({ status: "PUBLISHING" }));
    publishSocialDraft.mockResolvedValueOnce(OUTCOME_OK);

    try {
      const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
      await publishSocialQueueItem(editOf(row), { requestId: "autopublish:row-1" });
      expect(writeSuperAdminAudit).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) {
        delete process.env.SUPER_ADMIN_USER_ID;
      } else {
        process.env.SUPER_ADMIN_USER_ID = previous;
      }
    }
  });
});

describe("social kuyruk yönetimi kuralları", () => {
  beforeEach(() => {
    for (const fn of [findUnique, updateMany, deleteMany]) {
      fn.mockReset();
    }
  });

  it("canlıya gitmiş satır arşivlenmez (tavan sayacı korunur)", async () => {
    findUnique.mockResolvedValue({ id: "row-9", status: "PUBLISHED", platform: "X" });
    const { archiveSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    await expect(archiveSocialQueueItem("row-9")).rejects.toMatchObject({ status: 409 });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("kısmi yayın satırı da arşivlenmez", async () => {
    findUnique.mockResolvedValue({ id: "row-10", status: "PARTIAL", platform: "X" });
    const { archiveSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    await expect(archiveSocialQueueItem("row-10")).rejects.toMatchObject({ status: 409 });
  });

  it("canlı gönderim izi olan satır sert silinmez", async () => {
    findUnique.mockResolvedValue({
      id: "row-11",
      status: "FAILED",
      externalPostId: "tw-orphan",
      publishedAt: null,
    });
    const { deleteSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    await expect(deleteSocialQueueItem("row-11")).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("silinmez"),
    });
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("bayat sekme düzenlemesi yayınlanmış satıra yazmaz", async () => {
    findUnique
      .mockResolvedValueOnce({ id: "row-12", status: "DRAFT", platform: "X", module: "AI_TEZGAH" })
      .mockResolvedValueOnce({ id: "row-12", status: "PUBLISHED" });
    updateMany.mockResolvedValueOnce({ count: 0 });

    const { saveSocialDraft } = await import("@/lib/kernel/admin/social-write");
    await expect(
      saveSocialDraft({
        id: "row-12",
        title: "Yeni",
        body: "Gövde https://yetkin.ai/tezgah",
        imageUrl: null,
        imagePrompt: "",
        targetUrl: "https://yetkin.ai/tezgah",
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("zamanlama yarış kaybederse 409 fırlatır", async () => {
    findUnique.mockResolvedValueOnce({ id: "row-13", status: "DRAFT" });
    updateMany.mockResolvedValueOnce({ count: 0 });
    const { scheduleSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    await expect(
      scheduleSocialQueueItem({ id: "row-13", scheduledAt: "2026-12-01T09:00:00.000Z" }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
