import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { profitCalculatorHref } from "@/components/commerce/calculator-cross-links";
import { auditMarketplaceProfit } from "@/lib/commerce/marketplace-profit-audit";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { HOME_PROOF_FALLBACK_LINES, HOME_TRUST_BADGES } from "@/lib/pricing/home-trust-badges";
import { readTezgahPrefill } from "@/lib/tezgah/catalog";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("Faz 2 ticari tedavi mühürleri", () => {
  it("ana sayfa hero koşulu plan fiyatı serisi yerine net ilk ay ve yenileme cümlesi taşır", () => {
    expect(PUBLIC_SEN.home.primaryTrialSteps).toEqual([
      "Başlangıç ve Büyüme'de ilk ay %90 indirim",
      "Kurumsal'da ilk ay %50 indirim",
      "TCKN veya VKN ile bireysel ya da kurumsal başvuru",
      "Sonraki aylar liste fiyatından yenilenir",
    ]);
    expect(PUBLIC_SEN.home.primaryTrialSteps.join(" ")).not.toMatch(/₺1\.990|₺3\.990|₺7\.990/u);
    expect(PUBLIC_SEN.home.buildCta).toBe("Kartsız kâr hesapla");
    expect(PUBLIC_SEN.home.buildHref).toBe("/pazaryeri-kar-hesaplama");

    expect(HOME_TRUST_BADGES.map((badge) => badge.id)).toEqual(["paytr", "free-trial", "invoice", "local"]);
    expect(HOME_PROOF_FALLBACK_LINES.map((line) => line.id)).toEqual(["founder", "contact"]);
    const fallbackText = HOME_PROOF_FALLBACK_LINES.map((line) => `${line.label} ${line.hint}`).join("\n");
    expect(fallbackText).not.toContain("İlk 30 gün ücretsiz");
    expect(fallbackText).not.toContain("Tek tıkla iptal");
  });

  it("seçili plan URL değerini vurgular ve doğrudan çapa açılışı istemcide onarılır", () => {
    const page = read("app/(public)/e-ticaret/page.tsx");
    expect(page).toContain("CommercePlanAnchorScroll");
    expect(page).toContain('const highlightedPlan = selectedPlan ?? "growth"');
    expect(page).toContain("unit === highlightedPlan");
    expect(page).toContain("Seçili plan");
    expect(page).toContain("aria-label={`${plan.title}: ${planCta}`}");
    expect(page).toContain("commercePlanCheckoutCta(unit)");
    expect(page).toContain("{planCta}");

    const correction = read("components/commerce/plan-anchor-scroll.tsx");
    const sharedCorrection = read("components/ui/hash-anchor-scroll.tsx");
    expect(correction).toContain('HashAnchorScroll targetId="eticaret-planlar"');
    expect(sharedCorrection).toContain("window.location.hash !== hash");
    expect(sharedCorrection).toContain("scrollMarginTop");
    expect(sharedCorrection).toContain("window.scrollTo");
    expect(sharedCorrection).toContain('addEventListener("hashchange"');
  });

  it("kâr hesaplayıcıdan Tezgâh ürün kartına pazaryeri kimliği korunur", () => {
    const result = auditMarketplaceProfit({
      marketplace: "hepsiburada",
      productName: "Çelik termos",
      category: "Ev",
      saleRaw: "100",
      costRaw: "60",
      cargoRaw: "15",
      commissionRaw: "15",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.card.tezgahHref).toContain("tool=ecommerce");
    expect(result.card.tezgahHref).toContain("market=hepsiburada");

    const href = new URL(result.card.tezgahHref, "https://yetkin.ai");
    expect(readTezgahPrefill("ecommerce", href.searchParams).market).toBe("hepsiburada");
  });

  it("desi sonucu kargo tutarını kâr hesaplayıcıya düzenlenebilir girdi olarak taşır", () => {
    expect(profitCalculatorHref(7_490)).toBe("/pazaryeri-kar-hesaplama?cargo=74.90");
    expect(profitCalculatorHref(0)).toBe("/pazaryeri-kar-hesaplama");

    const form = read("components/commerce/marketplace-profit-audit-form.tsx");
    const page = read("app/(public)/pazaryeri-kar-hesaplama/page.tsx");
    const crossLinks = read("components/commerce/calculator-cross-links.tsx");
    expect(form).toContain("useSearchParams");
    expect(form).toContain("profitAuditCargoPrefill(searchParams.get(\"cargo\"))");
    expect(form).toContain('name="cargo"');
    expect(form).toContain("onChange={(event) => setCargoRaw(event.target.value)}");
    expect(page).toContain("<Suspense fallback={null}>");
    expect(crossLinks).toContain("item.id === \"profit\" && profitHref ? profitHref : item.href");
  });

  it("tetkik kota duvarı Tezgâh kredi/kayıt yoluna bağlanır; Pro teklifi tetkikte basılmaz", () => {
    const publicForm = read("components/tezgah/public-tetkik-form.tsx");
    expect(publicForm).toContain('const TEZGAH_TETKIK_HREF = "/tezgah?tool=tetkik" as Route');
    expect(publicForm).toContain("response.status === 402 || response.status === 429");
    expect(publicForm).toContain("Tezgâh’ta krediyle devam et");

    const upgrade = read("components/tezgah/upgrade-card.tsx");
    const actionMarkup = upgrade.slice(upgrade.indexOf('<div className="flex flex-wrap gap-2">'));
    const tetkikBranch = actionMarkup.match(/\{tetkikFocus \? \(([\s\S]*?)\)\s*:\s*\(/u)?.[1];
    expect(tetkikBranch).toBeDefined();
    expect(tetkikBranch).toContain("offers.creditPack.open");
    expect(tetkikBranch).not.toContain("offers.pro.open");
    expect(tetkikBranch).not.toContain('pay("pro")');

    const workbench = read("components/tezgah/workbench.tsx");
    expect(workbench).toContain('active.id === "tetkik" ? null : (');
    expect(workbench).toContain("<TezgahGuestCheckoutCard />");
    expect(workbench).toContain("<TezgahUpgradeCard focusTool={active.id} />");
  });
});
