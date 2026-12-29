import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commerceDailyBrief, commerceSubscriptionRenewal } from "@/lib/kernel/jobs/inngest";

const mocks = vi.hoisted(() => ({
  renewalScan: vi.fn(),
  dailyBriefScan: vi.fn(),
  getPrisma: vi.fn(),
}));

vi.mock("@/lib/commerce/subscription-renewal", () => ({
  runCommerceSubscriptionRenewalScan: mocks.renewalScan,
}));

vi.mock("@/lib/commerce/daily-brief", () => ({
  runCommerceDailyBriefScan: mocks.dailyBriefScan,
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: mocks.getPrisma,
}));

function fakeStep() {
  return {
    run: async (_name: string, work: () => Promise<unknown>) => work(),
  };
}

function invocable(fn: unknown): { fn: (input: { step: unknown }) => Promise<unknown> } {
  return fn as { fn: (input: { step: unknown }) => Promise<unknown> };
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  mocks.renewalScan.mockReset();
  mocks.dailyBriefScan.mockReset();
  mocks.getPrisma.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Faz 2B-1 Inngest DATABASE_URL guard'ları", () => {
  it("commerce-subscription-renewal DB yoksa dikey modülü yüklemeden sıfır sonuç döner", async () => {
    const result = await invocable(commerceSubscriptionRenewal).fn({ step: fakeStep() });
    expect(result).toEqual({ scanned: 0, charged: 0, pastDue: 0, canceled: 0, blockedConfig: 0 });
    expect(mocks.renewalScan).not.toHaveBeenCalled();
    expect(mocks.getPrisma).not.toHaveBeenCalled();
  });

  it("commerce-daily-brief DB yoksa dikey modülü yüklemeden sıfır sonuç döner", async () => {
    const result = await invocable(commerceDailyBrief).fn({ step: fakeStep() });
    expect(result).toEqual({ stores: 0, created: 0, mailed: 0, skipped: 0 });
    expect(mocks.dailyBriefScan).not.toHaveBeenCalled();
    expect(mocks.getPrisma).not.toHaveBeenCalled();
  });
});
