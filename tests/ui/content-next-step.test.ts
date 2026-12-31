import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CALCULATOR_NEXT_STEPS,
  TETKIK_PAGE_NEXT_STEP,
  glossaryContentNextStep,
  guideContentNextStep,
} from "@/lib/copy/content-next-step";
import { GLOSSARY_TERMS } from "@/lib/copy/glossary";
import { PUBLIC_GUIDES } from "@/lib/copy/guides";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function guide(slug: string) {
  const row = PUBLIC_GUIDES.find((item) => item.slug === slug);
  expect(row, slug).toBeDefined();
  return row!;
}

function term(slug: string) {
  const row = GLOSSARY_TERMS.find((item) => item.slug === slug);
  expect(row, slug).toBeDefined();
  return row!;
}

describe("COM-03 — içerik ve ücretsiz araç sonraki adım köprüleri", () => {
  it("rehber köprüleri konuya göre ticari, hibe, üretim veya tetkik hedefine iner", () => {
    for (const slug of ["trendyol-urun-aciklamasi", "hepsiburada-urun-karti", "e-ticaret-seo"]) {
      const step = guideContentNextStep(guide(slug));
      expect(step.kind, slug).toBe("commerce");
      expect(step.href, slug).toBe("/e-ticaret#eticaret-planlar");
      expect(step.body, slug).toContain(guide(slug).title);
    }
    for (const slug of ["kosgeb-is-plani", "hibe-proje-dosyasi"]) {
      expect(guideContentNextStep(guide(slug)).href, slug).toBe("/hibe");
    }
    const digital = guideContentNextStep(guide("dijital-dukkan"));
    expect(digital.href).toBe("/fiyatlandirma");
    expect(digital.secondaryHref).toBe("/tezgah?tool=dukkan");
    expect(guideContentNextStep(guide("web-sitesi-tetkik")).href).toBe("/tetkik");
    const trendyol = guideContentNextStep(guide("trendyol-urun-aciklamasi"));
    expect(trendyol.href).toBe("/e-ticaret#eticaret-planlar");
    expect(trendyol.secondaryHref).toBe("/tezgah?tool=pazaryeri");
    expect(trendyol.secondaryCta).toBe("Ürün açıklamasını Tezgâh’ta yaz");
    for (const slug of ["prompt-yazma", "excel-yapay-zeka", "musteri-hizmetleri-botu"]) {
      const step = guideContentNextStep(guide(slug));
      expect(step.kind, slug).toBe("tezgah");
      expect(step.href, slug).toBe("/tezgah");
      expect(step.body, slug).toContain(guide(slug).title);
    }
  });

  it("sözlük köprüleri hibe, pazaryeri ve genel üretim niyetini ayırır", () => {
    expect(glossaryContentNextStep(term("kosgeb")).href).toBe("/hibe");
    const oneCikarma = glossaryContentNextStep(term("one-cikarma"));
    expect(oneCikarma.href).toBe("/e-ticaret#eticaret-planlar");
    expect(oneCikarma.secondaryHref).toBe("/tezgah?tool=reklam");
    expect(glossaryContentNextStep(term("guvenlik-siginagi")).href).toBe("/tetkik");
    expect(glossaryContentNextStep(term("vize")).href).toBe("/tezgah");
    expect(glossaryContentNextStep(term("vize")).body).toContain("Doğrulanmış Rozet");
  });

  it("üç hesap aracı ayrı metinle aynı ticari plan çapasına iner", () => {
    const rows = [CALCULATOR_NEXT_STEPS.cargo, CALCULATOR_NEXT_STEPS.profit, CALCULATOR_NEXT_STEPS.pos];
    expect(rows.map((row) => row.href)).toEqual([
      "/e-ticaret#eticaret-planlar",
      "/e-ticaret#eticaret-planlar",
      "/e-ticaret#eticaret-planlar",
    ]);
    expect(new Set(rows.map((row) => row.body)).size).toBe(3);
    expect(rows.every((row) => row.kind === "commerce")).toBe(true);
    expect(TETKIK_PAGE_NEXT_STEP.href).toBe("/tezgah?tool=dukkan");
  });

  it("sayfalar sunucu köprüsünü kullanır; eski kör çift CTA ve ilgili ürün satırı yok", () => {
    const bridge = readSrc("components/public/content-next-step-bridge.tsx");
    expect(bridge).not.toContain('"use client"');
    expect(bridge).toContain("prefetch={false}");
    expect(bridge).toContain("commerceStarterPriceAnchorLine");
    for (const file of [
      "app/(public)/sozluk/[terim]/page.tsx",
      "app/(public)/rehber/[slug]/page.tsx",
      "app/(public)/kargo-desi-hesaplama/page.tsx",
      "app/(public)/pazaryeri-kar-hesaplama/page.tsx",
      "app/(public)/sanal-pos-komisyon-hesaplama/page.tsx",
      "app/(public)/tetkik/page.tsx",
    ]) {
      expect(readSrc(file), file).toContain("ContentNextStepBridge");
    }
    const guidePage = readSrc("app/(public)/rehber/[slug]/page.tsx");
    expect(guidePage).not.toContain("GUIDE_TEZGAH_CTA_LABEL");
    expect(guidePage).not.toContain("İlgili ürün:");
    const glossaryPage = readSrc("app/(public)/sozluk/[terim]/page.tsx");
    expect(glossaryPage).not.toContain("GUIDE_TEZGAH_CTA_LABEL");
  });
});
