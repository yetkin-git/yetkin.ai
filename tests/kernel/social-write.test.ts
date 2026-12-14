import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError, NotFoundError } from "@/lib/kernel/http/errors";
import {
  archiveSocialQueueItem,
  deleteSocialQueueItem,
  listSocialQueuePage,
  normalizeSocialQueueQuery,
  toSocialQueueItemView,
} from "@/lib/kernel/admin/social-write";

const findUnique = vi.fn();
const updateMany = vi.fn();
const deleteMany = vi.fn();
const count = vi.fn();
const findMany = vi.fn();

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    socialPostQueueItem: {
      findUnique,
      updateMany,
      deleteMany,
      count,
      findMany,
    },
  }),
}));

vi.mock("@/lib/kernel/admin/audit-log", () => ({
  SUPER_ADMIN_AUDIT_SEAL_MISSED: "Süper yönetici mührü yazılamadı.",
  writeSuperAdminAudit: vi.fn(async () => true),
}));

vi.mock("@/lib/kernel/admin/prisma-super-admin-audit", () => ({
  bindSuperAdminAuditWriter: vi.fn(() => ({})),
}));

vi.mock("@/lib/kernel/observability/log", () => ({
  logEvent: vi.fn(),
}));

describe("social-write kuyruk yönetimi", () => {
  beforeEach(() => {
    findUnique.mockReset();
    updateMany.mockReset();
    deleteMany.mockReset();
    count.mockReset();
    findMany.mockReset();
  });

  it("normalizeSocialQueueQuery sayfa tavanını keser", () => {
    expect(normalizeSocialQueueQuery({ page: 0, pageSize: 999 })).toMatchObject({
      page: 1,
      pageSize: 50,
      status: "ALL",
      platform: "ALL",
    });
  });

  it("listSocialQueuePage ARCHIVED'i varsayılan dışlar ve sayfalar", async () => {
    count.mockResolvedValue(45);
    findMany.mockResolvedValue([
      {
        id: "row-41",
        module: "AI_TEZGAH",
        platform: "LINKEDIN",
        title: "t",
        body: "b",
        imageUrl: null,
        imagePrompt: "",
        targetUrl: "https://yetkin.ai/tezgah",
        status: "DRAFT",
        externalPostId: null,
        lastError: "",
        scheduledAt: null,
        autoApproved: false,
        attempts: 0,
        nextRetryAt: null,
        createdAt: new Date("2026-11-29T00:00:00.000Z"),
      },
    ]);
    const page = await listSocialQueuePage({ page: 3, pageSize: 20 });
    expect(count).toHaveBeenCalledWith({ where: { status: { not: "ARCHIVED" } } });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 40,
        take: 20,
        where: { status: { not: "ARCHIVED" } },
      }),
    );
    expect(page.total).toBe(45);
    expect(page.page).toBe(3);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.id).toBe("row-41");
  });

  it("archiveSocialQueueItem PUBLISHING satırını reddeder", async () => {
    findUnique.mockResolvedValue({
      id: "row-1",
      status: "PUBLISHING",
      platform: "X",
    });
    await expect(archiveSocialQueueItem("row-1")).rejects.toBeInstanceOf(ConflictError);
  });

  it("archiveSocialQueueItem DRAFT → ARCHIVED", async () => {
    findUnique.mockResolvedValue({
      id: "row-2",
      status: "DRAFT",
      platform: "LINKEDIN",
    });
    updateMany.mockResolvedValue({ count: 1 });
    const result = await archiveSocialQueueItem("row-2", "00000000-0000-4000-8000-000000000001");
    expect(result).toEqual({ id: "row-2", status: "ARCHIVED" });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "ARCHIVED" }),
      }),
    );
  });

  it("deleteSocialQueueItem yayındaki satırı silmez", async () => {
    findUnique.mockResolvedValue({ id: "row-3", status: "PUBLISHED" });
    await expect(deleteSocialQueueItem("row-3")).rejects.toBeInstanceOf(ConflictError);
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("deleteSocialQueueItem ARCHIVED satırı siler", async () => {
    findUnique.mockResolvedValue({ id: "row-4", status: "ARCHIVED" });
    deleteMany.mockResolvedValue({ count: 1 });
    await expect(deleteSocialQueueItem("row-4")).resolves.toEqual({ id: "row-4", deleted: true });
  });

  it("deleteSocialQueueItem yoksa NotFoundError", async () => {
    findUnique.mockResolvedValue(null);
    await expect(deleteSocialQueueItem("missing-id")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("toSocialQueueItemView ISO tarihleri üretir", () => {
    const view = toSocialQueueItemView({
      id: "row-5",
      module: "COMMERCE",
      platform: "X",
      title: "t",
      body: "b",
      imageUrl: null,
      imagePrompt: "",
      targetUrl: "https://yetkin.ai/e-ticaret",
      status: "FAILED",
      externalPostId: null,
      lastError: "x",
      scheduledAt: new Date("2026-11-29T12:00:00.000Z"),
      autoApproved: true,
      attempts: 2,
      nextRetryAt: null,
      createdAt: new Date("2026-11-28T12:00:00.000Z"),
    });
    expect(view.scheduledAt).toBe("2026-11-29T12:00:00.000Z");
    expect(view.status).toBe("FAILED");
  });
});
