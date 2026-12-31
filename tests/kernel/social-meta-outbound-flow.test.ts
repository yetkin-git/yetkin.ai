import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LINKEDIN_API_VERSION } from "@/lib/kernel/admin/social-env";
import {
  composeBrandPackage,
  publishTextIssue,
  type SocialDraft,
} from "@/lib/kernel/admin/social-desk";

const findUnique = vi.fn();
const updateMany = vi.fn();
const update = vi.fn();
const findFirst = vi.fn();

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    socialPostQueueItem: { findUnique, updateMany, update, findFirst },
  }),
}));
vi.mock("@/lib/kernel/admin/audit-log", () => ({ writeSuperAdminAudit: vi.fn(async () => true) }));
vi.mock("@/lib/kernel/admin/prisma-super-admin-audit", () => ({
  bindSuperAdminAuditWriter: vi.fn(() => ({})),
}));
vi.mock("@/lib/kernel/observability/log", () => ({ logEvent: vi.fn() }));

/** Sağlık kapısı yeşil: test ağa çıkmaz, Graph akışını sahte fetch ile sürer. */
vi.mock("@/lib/kernel/admin/social-verify", () => ({
  verifyConnection: vi.fn(async () => ({ ok: true, attempted: true })),
}));

const generateSocialImage = vi.fn();
vi.mock("@/lib/kernel/admin/social-image", () => ({
  generateSocialImage: (...args: unknown[]) => generateSocialImage(...args),
}));

const publishSocialDraft = vi.fn();
vi.mock("@/lib/kernel/admin/social-publish", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/kernel/admin/social-publish")>();
  return { ...actual, publishSocialDraft: (...args: unknown[]) => publishSocialDraft(...args) };
});

vi.mock("@/lib/kernel/admin/social-env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/kernel/admin/social-env")>();
  return {
    ...actual,
    loadMergedSocialEnv: () => ({}),
    readSocialCredentials: () => ({
      linkedinAccessToken: "linkedin-token-value-123456",
      linkedinOrganizationId: "12345678",
      linkedinApiVersion: DEFAULT_LINKEDIN_API_VERSION,
      xApiKey: null,
      xApiSecret: null,
      xAccessToken: null,
      xAccessTokenSecret: null,
      metaAdsAccessToken: null,
      metaAppSecret: "meta-app-secret-value-123456",
      metaPageId: "123",
      metaPageAccessToken: "meta-page-token-value-1234",
      metaInstagramUserId: "17890000000000000",
    }),
  };
});

function metaDraft(platform: "FACEBOOK" | "INSTAGRAM"): SocialDraft {
  const draft = composeBrandPackage("AI_TEZGAH").find((item) => item.platform === platform);
  if (!draft) {
    throw new Error(platform);
  }
  return draft;
}

function queueRow(draft: SocialDraft, overrides: Record<string, unknown> = {}) {
  return {
    id: "row-meta-1",
    module: draft.module,
    platform: draft.platform,
    title: draft.title,
    body: draft.body,
    imageUrl: null,
    imagePrompt: draft.imagePrompt,
    targetUrl: draft.targetUrl,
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

function editOf(row: ReturnType<typeof queueRow>) {
  return {
    id: row.id as string,
    title: row.title as string,
    body: row.body as string,
    imageUrl: row.imageUrl as string | null,
    imagePrompt: row.imagePrompt as string,
    targetUrl: row.targetUrl as string,
  };
}

const PUBLISHED_OK = {
  ok: true,
  attempted: true,
  partial: false,
  rateLimited: false,
  retryAfterMs: null,
  reason: "",
  externalPostId: "123_1",
};

describe("Meta giden akış — paket → taslak → onay → yayın", () => {
  beforeEach(() => {
    for (const fn of [findUnique, updateMany, update, findFirst, generateSocialImage, publishSocialDraft]) {
      fn.mockReset();
    }
    updateMany.mockResolvedValue({ count: 1 });
    update.mockResolvedValue({});
    findFirst.mockResolvedValue(null);
  });

  it("Facebook taslağı yayın metni kapısından geçer ve link taşır", () => {
    const draft = metaDraft("FACEBOOK");
    expect(draft.targetUrl).toMatch(/^https:\/\/yetkin\.ai\//);
    // Facebook gövdesi hedef linki **içerir**: Graph `link` alanı ile aynı adres.
    expect(draft.body).toContain(draft.targetUrl);
    expect(publishTextIssue("FACEBOOK", draft.body)).toBeNull();
  });

  it("Instagram taslağı görsel açıklaması taşır (görselsiz yayın yazılmaz)", () => {
    const draft = metaDraft("INSTAGRAM");
    // Instagram görselsiz yayınlanmaz: paket mutlaka imagePrompt üretmeli.
    expect(draft.imagePrompt.trim().length).toBeGreaterThanOrEqual(8);
    expect(publishTextIssue("INSTAGRAM", draft.body)).toBeNull();
  });

  it("Facebook onaylı yayın: sağlık yeşil, PUBLISHED ve platform kimliği yazılır", async () => {
    const draft = metaDraft("FACEBOOK");
    const row = queueRow(draft);
    findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(queueRow(draft, { status: "PUBLISHING" }));
    publishSocialDraft.mockResolvedValueOnce({ ...PUBLISHED_OK, externalPostId: "123_77" });

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row), {
      actorUserId: "00000000-0000-4000-8000-000000000001",
    });

    expect(result.published).toBe(true);
    expect(result.status).toBe("PUBLISHED");
    expect(result.externalPostId).toBe("123_77");
    const patch = updateMany.mock.calls.at(-1)?.[0] as {
      where: { status: string };
      data: { status: string; publishedAt: Date };
    };
    expect(patch.data.status).toBe("PUBLISHED");
    expect(patch.data.publishedAt).toBeInstanceOf(Date);
  });

  it("Instagram onaylı yayın: görsel üretilir, kovaya yazılır ve o URL ile gidilir", async () => {
    const draft = metaDraft("INSTAGRAM");
    const row = queueRow(draft);
    findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(queueRow(draft, { status: "PUBLISHING" }));
    generateSocialImage.mockResolvedValueOnce({
      ok: true,
      imageUrl: "https://cdn.yetkin.ai/media/social/ig.png",
      objectKey: "media/social/ig.png",
      model: "gemini-image",
    });
    publishSocialDraft.mockResolvedValueOnce({ ...PUBLISHED_OK, externalPostId: "ig-42" });

    const switches = (
      await import("@/lib/kernel/admin/social-policy")
    ).resolveSocialSwitches({
      autopublishEnabled: true,
      metaEnabled: true,
      linkedinEnabled: true,
      xEnabled: true,
      geminiAutoReplyEnabled: true,
      autoReplyConfidenceFloor: 80,
      specialDaysEnabled: true,
    });
    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row), {
      actorUserId: "00000000-0000-4000-8000-000000000001",
      switches,
    });

    expect(generateSocialImage).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: draft.imagePrompt }),
    );
    expect(publishSocialDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        platform: "INSTAGRAM",
        imageUrl: "https://cdn.yetkin.ai/media/social/ig.png",
      }),
      expect.anything(),
    );
    expect(result.status).toBe("PUBLISHED");
  });

  it("Instagram görseli üretilemezse BLOCKED; sahte PUBLISHED yazılmaz", async () => {
    const draft = metaDraft("INSTAGRAM");
    const row = queueRow(draft);
    findUnique.mockResolvedValueOnce(row).mockResolvedValueOnce(
      queueRow(draft, { status: "PUBLISHING" }),
    );
    generateSocialImage.mockResolvedValueOnce({
      ok: false,
      attempted: false,
      reason: "Görsel kovası yapılandırılmamış.",
    });

    const switches = (
      await import("@/lib/kernel/admin/social-policy")
    ).resolveSocialSwitches({
      autopublishEnabled: true,
      metaEnabled: true,
      linkedinEnabled: true,
      xEnabled: true,
      geminiAutoReplyEnabled: true,
      autoReplyConfidenceFloor: 80,
      specialDaysEnabled: true,
    });
    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row), { switches });

    expect(result.published).toBe(false);
    expect(result.status).toBe("BLOCKED");
    expect(publishSocialDraft).not.toHaveBeenCalled();
  });

  it("Meta kanal şalteri kapalıyken ağa çıkmaz; deneme sayacı artmaz", async () => {
    const draft = metaDraft("FACEBOOK");
    const row = queueRow(draft);
    findUnique.mockResolvedValueOnce(row);
    const switches = (
      await import("@/lib/kernel/admin/social-policy")
    ).resolveSocialSwitches({
      autopublishEnabled: true,
      metaEnabled: false,
      linkedinEnabled: true,
      xEnabled: true,
      geminiAutoReplyEnabled: true,
      autoReplyConfidenceFloor: 80,
      specialDaysEnabled: true,
    });

    const { publishSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishSocialQueueItem(editOf(row), { switches });

    expect(result.published).toBe(false);
    expect(result.reason).toContain("şalterde kapalı");
    // Ağ çağrısı yok, claim yok, deneme sayacı artmadı.
    expect(publishSocialDraft).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lastError: expect.stringContaining("şalterde kapalı") }),
      }),
    );
  });

  it("zamanlanmış Meta satırı şalter kapalıyken turdan düşer (channel_disabled)", async () => {
    const draft = metaDraft("FACEBOOK");
    findUnique.mockResolvedValue(
      queueRow(draft, {
        autoApproved: true,
        scheduledAt: new Date(Date.now() - 60_000),
        status: "DRAFT",
      }),
    );
    const switches = (
      await import("@/lib/kernel/admin/social-policy")
    ).resolveSocialSwitches({
      autopublishEnabled: true,
      metaEnabled: false,
      linkedinEnabled: true,
      xEnabled: true,
      geminiAutoReplyEnabled: true,
      autoReplyConfidenceFloor: 80,
      specialDaysEnabled: true,
    });

    const { publishDueSocialQueueItem } = await import("@/lib/kernel/admin/social-write");
    const result = await publishDueSocialQueueItem("row-meta-1", { switches });

    expect(result.skipped).toBe("channel_disabled");
    expect(result.published).toBe(false);
    expect(publishSocialDraft).not.toHaveBeenCalled();
  });
});
