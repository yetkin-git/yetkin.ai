import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  composeBrandPackage,
  composeSpecialDayPackage,
  nextSocialAutopublishModule,
  SOCIAL_AUTOPUBLISH_MODULES,
  type SocialDraft,
  type SocialModule,
} from "@/lib/kernel/admin/social-desk";
import { resolveSocialSwitches, type SocialSettingsRow } from "@/lib/kernel/admin/social-policy";
import type { SocialSpecialDayOccurrence } from "@/lib/kernel/admin/social-special-days";

const findFirst = vi.fn();
const findUnique = vi.fn();
const findMany = vi.fn();
const count = vi.fn();
const create = vi.fn();
const update = vi.fn();
const updateMany = vi.fn();
const deleteMany = vi.fn();

const queueItem = {
  findFirst,
  findUnique,
  findMany,
  count,
  create,
  update,
  updateMany,
  deleteMany,
};
const tx = { socialPostQueueItem: queueItem };

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    socialPostQueueItem: queueItem,
    $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
  }),
  withPrismaTransientRetry: (work: () => Promise<unknown>) => work(),
}));

vi.mock("@/lib/kernel/admin/audit-log", () => ({
  SUPER_ADMIN_AUDIT_SEAL_MISSED: "Süper yönetici mührü yazılamadı.",
  writeSuperAdminAudit: vi.fn(async () => true),
}));

vi.mock("@/lib/kernel/admin/prisma-super-admin-audit", () => ({
  bindSuperAdminAuditWriter: vi.fn(() => ({})),
}));

vi.mock("@/lib/kernel/observability/log", () => ({ logEvent: vi.fn() }));

vi.mock("@/lib/kernel/admin/social-settings", () => ({
  readSocialSwitches: vi.fn(async () => {
    throw new Error("test: switches verilir");
  }),
  updateSocialSettings: vi.fn(),
  sealSocialReplyAudit: vi.fn(async () => undefined),
  SOCIAL_SETTINGS_ID: "social-engine",
  SOCIAL_SETTINGS_KEY: "SOCIAL_SETTINGS",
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
    metaPageId: null,
    metaPageAccessToken: null,
    metaInstagramUserId: null,
  }),
}));

const generateSocialPackage = vi.fn();
vi.mock("@/lib/kernel/admin/social-generate", () => ({
  generateSocialPackage: (...args: unknown[]) => generateSocialPackage(...args),
  generateSocialSpecialDayPackage: vi.fn(),
  generateSocialReply: vi.fn(),
}));

const ACTOR = "00000000-0000-4000-8000-0000000000aa";

function switchesOf(overrides: Partial<SocialSettingsRow> = {}) {
  return resolveSocialSwitches({
    autopublishEnabled: true,
    metaEnabled: true,
    linkedinEnabled: false,
    xEnabled: false,
    geminiAutoReplyEnabled: true,
    autoReplyConfidenceFloor: 80,
    specialDaysEnabled: true,
    ...overrides,
  } satisfies SocialSettingsRow);
}

/** Yalnız META açık: IG + FB yazılır; LinkedIn/X düşer. */
const META_ONLY = switchesOf();

function packOf(module: SocialModule) {
  return {
    drafts: composeBrandPackage(module),
    source: "template" as const,
    note: "test pack",
  };
}

function specialDay(): SocialSpecialDayOccurrence {
  return {
    id: "teachers-day",
    name: "Öğretmenler Günü",
    tone: "celebration",
    promptGuide: "saygılı",
    date: "2026-11-24",
    endDate: "2026-11-24",
    active: true,
  };
}

describe("Tam Otonom modül rotasyonu", () => {
  it("rotasyon tam 5 modüldür; Junior hiçbir koşulda girmez", () => {
    expect(SOCIAL_AUTOPUBLISH_MODULES).toHaveLength(5);
    expect([...SOCIAL_AUTOPUBLISH_MODULES].sort()).toEqual(
      ["AI_TEZGAH", "CAREER_COACH", "COMMERCE", "TUBITAK_1507", "WEB_TETKIK"].sort(),
    );
    expect(SOCIAL_AUTOPUBLISH_MODULES.join(",")).not.toMatch(/junior/iu);
    // Listenin dışından gelen her değer ilk modüle düşer — asla Junior üretmez.
    expect(nextSocialAutopublishModule("JUNIOR" as unknown as SocialModule)).toBe("COMMERCE");
    expect(nextSocialAutopublishModule(null)).toBe("COMMERCE");
  });

  it("sıradaki modül dairesel ilerler", () => {
    expect(nextSocialAutopublishModule("COMMERCE")).toBe("TUBITAK_1507");
    expect(nextSocialAutopublishModule("TUBITAK_1507")).toBe("AI_TEZGAH");
    expect(nextSocialAutopublishModule("AI_TEZGAH")).toBe("CAREER_COACH");
    expect(nextSocialAutopublishModule("CAREER_COACH")).toBe("WEB_TETKIK");
    expect(nextSocialAutopublishModule("WEB_TETKIK")).toBe("COMMERCE");
  });
});

describe("ensureAutonomousModuleDrafts", () => {
  beforeEach(() => {
    for (const fn of [
      findFirst,
      findUnique,
      findMany,
      count,
      create,
      update,
      updateMany,
      deleteMany,
      generateSocialPackage,
    ]) {
      fn.mockReset();
    }
    // Saatlik tavan boş; upsert'te mevcut satır yok; rotasyon imleci boş.
    // Aktif kuyruk sıfır (üretim freni açık); günlük üretim sayımı boş.
    count.mockResolvedValue(0);
    findFirst.mockResolvedValue(null);
    findMany.mockResolvedValue([]);
  });

  /** count ayrıştırması: PUBLISHED/PARTIAL sayımı saatlik tavan, gerisi aktif kuyruk. */
  function mockCounts(input: { active?: number; hourlyPublished?: number }) {
    count.mockImplementation((args: { where?: { status?: unknown } }) => {
      const status = args?.where?.status as { in?: string[] } | string | undefined;
      const inList = typeof status === "object" && status !== null ? status.in : undefined;
      if (Array.isArray(inList) && inList.includes("PUBLISHED")) {
        return Promise.resolve(input.hourlyPublished ?? 0);
      }
      return Promise.resolve(input.active ?? 0);
    });
  }

  it("şalter kapalıyken sıfır üretim: model çağrılmaz, satır yazılmaz", async () => {
    const { ensureAutonomousModuleDrafts } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    const result = await ensureAutonomousModuleDrafts({
      actorUserId: ACTOR,
      switches: switchesOf({ autopublishEnabled: false }),
    });
    expect(result.status).toBe("skipped");
    expect(result.reason).toBe("engine_disabled");
    expect(generateSocialPackage).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("açık şalter + boş imleç: ilk modül üretilir; META satırları insan onayı için DRAFT doğar", async () => {
    const { ensureAutonomousModuleDrafts } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    generateSocialPackage.mockResolvedValue(packOf("COMMERCE"));
    // generateSocialPackage'a giden modül rotasyonun ilki olmalı.
    const result = await ensureAutonomousModuleDrafts({
      actorUserId: ACTOR,
      switches: META_ONLY,
    });
    expect(result.status).toBe("created");
    expect(result.module).toBe("COMMERCE");
    expect(generateSocialPackage).toHaveBeenCalledWith(
      expect.objectContaining({ module: "COMMERCE", geminiEnabled: true }),
    );
    // Yalnız açık platformlar istenir: META açıkken IG + FB; LinkedIn/X istenmez (SM-10).
    expect(generateSocialPackage).toHaveBeenCalledWith(
      expect.objectContaining({
        platforms: expect.arrayContaining(["INSTAGRAM", "FACEBOOK"]),
      }),
    );
    const packCall = generateSocialPackage.mock.calls[0]?.[0] as { platforms?: string[] };
    expect(packCall.platforms).not.toContain("X");
    expect(packCall.platforms).not.toContain("LINKEDIN");
    // İnsan onayı şart (SM-22): otonom üretim hiçbir satırı onaylı yazmaz.
    expect(result.created).toBe(2);
    expect(result.autoApproved).toBe(0);
    expect(result.disabled.sort()).toEqual(["LINKEDIN", "X"]);
    const written = create.mock.calls.map((call) => call[0].data);
    expect(written).toHaveLength(2);
    for (const data of written) {
      expect(data.status).toBe("DRAFT");
      expect(data.autoApproved).toBe(false);
      expect(data.scheduledAt).toBeNull();
      expect(data.lastError).toBe("");
    }
    expect(written.map((d) => d.platform).sort()).toEqual(["FACEBOOK", "INSTAGRAM"]);
  });

  it("rotasyon imleci son modülden devam eder (Junior atlanmaz, sıradaki gelir)", async () => {
    // İlk findFirst = rotasyon imleci (select.module); upsert lookup'ları null.
    findFirst.mockImplementation((args: { select?: { module?: boolean } }) =>
      Promise.resolve(args?.select?.module ? { module: "CAREER_COACH" } : null),
    );
    const { ensureAutonomousModuleDrafts } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    generateSocialPackage.mockResolvedValue(packOf("WEB_TETKIK"));
    const result = await ensureAutonomousModuleDrafts({
      actorUserId: ACTOR,
      switches: META_ONLY,
    });
    expect(result.module).toBe("WEB_TETKIK");
    expect(generateSocialPackage).toHaveBeenCalledWith(
      expect.objectContaining({ module: "WEB_TETKIK" }),
    );
  });

  it("Gemini şalteri kapalıyken üretim yapılmaz: model çağrılmaz, şablonla otomatik üretim yok", async () => {
    const { ensureAutonomousModuleDrafts } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    generateSocialPackage.mockResolvedValue(packOf("COMMERCE"));
    const result = await ensureAutonomousModuleDrafts({
      actorUserId: ACTOR,
      switches: switchesOf({ geminiAutoReplyEnabled: false }),
    });
    // Üretim freni 2 (SM-03): Gemini kapalıyken şablonla otomatik üretim yapılmaz.
    expect(result.status).toBe("skipped");
    expect(result.reason).toBe("gemini_disabled");
    expect(generateSocialPackage).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("bekleyen/aktif kuyruk satırı varken yeni üretim yığılmaz (fren 3)", async () => {
    mockCounts({ active: 1, hourlyPublished: 0 });
    const { ensureAutonomousModuleDrafts } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    const result = await ensureAutonomousModuleDrafts({
      actorUserId: ACTOR,
      switches: META_ONLY,
    });
    expect(result.status).toBe("skipped");
    expect(result.reason).toBe("pending_queue");
    expect(generateSocialPackage).not.toHaveBeenCalled();
  });

  it("günlük üretim tavanı dolunca üretim durur (fren 4, yayın sayısından bağımsız)", async () => {
    mockCounts({ active: 0, hourlyPublished: 0 });
    // Bugün iki ayrı modül paketi üretilmiş: tavan 2 dolu.
    findMany.mockImplementation((args: { select?: { module?: boolean } }) =>
      Promise.resolve(
        args?.select?.module ? [{ module: "COMMERCE" }, { module: "WEB_TETKIK" }] : [],
      ),
    );
    const { ensureAutonomousModuleDrafts } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    const result = await ensureAutonomousModuleDrafts({
      actorUserId: ACTOR,
      switches: META_ONLY,
    });
    expect(result.status).toBe("skipped");
    expect(result.reason).toBe("daily_production_limit_reached");
    expect(generateSocialPackage).not.toHaveBeenCalled();
  });

  it("OVERCLAIM takılan satır notu lastError ile taşınır; tüm satırlar insan onayı için DRAFT", async () => {
    const { ensureAutonomousModuleDrafts } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    const drafts = composeBrandPackage("COMMERCE").map((draft) =>
      draft.platform === "INSTAGRAM"
        ? { ...draft, body: `${draft.body}\nBu hibe kesin onaylandı.` }
        : draft,
    );
    generateSocialPackage.mockResolvedValue({ drafts, source: "template", note: "test" });
    const result = await ensureAutonomousModuleDrafts({
      actorUserId: ACTOR,
      switches: META_ONLY,
    });
    expect(result.status).toBe("created");
    // Hiçbir satır otonom onay almaz (SM-22); doğrulama notu lastError ile kalır.
    expect(result.autoApproved).toBe(0);
    const written = create.mock.calls.map((call) => call[0].data);
    const instagram = written.find((d) => d.platform === "INSTAGRAM");
    const facebook = written.find((d) => d.platform === "FACEBOOK");
    expect(instagram?.autoApproved).toBe(false);
    expect(instagram?.scheduledAt).toBeNull();
    expect(instagram?.lastError.length).toBeGreaterThan(0);
    expect(facebook?.autoApproved).toBe(false);
    expect(facebook?.scheduledAt).toBeNull();
    expect(facebook?.lastError).toBe("");
  });

  it("saatlik tavan tüm açık platformlarda doluysa üretim yapılmaz", async () => {
    mockCounts({ active: 0, hourlyPublished: 99 });
    const { ensureAutonomousModuleDrafts } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    const result = await ensureAutonomousModuleDrafts({
      actorUserId: ACTOR,
      switches: META_ONLY,
    });
    expect(result.status).toBe("skipped");
    expect(result.reason).toBe("hourly_limit_reached");
    expect(generateSocialPackage).not.toHaveBeenCalled();
  });
});

describe("özel gün autopilot yazımı", () => {
  beforeEach(() => {
    for (const fn of [findFirst, findUnique, findMany, count, create, update, updateMany, deleteMany]) {
      fn.mockReset();
    }
    findFirst.mockResolvedValue(null);
    create.mockResolvedValue({});
  });

  it("autopilot olsa bile özel gün satırları insan onayı için DRAFT doğar (SM-22)", async () => {
    const { createSpecialDayDrafts } = await import("@/lib/kernel/admin/social-write");
    const day = specialDay();
    const result = await createSpecialDayDrafts(ACTOR, day, composeSpecialDayPackage(day), {
      switches: switchesOf(),
      autopilot: true,
    });
    expect(result.status).toBe("created");
    const written = create.mock.calls.map((call) => call[0].data);
    expect(written.length).toBeGreaterThan(0);
    for (const data of written) {
      // Otonom üretim hiçbir koşulda kendiliğinden yayına çıkmaz.
      expect(data.autoApproved).toBe(false);
      expect(data.scheduledAt).toBeNull();
      expect(data.imagePrompt).toContain("özel-gün:teachers-day");
    }
  });

  it("autopilot yoksa (panel tek tık) taslak insan onayında kalır", async () => {
    const { createSpecialDayDrafts } = await import("@/lib/kernel/admin/social-write");
    const result = await createSpecialDayDrafts(ACTOR, specialDay(), composeBrandPackage("AI_TEZGAH"), {
      switches: switchesOf(),
    });
    expect(result.status).toBe("created");
    const written = create.mock.calls.map((call) => call[0].data);
    for (const data of written) {
      expect(data.autoApproved).toBe(false);
      expect(data.scheduledAt).toBeNull();
    }
  });
});

describe("cron ve kapı mühürleri", () => {
  it("socialPublishDue üretim adımını ve ikinci liste adımını içerir", () => {
    const inngest = readFileSync(join(process.cwd(), "lib/kernel/jobs/inngest.ts"), "utf8");
    expect(inngest).toContain("ensure-autonomous-module");
    expect(inngest).toContain("list-due-social-after-produce");
    const hook = readFileSync(
      join(process.cwd(), "lib/kernel/jobs/social-publish-hook.ts"),
      "utf8",
    );
    expect(hook).toContain("ensureAutonomousModuleDraftsForAutopublish");
    expect(hook).toContain("autopilot: true");
    // actor_user_id CHECK'i UUID ister; cron SOCIAL_SETTINGS_ID yazamaz (P2039).
    expect(hook).toContain("SUPER_ADMIN_USER_ID");
    expect(hook).toContain("isSupabaseUserId");
    expect(hook).not.toContain("actorUserId: SOCIAL_SETTINGS_ID");
  });

  it("üretilen taslak tipi doğrulamayı taşır (OVERCLAIM + publishTextIssue)", async () => {
    const { autonomousDraftIssue } = await import(
      "@/lib/kernel/admin/social-autopublish-produce"
    );
    const clean = composeBrandPackage("COMMERCE")[0] as SocialDraft;
    expect(autonomousDraftIssue(clean)).toBeNull();
    const overclaim: SocialDraft = {
      ...clean,
      body: `${clean.body}\nBu hibe kesin onaylandı.`,
    };
    expect(autonomousDraftIssue(overclaim)).toBeTruthy();
    const noLink: SocialDraft = { ...clean, body: "link yok" };
    expect(autonomousDraftIssue(noLink)).toBeTruthy();
  });
});
