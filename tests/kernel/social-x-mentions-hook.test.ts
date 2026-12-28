import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOCIAL_ENV_KEYS, type SocialEnvKey } from "@/lib/kernel/admin/social-env";

const mocks = vi.hoisted(() => ({
  loadMergedSocialEnv: vi.fn(),
  pollXMentions: vi.fn(),
}));

vi.mock("@/lib/kernel/admin/social-env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/kernel/admin/social-env")>();
  return {
    ...actual,
    loadMergedSocialEnv: mocks.loadMergedSocialEnv,
  };
});

vi.mock("@/lib/kernel/admin/social-x-mentions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/kernel/admin/social-x-mentions")>();
  return {
    ...actual,
    pollXMentions: mocks.pollXMentions,
  };
});

function socialEnv(xBearerToken?: string): Record<SocialEnvKey, string | undefined> {
  return Object.fromEntries(
    SOCIAL_ENV_KEYS.map((key) => [key, key === "X_BEARER_TOKEN" ? xBearerToken : undefined]),
  ) as Record<SocialEnvKey, string | undefined>;
}

describe("social-x-mentions hook ön uçu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadMergedSocialEnv.mockReturnValue(socialEnv());
    mocks.pollXMentions.mockResolvedValue({ ok: true, created: 1, replayed: 0, fetched: 1 });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("X bearer yoksa DATABASE_URL olmasa bile poll çağrılmadan çıkar", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const { runSocialXMentionsPoll, socialXMentionsPreflight } = await import(
      "@/lib/kernel/jobs/social-inbound-hook"
    );

    expect(socialXMentionsPreflight()).toBe("x_bearer_missing");
    await expect(runSocialXMentionsPoll()).resolves.toEqual({
      ok: true,
      skipped: "x_bearer_missing",
      created: 0,
      replayed: 0,
      fetched: 0,
    });
    expect(mocks.pollXMentions).not.toHaveBeenCalled();
  });

  it("Inngest handler bearer yokken step.run bile açmaz", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://example.invalid/db");
    mocks.loadMergedSocialEnv.mockReturnValue(socialEnv());
    const { socialXMentionsPoll } = await import("@/lib/kernel/jobs/inngest");
    type Handler = (ctx: { step: { run: ReturnType<typeof vi.fn> } }) => Promise<unknown>;
    const handler = (socialXMentionsPoll as unknown as { fn: Handler }).fn;
    const run = vi.fn();

    await expect(handler({ step: { run } })).resolves.toEqual({
      ok: true,
      skipped: "x_bearer_missing",
      created: 0,
      replayed: 0,
      fetched: 0,
    });
    expect(run).not.toHaveBeenCalled();
    expect(mocks.pollXMentions).not.toHaveBeenCalled();
  });

  it("bearer varken DATABASE_URL yoksa DB poll adımına girmez", async () => {
    vi.stubEnv("DATABASE_URL", "");
    mocks.loadMergedSocialEnv.mockReturnValue(socialEnv("1234567890abcdef"));
    const { runSocialXMentionsPoll, socialXMentionsPreflight } = await import(
      "@/lib/kernel/jobs/social-inbound-hook"
    );

    expect(socialXMentionsPreflight()).toBe("database_unconfigured");
    await expect(runSocialXMentionsPoll()).resolves.toEqual({
      ok: true,
      skipped: "database_unconfigured",
      created: 0,
      replayed: 0,
      fetched: 0,
    });
    expect(mocks.pollXMentions).not.toHaveBeenCalled();
  });

  it("bearer ve DATABASE_URL varken normal poll yolunu korur", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://example.invalid/db");
    mocks.loadMergedSocialEnv.mockReturnValue(socialEnv("1234567890abcdef"));
    const { runSocialXMentionsPoll, socialXMentionsPreflight } = await import(
      "@/lib/kernel/jobs/social-inbound-hook"
    );

    expect(socialXMentionsPreflight()).toBeNull();
    await expect(runSocialXMentionsPoll()).resolves.toEqual({
      ok: true,
      created: 1,
      replayed: 0,
      fetched: 1,
    });
    expect(mocks.pollXMentions).toHaveBeenCalledTimes(1);
  });
});
