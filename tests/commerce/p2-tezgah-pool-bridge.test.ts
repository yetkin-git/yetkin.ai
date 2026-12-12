import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { tezgahToolAnchorPath } from "@/lib/tezgah/catalog";
import { dukkanEcommerceHref } from "@/lib/tezgah/dukkan/bridges";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

const POOL = "/panel/e-ticaret?sekme=havuz";

/**
 * P2.4 — Tezgâh ecommerce / dukkan → E-Ticaret panel havuzu köprüsü regresyonu.
 */
describe("P2.4 — tezgâh → panel havuz köprüsü", () => {
  it("ecommerce draft transfer havuza yazar ve üye/misafir yollarını sabitler", () => {
    const transfer = read("components/tezgah/ecommerce-draft-transfer.tsx");
    expect(transfer).toContain(`"${POOL}"`);
    expect(transfer).toContain('action: "pool"');
    expect(transfer).toContain('"/api/commerce/os"');
    expect(transfer).toContain("data-ecommerce-draft-transfer");
    expect(transfer).toContain('tezgahToolAnchorPath("ecommerce")');
    expect(buildCitizenRegisterHref(tezgahToolAnchorPath("ecommerce"))).toContain(
      encodeURIComponent("/tezgah#ecommerce"),
    );
    expect(read("components/tezgah/workbench.tsx")).toContain("<EcommerceDraftTransfer");
  });

  it("dukkan e-ticaret CTA'sı havuz sekmesine deep-link eder", () => {
    expect(dukkanEcommerceHref(true)).toBe(POOL);
    expect(dukkanEcommerceHref(false)).toBe(buildCitizenRegisterHref(POOL));
    const bridges = read("lib/tezgah/dukkan/bridges.ts");
    expect(bridges).toContain(POOL);
    const preview = read("components/tezgah/dukkan-preview.tsx");
    expect(preview).toContain("dukkanEcommerceHref");
    expect(preview).toContain("data-dukkan-ecommerce");
  });

  it("kokpit ProductCardStudio da aynı pool eylemini kullanır", () => {
    const studio = read("components/commerce/product-card-studio.tsx");
    expect(studio).toContain('"/api/commerce/os"');
    expect(studio).toContain('action: "pool"');
    expect(studio).toContain('tool: "ecommerce"');
  });
});
