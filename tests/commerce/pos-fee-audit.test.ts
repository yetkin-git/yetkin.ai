import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  POS_FEE_AUDIT_PATH,
  POS_FEE_CTA,
  auditPosFee,
  installmentSurchargeMinor,
  suggestPosRatePercent,
} from "@/lib/commerce/pos-fee-audit";
import { PAGE_SEO } from "@/lib/copy/seo";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("sanal POS komisyon denetimi", () => {
  it("yüzde + sabit + tek çekim net tahsilatı kuruşta hesaplar", () => {
    const result = auditPosFee({
      provider: "paytr",
      amountRaw: "100",
      rateRaw: "2,99",
      fixedRaw: "0,25",
      installmentsRaw: "1",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // 10000 * 299 / 10000 = 299; + 25 sabit = 324; net 9676
    expect(result.audit.percentFeeMinor).toBe(299);
    expect(result.audit.fixedFeeMinor).toBe(25);
    expect(result.audit.installmentFeeMinor).toBe(0);
    expect(result.audit.totalFeeMinor).toBe(324);
    expect(result.audit.netMinor).toBe(9_676);
  });

  it("taksit ek maliyetini ekler", () => {
    expect(installmentSurchargeMinor(10_000, 1)).toBe(0);
    expect(installmentSurchargeMinor(10_000, 3)).toBe(160);
    const result = auditPosFee({
      provider: "iyzico",
      amountRaw: "100",
      rateRaw: "3",
      fixedRaw: "0",
      installmentsRaw: "3",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.audit.installmentFeeMinor).toBe(160);
    expect(result.audit.totalFeeMinor).toBe(460);
  });

  it("preset oran önerir", () => {
    expect(suggestPosRatePercent("paytr")).toBe(2.99);
    expect(suggestPosRatePercent("yok")).toBeNull();
  });

  it("kamu sayfa CTA e-ticaret planlarına gider", () => {
    const page = read("app/(public)/sanal-pos-komisyon-hesaplama/page.tsx");
    expect(page).toContain("/e-ticaret#eticaret-planlar");
    expect(page).toContain("PosFeeAuditForm");
    expect(PAGE_SEO.sanalPosKomisyon.path).toBe(POS_FEE_AUDIT_PATH);
    expect(POS_FEE_CTA).toContain("E-ticaret");
  });
});
