import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  storeFindFirst: vi.fn(),
  subscriptionFindUnique: vi.fn(),
  variantFindFirst: vi.fn(),
  unitFindUnique: vi.fn(),
  channelFindUnique: vi.fn(),
  campaignCreate: vi.fn(),
  invokeLlm: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  markPrismaBoundStore: <T extends object>(store: T) => store,
  getPrisma: () => ({
    commerceStore: { findFirst: mocks.storeFindFirst },
    // B1: kampanya simülatörü ücretli özelliktir; plan kapısı aktif lisans ister.
    commerceSubscription: { findUnique: mocks.subscriptionFindUnique },
    commerceVariant: { findFirst: mocks.variantFindFirst },
    commerceUnitEconomics: { findUnique: mocks.unitFindUnique },
    commerceChannelEconomics: { findUnique: mocks.channelFindUnique },
    commerceCampaignSimulation: { create: mocks.campaignCreate },
  }),
}));

vi.mock("@/lib/kernel/ai/llm-gateway", () => ({
  invokeLlm: mocks.invokeLlm,
}));

const OWNER = "11111111-1111-4111-8111-111111111111";
const STORE = "store-loss";

describe("N6 — zarar yazan kampanya kaydı", () => {
  beforeEach(() => {
    mocks.storeFindFirst.mockReset().mockResolvedValue({ id: STORE, planCode: "GROWTH" });
    // B1: lisans açık. Testin konusu kâr motoru, ödeme kapısı değil.
    mocks.subscriptionFindUnique.mockReset().mockResolvedValue({
      id: "sub-campaign",
      storeId: STORE,
      ownerUserId: OWNER,
      status: "ACTIVE",
      listPriceMinor: 349_000,
      appliedMerchantOids: [],
      expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      trialEndsAt: null,
      currentPeriodEnd: new Date("2099-01-01T00:00:00.000Z"),
      cancelAtPeriodEnd: false,
      paytrUtoken: "",
      paytrCtoken: "",
      dunningAttempts: 0,
      lastDunningAt: null,
      trialPending: false,
      trialQuestionsUsed: 0,
      trialOptimizationsUsed: 0,
      createdAt: new Date("2026-11-01T00:00:00.000Z"),
      updatedAt: new Date("2026-11-01T00:00:00.000Z"),
    });
    mocks.variantFindFirst.mockReset().mockResolvedValue({ id: "v-1", amountMinor: 10_000 });
    mocks.unitFindUnique.mockReset().mockResolvedValue({
      costMinor: 9_000,
      desiGrams: 1_000,
      vatBps: 2_000,
    });
    mocks.channelFindUnique.mockReset().mockResolvedValue(null);
    mocks.campaignCreate.mockReset();
    mocks.invokeLlm.mockReset();
  });

  it("LOSS simülasyonu 422 döner; metin üretilmez ve satır yazılmaz", async () => {
    const { saveStoreCampaign } = await import("@/lib/commerce/campaign-engine");
    const result = await saveStoreCampaign(OWNER, STORE, {
      variantId: "v-1",
      channel: "TRENDYOL",
      discountBps: 5_000,
    });
    expect(result).toEqual({
      ok: false,
      status: 422,
      error: "Bu indirim zarar yazıyor. Kampanya kaydedilmedi.",
    });
    expect(mocks.campaignCreate).not.toHaveBeenCalled();
    expect(mocks.invokeLlm).not.toHaveBeenCalled();
  });
});
