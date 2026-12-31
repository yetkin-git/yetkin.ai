import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseEcommerceCardMarkdown } from "@/lib/commerce/ecommerce-bridge";
import {
  COMMISSION_PRESET_NOTE,
  CONTRIBUTION_LOSS_LABEL,
  CONTRIBUTION_PROFIT_CTA,
  CONTRIBUTION_PROFIT_LABEL,
  CONTRIBUTION_PROFIT_NOTE,
  MARKETPLACE_PROFIT_PATH,
  PROFIT_AUDIT_BREAK_EVEN_BLOCKED,
  auditMarketplaceProfit,
  formatAuditPercent,
  formatAuditTry,
  parsePercentInput,
  parseTlInput,
  profitAuditCargoPrefill,
  suggestCommissionPercent,
} from "@/lib/commerce/marketplace-profit-audit";
import { TRIAL_HONESTY_LINE } from "@/lib/pricing/trial-copy";
import { PAGE_SEO, sitemapRoutePolicy } from "@/lib/copy/seo";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function words(text: string): number {
  return text.split(/\s+/u).filter(Boolean).length;
}

describe("pazaryeri kâr denetimi", () => {
  it("komisyon, net kâr ve başabaş fiyatını kuruşta hesaplar", () => {
    const result = auditMarketplaceProfit({
      marketplace: "trendyol",
      productName: "Pamuklu bebek battaniyesi",
      category: "Anne ve Bebek > Battaniye",
      saleRaw: "200",
      costRaw: "100",
      cargoRaw: "20",
      commissionRaw: "20",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.audit.commissionMinor).toBe(4_000);
    expect(result.audit.netMinor).toBe(4_000);
    expect(result.audit.marginBps).toBe(2_000);
    expect(result.audit.breakEvenMinor).toBe(15_000);
    expect(result.audit.netLabel).toBe(CONTRIBUTION_PROFIT_LABEL);
    expect(result.audit.commissionLabel).toBe(formatAuditTry(4_000));
    expect(result.audit.marginLabel).toBe("20 %");
    expect(formatAuditPercent(-2_000)).toBe("-20 %");
  });

  it("zararda net tutarı eksi yazar ve başabaşı yukarı yuvarlar", () => {
    const result = auditMarketplaceProfit({
      marketplace: "hepsiburada",
      productName: "Çelik termos",
      category: "Ev",
      saleRaw: "100",
      costRaw: "90",
      cargoRaw: "15",
      commissionRaw: "15",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.audit.netMinor).toBe(-2_000);
    expect(result.audit.netLabel).toBe(CONTRIBUTION_LOSS_LABEL);
    expect(result.audit.marginBps).toBe(-2_000);
    expect(result.audit.breakEvenMinor).toBe(12_353);
    expect(result.card.tezgahHref).toContain("market=hepsiburada");
  });

  it("komisyon %100 ve gider varken başabaş fiyatı basılmaz", () => {
    const result = auditMarketplaceProfit({
      marketplace: "n11",
      productName: "Bez çanta",
      category: "",
      saleRaw: "50",
      costRaw: "10",
      cargoRaw: "0",
      commissionRaw: "100",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.audit.breakEvenMinor).toBeNull();
    expect(result.audit.breakEvenLabel).toBe(PROFIT_AUDIT_BREAK_EVEN_BLOCKED);
  });

  it("Türkçe tutar ve yüzde girişini okur", () => {
    expect(parseTlInput("1.250,50")).toBe(1250.5);
    expect(parseTlInput("1.250")).toBe(1250);
    expect(parseTlInput("249.90")).toBe(249.9);
    expect(parseTlInput("-5")).toBeNull();
    expect(parsePercentInput("18,5")).toBe(18.5);
    expect(parsePercentInput("101")).toBeNull();
    expect(profitAuditCargoPrefill("74.90")).toBe("74.90");
    expect(profitAuditCargoPrefill("74,90")).toBe("74,90");
    expect(profitAuditCargoPrefill("-5")).toBe("");
    expect(profitAuditCargoPrefill(null)).toBe("");
  });

  it("kart taslağı üç madde üretir ve Tezgâh misafir akışına bağlanır", () => {
    const result = auditMarketplaceProfit({
      marketplace: "amazon-tr",
      productName: "Pamuklu bebek battaniyesi",
      category: "Anne ve Bebek > Battaniye",
      saleRaw: "249,90",
      costRaw: "120",
      cargoRaw: "35",
      commissionRaw: "18",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.card.bullets).toHaveLength(3);
    for (const line of result.card.bullets) {
      expect(words(line)).toBeLessThanOrEqual(25);
    }
    expect(result.card.title.toLocaleLowerCase("tr-TR")).toContain("battaniye");
    const parsed = parseEcommerceCardMarkdown(result.card.markdown, {
      title: result.card.title,
      category: "Anne ve Bebek > Battaniye",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.title).toBe(result.card.title);
    expect(parsed.description).toContain(result.card.bullets[0]);
    expect(result.card.tezgahHref.startsWith("/tezgah?")).toBe(true);
    expect(result.card.tezgahHref).toContain("tool=ecommerce");
    expect(result.card.tezgahHref).toContain("market=amazon");
    expect(result.card.tezgahHref).toContain("productName=");
    expect(result.card.tezgahHref).toContain("features=");
  });

  it("boş satış fiyatını reddeder", () => {
    const result = auditMarketplaceProfit({
      marketplace: "trendyol",
      productName: "Kupa",
      category: "Ev",
      saleRaw: "",
      costRaw: "10",
      cargoRaw: "0",
      commissionRaw: "10",
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toBe("sale");
  });
});

describe("kategori komisyon önerisi", () => {
  it("pazaryeri ve kategori seçilince tahmini oran döner", () => {
    expect(suggestCommissionPercent("trendyol", "elektronik")).toBe(12);
    expect(suggestCommissionPercent("trendyol", "giyim")).toBe(21);
    expect(suggestCommissionPercent("amazon-tr", "elektronik")).toBe(8);
    expect(suggestCommissionPercent("hepsiburada", "giyim")).not.toBe(
      suggestCommissionPercent("trendyol", "giyim"),
    );
    expect(suggestCommissionPercent("yok", "giyim")).toBeNull();
    expect(suggestCommissionPercent("trendyol", "yok")).toBeNull();
  });
});

describe("pazaryeri kâr sayfası keşfi", () => {
  it("SEO, site haritası ve iç bağlantılar aynı yolu taşır", () => {
    expect(PAGE_SEO.pazaryeriKar.path).toBe(MARKETPLACE_PROFIT_PATH);
    expect(PAGE_SEO.pazaryeriKar.image).toBe("/opengraph-image");
    expect(sitemapRoutePolicy(MARKETPLACE_PROFIT_PATH)).toEqual({
      changeFrequency: "weekly",
      priority: 0.8,
    });
    const page = read("app/(public)/pazaryeri-kar-hesaplama/page.tsx");
    expect(page).toContain("pageMetadata");
    expect(page).toContain("PAGE_SEO.pazaryeriKar");
    expect(page).toContain('commerceHref="/e-ticaret#eticaret-planlar"');
    expect(page).not.toContain("buildCitizenRegisterHref");

    const home = PUBLIC_SEN.home.tracks.find((track) => track.href === "/e-ticaret");
    expect(home && "quickTry" in home ? home.quickTry.href : "").toBe(MARKETPLACE_PROFIT_PATH);
    expect(PUBLIC_SEN.home.resources.some((row) => row.href === MARKETPLACE_PROFIT_PATH)).toBe(true);
    expect(PUBLIC_SEN.eTicaret.profitAuditHref).toBe(MARKETPLACE_PROFIT_PATH);
    expect(PUBLIC_SEN.eTicaret.profitAuditSave).toContain("e-ticaret lisanslarını karşılaştır");
    expect(words(PUBLIC_SEN.eTicaret.profitAuditSave)).toBeLessThanOrEqual(25);
    expect(home && "trialNote" in home ? home.trialNote : "").toContain(TRIAL_HONESTY_LINE);
    expect(home && "trialNote" in home ? home.trialNote : "").toContain("Başlangıç ve Büyüme'de %90");
    expect(read("components/commerce/marketplace-profit-audit-form.tsx")).toContain("suggestCommissionPercent");
    expect(read("components/commerce/marketplace-profit-audit-form.tsx")).toContain("CONTRIBUTION_PROFIT_CTA");
    expect(CONTRIBUTION_PROFIT_CTA).toBe("E-ticaret planlarını incele");
    expect(read("components/commerce/marketplace-profit-audit-form.tsx")).toContain("TRIAL_HEADLINE");
    expect(read("app/(public)/page.tsx")).toContain("trialNote");
    expect(CONTRIBUTION_PROFIT_NOTE).toContain("KDV");
    expect(words(CONTRIBUTION_PROFIT_NOTE)).toBeLessThanOrEqual(25);
    expect(words(CONTRIBUTION_PROFIT_CTA)).toBeLessThanOrEqual(25);
    expect(words(COMMISSION_PRESET_NOTE)).toBeLessThanOrEqual(25);

    expect(read("app/(public)/e-ticaret/page.tsx")).toContain("profitAuditLabel");
    expect(read("app/(public)/page.tsx")).toContain("quickTry");
    expect(read("app/(public)/rehber/page.tsx")).toContain("profitAuditHref");
    expect(read("app/llms.txt/route.ts")).toContain("PAGE_SEO.pazaryeriKar.path");
  });
});
