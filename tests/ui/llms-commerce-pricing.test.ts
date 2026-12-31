import { describe, expect, it, vi } from "vitest";
import { COMMERCE_PLANS } from "@/lib/commerce/plan-gates";
import { commerceIntroAmountMinor, commerceIntroDiscountPercent } from "@/lib/commerce/intro-pricing";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { formatMinorCompact } from "@/lib/kernel/money/format";
import type { PublicPricingVitrine, PublicVitrineItem } from "@/lib/pricing/public-vitrine";

const loadVitrine = vi.hoisted(() => vi.fn());

vi.mock("@/lib/pricing/public-vitrine", () => ({
  loadPublicPricingVitrine: loadVitrine,
}));

function item(input: Partial<PublicVitrineItem> & Pick<PublicVitrineItem, "id" | "title">): PublicVitrineItem {
  return {
    code: input.id.toUpperCase(),
    summary: `${input.title} özeti`,
    href: "/fiyatlandirma",
    honesty: "live",
    amountMinor: 100 as PublicVitrineItem["amountMinor"],
    priceLabel: "₺1",
    statusLabel: "Liste",
    ...input,
  };
}

function vitrineFixture(): PublicPricingVitrine {
  const commercePlans = COMMERCE_PLANS.map((plan) => {
    const introAmount = commerceIntroAmountMinor(plan.unit, plan.listPriceMinor);
    const listLabel = formatMinorCompact(plan.listPriceMinor, SETTLEMENT_CURRENCY);
    return item({
      id: `commerce:${plan.unit}`,
      title: plan.title,
      amountMinor: plan.listPriceMinor as PublicVitrineItem["amountMinor"],
      priceLabel: `${listLabel} / Ay`,
      introAmountMinor: introAmount as PublicVitrineItem["introAmountMinor"],
      introDiscountPercent: commerceIntroDiscountPercent(plan.unit),
      renewalAmountMinor: plan.listPriceMinor as PublicVitrineItem["renewalAmountMinor"],
      introPriceLabel: formatMinorCompact(introAmount, SETTLEMENT_CURRENCY),
      renewalLabel: `Sonraki aylar ${listLabel} / ay`,
    });
  });
  return {
    freeStart: item({ id: "free-start", title: "Ücretsiz başlangıç" }),
    tezgahPro: item({ id: "tezgah:pro", title: "Tezgâh Pro" }),
    tezgahCreditPack: item({ id: "tezgah:credit-pack", title: "10 üretim kredisi" }),
    commerce: item({
      id: "commerce:monthly",
      title: "E-Ticaret İşletme Lisansı",
      amountMinor: 149_000 as PublicVitrineItem["amountMinor"],
      priceLabel: "₺1.490 / Ay",
    }),
    commercePlans,
    grantDossier: item({
      id: "tezgah:grant-dossier",
      title: "YetkinHibe Tam Proje Dosyası",
      amountMinor: 149_000 as PublicVitrineItem["amountMinor"],
      priceLabel: "₺1.490",
    }),
    grantAgency: item({ id: "hibe:agency", title: "YetkinHibe Ajans" }),
    yetkinCv: item({ id: "career:yetkincv-exam", title: "YetkinCV" }),
    kurumsal: item({ id: "kurumsal", title: "Kurumsal" }),
    hostedPlans: [],
  } as unknown as PublicPricingVitrine;
}

describe("llms.txt E-Ticaret fiyat yüzeyi", () => {
  it("commerce plan fiyatlarını basar; Başlangıç aylık ₺1.490 ile hibe tek seferlik ₺1.490 karışmaz", async () => {
    loadVitrine.mockResolvedValue(vitrineFixture());
    const { GET } = await import("@/app/llms.txt/route");
    const response = await GET();
    const text = await response.text();

    for (const plan of COMMERCE_PLANS) {
      const listLabel = formatMinorCompact(plan.listPriceMinor, SETTLEMENT_CURRENCY);
      const introLabel = formatMinorCompact(commerceIntroAmountMinor(plan.unit, plan.listPriceMinor), SETTLEMENT_CURRENCY);
      const discount = commerceIntroDiscountPercent(plan.unit);
      expect(text).toContain(`### ${plan.title}`);
      expect(text).toContain(`- Fiyat: İlk ay ${introLabel} (%${discount} indirim) · Sonraki aylar ${listLabel} / ay`);
      const headingLines = text.split(String.fromCharCode(10)).filter((line) => line === `### ${plan.title}`);
      expect(headingLines).toHaveLength(1);
    }
    expect(text).not.toContain("### E-Ticaret İşletme Lisansı");
    expect(text).toContain("- Fiyat: İlk ay ₺149 (%90 indirim) · Sonraki aylar ₺1.490 / ay");
    expect(text).toContain("### YetkinHibe Tam Proje Dosyası");
    const hibePriceLines = text.split(String.fromCharCode(10)).filter((line) => line === "- Fiyat: ₺1.490 (tek seferlik)");
    expect(hibePriceLines).toHaveLength(1);
    expect(text.split(String.fromCharCode(10))).not.toContain("- Fiyat: ₺1.490");
  });
});
