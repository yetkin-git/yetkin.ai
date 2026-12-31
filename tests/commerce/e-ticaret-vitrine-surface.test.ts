import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGE_SEO, isRobotsDisallowedPath } from "@/lib/copy/seo";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";
import { isProtectedCitizenPath } from "@/lib/kernel/security/edge-guard";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("E-Ticaret kamu vitrini (/e-ticaret) ve kokpit ayrımı", () => {
  const page = read("app/(public)/e-ticaret/page.tsx");

  it("vitrin kamu yoludur: korumasız, indekslenir ve kendi SEO girdisini taşır", () => {
    expect(PAGE_SEO.eTicaret.path).toBe("/e-ticaret");
    expect(PAGE_SEO.eTicaret.title).toBe("E-Ticaret — sipariş, stok ve kâr yönetimi");
    expect(isProtectedCitizenPath("/e-ticaret")).toBe(false);
    expect(isRobotsDisallowedPath("/e-ticaret")).toBe(false);
    expect(page).toContain("pageMetadata(PAGE_SEO.eTicaret)");
    expect(page).toContain('export const dynamic = "force-dynamic"');
  });

  it("hero plan seçimine iner; plan kartlarındaki tek giriş CTA'sı kokpite seçilen planla gider", () => {
    expect(page).toContain('selectedPlan ? `/panel/e-ticaret?plan=${selectedPlan}` : "/panel/e-ticaret"');
    expect(page).toContain('href="#eticaret-planlar"');
    expect(page).toContain('data-sem-surface="ecommerce_hero"');
    expect(page).toContain('{COPY.choosePlanCta}');
    expect(page).toContain("buildCitizenLoginHref(panelPath)");
    expect(page).not.toContain("buildCitizenRegisterHref(panelPath)");
    expect(page).toContain("aria-label={`${plan.title}: ${planCta}`}");
    expect(page).toContain("commercePlanCheckoutCta(unit)");
    expect(page).toContain("{planCta}");
    expect(page).toContain("unit === highlightedPlan");
    expect(page).toContain('const highlightedPlan = selectedPlan ?? "growth"');
    expect(page).toContain("buildCitizenLoginHref(planPath)");
    const panel = read("app/(kernel)/panel/e-ticaret/page.tsx");
    expect(panel).toContain("redirect(commerceLicenseActivateHref(loaded.view.selectedStoreId, requestedPlan))");
    expect(isProtectedCitizenPath("/panel/e-ticaret")).toBe(true);
  });

  it("ilk ay ve yenileme metni tek SSOT'tan okunur; tutar sabit yazılmaz", () => {
    expect(page).toContain("TRIAL_COPY");
    expect(page).toContain("renewalLabel");
    expect(page).toContain("introPriceLabel");
    expect(page).toContain("commerceIntroDiscountLabel");
    expect(page).toContain("RENEWAL_FALLBACK");
    expect(page).not.toMatch(/\b1(,00)? TL\b/u);
    expect(page).not.toMatch(/1\.490/u);
  });

  it("pazaryeri kapsamı dört canlı kanaldır; klasik entegratör farkı vitrinde durur", () => {
    const copy = JSON.stringify(PUBLIC_SEN.eTicaret);
    expect(PUBLIC_SEN.eTicaret.heroDescription).toContain("Trendyol, Hepsiburada, Amazon TR ve N11");
    expect(PUBLIC_SEN.eTicaret.scope).toContain("Amazon TR");
    expect(PUBLIC_SEN.eTicaret.scope).toContain("N11");
    expect(PUBLIC_SEN.eTicaret.compareTitle).toBe(
      "Trendyol, Hepsiburada, Amazon TR ve N11 tek panelde",
    );
    expect(PUBLIC_SEN.eTicaret.contrasts.map((item) => item.title)).toEqual([
      "Stok ve sipariş",
      "İşletmene uygun hibe çağrılarını kontrol et",
      "Dört büyük pazaryeri ve kendi siten, tek kuyrukta",
    ]);
    expect(copy).toContain("Klasik entegratörler");
    expect(copy).toContain("Stok ve sipariş tek panelde; ürün metni ve hibe taraması aynı yerde.");
    expect(copy).toContain("YetkinHibe");
    expect(copy).toContain("KOSGEB");
    expect(copy).toContain("Başvurunun sonucuna kurum karar verir.");
    expect(copy).not.toContain("maliyetini devlet hibesiyle karşıla");
    expect(copy).not.toMatch(/\b(Entegra|Stockmount|Dopigo|Sentos|ikas)\b/iu);
    expect(copy).not.toMatch(/\b(OS|kokpit|mühür|sicil|basılmaz|uydurma|fixture)\b/iu);
    expect(copy).not.toMatch(/\b(siz|sizin|sizi|size|hesabınız|yapabilirsiniz|mağazanızın)\b/iu);
    expect(page).toContain("PUBLIC_SEN.eTicaret");
    expect(page).toContain('id="eticaret-fark"');
    expect(PAGE_SEO.eTicaret.description).toContain("Trendyol, Hepsiburada, Amazon TR ve N11");
    expect(PAGE_SEO.eTicaret.description.length).toBeLessThanOrEqual(155);
    expect(read("lib/pricing/public-vitrine.ts")).toContain("Amazon TR ve N11");
    expect(read("app/llms.txt/route.ts")).toContain("Amazon TR ve N11");
  });

  it("dört kâr motoru canlı özellik olarak sunulur; 'henüz canlı değil' iddiası yoktur", () => {
    expect(page).toContain("Dört kâr ve büyüme motoru");
    expect(page).toContain("Kâr korumalı indirim");
    expect(page).toContain("Barem kırıcı paketler");
    expect(page).toContain("Günlük kâr özeti");
    expect(page).toContain("Ne satılır? radarı");
    expect(page).not.toContain("Henüz canlı değil");
  });

  it("güven satırları ve plan kanal sınırı satış sayfasında görünür render edilir", () => {
    expect(page).toContain("COMMERCE_TRUST_LINES");
    expect(page).toContain('data-commerce-trust=""');
    expect(page).toContain("Verin ve onay sınırı");
    expect(page).toContain("Başlangıç tek pazaryeri / dört kanal Büyüme ve üzerindedir");
    expect(page).toContain('data-commerce-plan-boundary=""');
  });

  it("sen aksı: vitrin metni siz kalıbı taşımaz", () => {
    // JSX özniteliklerini (`size="lg"`, `href="…"`) ayıkla; yalnız kullanıcıya giden metin taranır.
    const visibleCopy = page.replace(/\b[a-zA-Z]+="[^"]*"/gu, "");
    expect(visibleCopy).not.toMatch(/\b(siz|sizin|sizi|size|hesabınız|yapabilirsiniz)\b/iu);
  });

  it("kokpit ve mağaza odası kendi hata sınırı kopyasını taşır", () => {
    const cockpit = read("app/(kernel)/panel/e-ticaret/error.tsx");
    const store = read("app/(kernel)/magazam/error.tsx");
    expect(cockpit).toContain("PUBLIC_SEN.error.rooms.eticaret");
    expect(cockpit).toContain('eyebrow="E-Ticaret"');
    expect(cockpit).toContain('backHref="/dashboard"');
    expect(store).toContain("PUBLIC_SEN.error.rooms.magazam");
    expect(store).toContain('eyebrow="Mağazam"');
    expect(store).toContain('backHref="/panel/e-ticaret"');
    expect(PUBLIC_SEN.error.rooms.eticaret).toContain("E-Ticaret");
    expect(PUBLIC_SEN.error.rooms.magazam).toContain("Mağaza");
  });
});
