import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  commerceIntroAmountMinor,
  commerceIntroDiscountPercent,
} from "@/lib/commerce/intro-pricing";
import { commerceTrialPlanEligible } from "@/lib/commerce/trial-reservation";
import { TRIAL_INTRO_NOTE, commercePlanCheckoutCta } from "@/lib/pricing/trial-copy";

function readSrc(relative: string): string {
  return readFileSync(join(process.cwd(), relative), "utf8");
}

describe("Faz 2B-2.1 — üç planda ilk ay tanışma fiyatı", () => {
  it("plan kararı sunucuda üç plan için açıktır", () => {
    expect(commerceTrialPlanEligible("starter")).toBe(true);
    expect(commerceTrialPlanEligible("growth")).toBe(true);
    expect(commerceTrialPlanEligible("scale")).toBe(true);
  });

  it("indirim ve ilk ay tutarı liste fiyatından dinamik hesaplanır", () => {
    expect(commerceIntroDiscountPercent("starter")).toBe(90);
    expect(commerceIntroDiscountPercent("growth")).toBe(90);
    expect(commerceIntroDiscountPercent("scale")).toBe(50);
    expect(commerceIntroAmountMinor("starter", 149_000)).toBe(14_900);
    expect(commerceIntroAmountMinor("growth", 349_000)).toBe(34_900);
    expect(commerceIntroAmountMinor("scale", 749_000)).toBe(374_500);
    expect(commerceIntroAmountMinor("growth", 350_001)).toBe(35_000);
  });

  it("CTA tek kaynaktan plan bazlı dinamik ilk ay tutarıdır", () => {
    expect(commercePlanCheckoutCta("starter")).toBe("Başlangıç Planını Başlat");
    expect(commercePlanCheckoutCta("growth")).toBe("Büyüme Planını Başlat");
    expect(commercePlanCheckoutCta("scale")).toBe("Kurumsal Planı Başlat");
    expect(TRIAL_INTRO_NOTE).toBe(
      "İşletme başına tek seferlik ilk ay tanışma fiyatı: Başlangıç ve Büyüme'de %90, Kurumsal'da %50 indirim; sonraki aylar liste fiyatından yenilenir.",
    );
  });

  it("vitrin ve fiyat sayfası ilk ay / sonraki ay ayrımını basar", () => {
    const vitrine = readSrc("app/(public)/e-ticaret/page.tsx");
    const pricing = readSrc("app/(public)/fiyatlandirma/page.tsx");
    const catalog = readSrc("lib/pricing/public-vitrine.ts");
    expect(vitrine).toContain("commercePlanCheckoutCta(unit)");
    expect(vitrine).toContain("plan.introPriceLabel ?? plan.priceLabel");
    expect(vitrine).toContain("plan.renewalLabel");
    expect(vitrine).toContain("buildCitizenLoginHref(planPath)");
    expect(vitrine.match(/\{COPY\.loginCta\}/g)).toHaveLength(1);
    expect(pricing).toContain("commercePlanCheckoutCta(unit)");
    expect(pricing).toContain("data-commerce-trial-intro");
    expect(pricing).toContain("item.introPriceLabel");
    expect(catalog).toContain("commerceIntroAmountMinor");
    expect(catalog).toContain("commerceIntroDiscountPercent");
    expect(catalog).not.toContain('const trialPlan = plan.unit === "starter"');
  });

  it("lisans kokpiti üç planda bugün çekilecek tutar ve yenileme tutarını ayırır", () => {
    const checkout = readSrc("components/commerce/license-checkout.tsx");
    expect(checkout).toContain("commerceIntroAmountMinor");
    expect(checkout).toContain("Bugün çekilecek tutar");
    expect(checkout).toContain("Bu işletme daha önce ilk ay tanışma fiyatını kullandı");
    expect(checkout).toContain("commercePlanCheckoutCta");
    expect(checkout).toContain("formHasIdentityKey");
    expect(checkout).toContain("data-license-billing-refresh");
    expect(checkout).not.toContain("plan_not_trial");
  });

  it("eski ₺1 / starter-only kamu kalıntıları temizdir", () => {
    const forbidden = [
      "30 Gün Ücretsiz Başlat",
      "30 gün ücretsiz",
      "₺1 Doğrulama",
      "1,00 TL sembolik kart doğrulama bedeli",
      "yalnızca Başlangıç planındadır",
      "plan_not_trial",
    ];
    for (const file of [
      "app/(public)/e-ticaret/page.tsx",
      "app/(public)/fiyatlandirma/page.tsx",
      "app/llms.txt/route.ts",
      "components/commerce/license-checkout.tsx",
      "lib/copy/legal-launch.ts",
      "lib/pricing/pricing-faq.ts",
      "lib/pricing/trial-copy.ts",
      "lib/pricing/public-vitrine.ts",
      "lib/copy/sen-voice/magazam.ts",
      "lib/copy/sen-voice/public.ts",
      "lib/rehber/workflows.ts",
    ]) {
      const source = readSrc(file);
      for (const text of forbidden) {
        expect(source, `${file}: ${text}`).not.toContain(text);
      }
    }
  });

  it("satıcı kilidi ve lisans kapısı kullanıcıya ücretsiz deneme gibi konuşmaz", () => {
    const sellerBinding = readSrc("lib/commerce/seller-binding.ts");
    const planGuard = readSrc("lib/commerce/plan-guard.ts");
    expect(sellerBinding).toContain("ilk ay tanışma mağazasına bağlı");
    expect(sellerBinding).not.toContain("başka bir deneme mağazasında");
    expect(planGuard).toContain("açık e-ticaret lisansı gerekir");
    expect(planGuard).not.toContain("açık lisans veya deneme gerekir");
  });
});
