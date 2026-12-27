import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DESI_SHIPPING_AUDIT_PATH,
  DESI_SHIPPING_CTA,
  auditDesiShipping,
  billableDesiOf,
  desiToGrams,
  volumetricDesiFromCm,
} from "@/lib/commerce/desi-shipping-audit";
import { profitCalculatorHref } from "@/components/commerce/calculator-cross-links";
import { PAGE_SEO } from "@/lib/copy/seo";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("kargo desi denetimi", () => {
  it("en × boy × yükseklik → desi ve tahmini kargo", () => {
    // 30×20×10 = 6000 cm³ → 2 desi
    expect(volumetricDesiFromCm(30, 20, 10)).toBe(2);
    const result = auditDesiShipping({
      lengthRaw: "30",
      widthRaw: "20",
      heightRaw: "10",
      weightRaw: "0",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.audit.billableDesi).toBe(2);
    expect(result.audit.billableGrams).toBe(2_000);
    expect(result.audit.cargoMinor).toBe(7_490);
    expect(profitCalculatorHref(result.audit.cargoMinor)).toBe("/pazaryeri-kar-hesaplama?cargo=74.90");
    expect(profitCalculatorHref(0)).toBe("/pazaryeri-kar-hesaplama");
  });

  it("gerçek ağırlık desiden büyükse faturalanan desi ağırlığa çıkar", () => {
    expect(billableDesiOf(1.5, 3)).toBe(3);
    expect(desiToGrams(3)).toBe(3_000);
    const result = auditDesiShipping({
      lengthRaw: "20",
      widthRaw: "15",
      heightRaw: "10",
      weightRaw: "4",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.audit.billableDesi).toBe(4);
    expect(result.audit.cargoMinor).toBe(11_490);
  });

  it("geçersiz ölçüleri reddeder", () => {
    const result = auditDesiShipping({
      lengthRaw: "0",
      widthRaw: "10",
      heightRaw: "10",
      weightRaw: "0",
    });
    expect(result.ok).toBe(false);
  });

  it("kamu sayfa CTA e-ticaret planlarına gider", () => {
    const page = read("app/(public)/kargo-desi-hesaplama/page.tsx");
    expect(page).toContain("/e-ticaret#eticaret-planlar");
    expect(page).toContain("DesiShippingAuditForm");
    expect(PAGE_SEO.kargoDesi.path).toBe(DESI_SHIPPING_AUDIT_PATH);
    expect(DESI_SHIPPING_CTA).toContain("E-ticaret");
  });
});
