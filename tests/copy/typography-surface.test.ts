import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

const LIVE_COPY_FILES = [
  "app/manifest.ts",
  "app/layout.tsx",
  "app/llms.txt/route.ts",
  "app/(public)/e-ticaret/page.tsx",
  "app/(public)/fiyatlandirma/page.tsx",
  "lib/copy/legal-launch.ts",
  "lib/copy/guides.ts",
  "lib/copy/glossary.ts",
  "lib/commerce/daily-brief.ts",
  "lib/commerce/repricer.ts",
  "lib/commerce/bundle-engine.ts",
  "components/commerce/profit-engines-panel.tsx",
  "lib/pricing/home-social-proof.ts",
  "lib/pricing/public-vitrine.ts",
] as const;

describe("Tedavi SEO-06 — Türkçe tipografi", () => {
  it("canlı kopyada KOBİ/N11/SKU/Tezgâh ekleri düz kesme işareti taşımaz", () => {
    const straightSuffix = /(?:KOBİ|N11|SKU|Tezgâh)'[A-Za-zÇĞİÖŞÜçğıöşü0-9]+/u;
    for (const file of LIVE_COPY_FILES) {
      expect(readSrc(file), file).not.toMatch(straightSuffix);
    }
  });

  it("tespit edilen örnekler tipografik apostrofla yazılır", () => {
    expect(readSrc("lib/copy/legal-launch.ts")).toContain("KOBİ’ler");
    expect(readSrc("app/manifest.ts")).toContain("KOBİ’ler");
    expect(readSrc("app/(public)/fiyatlandirma/page.tsx")).toContain("N11’in");
    expect(readSrc("app/(public)/e-ticaret/page.tsx")).toContain("SKU’ları");
    expect(readSrc("lib/copy/guides.ts")).toContain("Tezgâh’ta");
  });

  it("2'li ve 3'lü canlı biçimleri tipografik apostrof kullanır", () => {
    const straightNumeric = /\b[23]'(?:li|lı|lu|lü)\b/u;
    for (const file of LIVE_COPY_FILES) {
      expect(readSrc(file), file).not.toMatch(straightNumeric);
    }
    expect(readSrc("app/(public)/e-ticaret/page.tsx")).toContain("2’li ve 3’lü");
    expect(readSrc("components/commerce/profit-engines-panel.tsx")).toContain("3’lü set");
    expect(readSrc("components/commerce/profit-engines-panel.tsx")).toContain("2’li set");
    expect(readSrc("lib/commerce/repricer.ts")).toContain("2’li paket");
    expect(readSrc("lib/commerce/bundle-engine.ts")).toContain("2’li set");
    expect(readSrc("lib/commerce/bundle-engine.ts")).toContain("3’lü set");
  });

  it("copy-tone kapısı düz kesme ve boşluklu ek biçimlerini tarar", () => {
    const contract = readSrc("lib/copy/tone-contract.ts");
    expect(contract).toContain("TYPOGRAPHY_SUFFIX_TERMS");
    expect(contract).toContain("TYPOGRAPHY_SPLIT_SUFFIXES");

    const verifier = readSrc("scripts/verify-copy-tone.ts");
    expect(verifier).toContain("STRAIGHT_SUFFIX_TYPOGRAPHY_RE");
    expect(verifier).toContain("SPLIT_SUFFIX_TYPOGRAPHY_RE");
    expect(verifier).toContain("correctTypography");
    expect(verifier).toContain("(?:2|3)'(?:li|lı|lu|lü)");
  });
});
