import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  COMMERCE_ALTERNATIVE_COMPARISON_COLUMNS,
  COMMERCE_ALTERNATIVE_COMPARISON_ROWS,
} from "@/components/commerce/alternative-comparison-table";
import { workflowModule } from "@/lib/rehber/workflows";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("Commerce satış kanıtı ve alternatif karşılaştırması", () => {
  it("e-ticaret vitrini önizleme şeridini Bugün ne çalışır ile ilk ay kartı arasına koyar", () => {
    const page = readSrc("app/(public)/e-ticaret/page.tsx");
    const liveAt = page.indexOf('id="eticaret-bugun"');
    const previewAt = page.indexOf("<CommercePanelPreviewStrip />");
    const trialAt = page.indexOf('eyebrow="İlk ay tanışma fiyatı"');
    expect(liveAt).toBeGreaterThan(-1);
    expect(previewAt).toBeGreaterThan(liveAt);
    expect(trialAt).toBeGreaterThan(previewAt);
    expect(page).toContain("commerceStarterPriceAnchorLine");
    expect(page).toContain("data-commerce-price-anchor");
    expect(page).toContain("<CommerceAlternativeComparisonTable />");
  });

  it("önizleme şeridi rehberdeki dört gerçek adımın samplePreview metnini dinamik okur", () => {
    const strip = readSrc("components/commerce/panel-preview-strip.tsx");
    expect(strip).toContain('workflowModule("ecommerce")');
    expect(strip).toContain("step.samplePreview");
    expect(strip).not.toContain("<img");
    expect(strip).not.toContain("next/image");

    const steps = workflowModule("ecommerce")?.steps ?? [];
    expect(steps).toHaveLength(4);
    expect(steps[0]?.samplePreview).toContain("ilk ay tanışma tutarı");
    expect(steps[1]?.samplePreview).toContain("Ürünleri eşleştir");
    expect(steps[2]?.samplePreview).toContain("takip kodu alanı");
    expect(steps[3]?.samplePreview).toContain("Dönem Kâr Özeti");
  });

  it("alternatif tablosu dört yolu ve yalnız altı canlı yeteneği karşılaştırır", () => {
    expect(COMMERCE_ALTERNATIVE_COMPARISON_COLUMNS).toEqual([
      "Yetenek",
      "Manuel Excel",
      "Ayrı pazaryeri panelleri",
      "Klasik entegratör",
      "Yetkin Commerce",
    ]);
    expect(COMMERCE_ALTERNATIVE_COMPARISON_ROWS).toHaveLength(6);
    expect(COMMERCE_ALTERNATIVE_COMPARISON_ROWS.map((row) => row[0])).toEqual([
      "Kanal kapsamı",
      "Stok ve sipariş eşitlemesi",
      "Aşırı satış koruması",
      "Net kâr ve başabaş",
      "İnsan onaylı AI yanıt taslağı",
      "Günlük kâr özeti",
    ]);
    for (const row of COMMERCE_ALTERNATIVE_COMPARISON_ROWS) {
      expect(row[3]).toContain("ürüne ve pakete göre değişir");
      expect(row.join(" ")).not.toMatch(/Entegra|Stockmount|Dopigo|Sentos|ikas/i);
    }
    expect(COMMERCE_ALTERNATIVE_COMPARISON_ROWS[0]?.[4]).toContain("Trendyol, Hepsiburada, Amazon TR ve N11");
    expect(COMMERCE_ALTERNATIVE_COMPARISON_ROWS[4]?.[4]).toContain("sen onaylamadan");
  });

  it("fiyatlandırma Commerce grubunda plan kartları açıklama ve kanıt bloklarından önce gelir", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    const boundaryAt = page.indexOf('data-commerce-plan-boundary=""');
    const previewAt = page.indexOf("<CommercePanelPreviewStrip compact />");
    const profitAt = page.indexOf('data-pricing-cta="profit-audit"');
    const plansAt = page.indexOf('data-pricing-commerce-plans=""');
    expect(plansAt).toBeGreaterThan(-1);
    expect(boundaryAt).toBeGreaterThan(plansAt);
    expect(previewAt).toBeGreaterThan(boundaryAt);
    expect(profitAt).toBeGreaterThan(previewAt);
  });

  it("rehber dürüstlük notu gerçek ekran iddiası yerine örnek akışı söyler", () => {
    const page = readSrc("app/(public)/rehber/page.tsx");
    expect(page).toContain("kurulum sırasını ve örnek ekran akışlarını gösterir");
    expect(page).not.toContain("kurulum sırasını ve gerçek ekranları gösterir");
  });
});
