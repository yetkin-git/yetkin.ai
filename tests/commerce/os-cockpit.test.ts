import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RLS_FORCE_TABLES } from "@/lib/kernel/security/rls-policy-registry";
import {
  POOL_STORE_NAME,
  commerceLicenseActivateHref,
  commercePlanOpenAmounts,
  formatCommercePlanPriceRibbon,
  isCriticalStock,
  isHighStock,
  nextApprovedQty,
  parseOsTab,
  pickPoolStore,
} from "@/lib/commerce/os-rules";
import { resolveCommerceLicenseCharge } from "@/lib/commerce/plan-offer";
import type { PriceCatalogEntrySnapshot } from "@/lib/kernel/pricing/catalog";

const ROOT = process.cwd();

describe("e-ticaret kokpit kuralları", () => {
  it("taslak onaylı stoğu değiştirmez; satış eksiye inmez", () => {
    expect(nextApprovedQty(4, "INBOUND_DRAFT", 3)).toBe(4);
    expect(nextApprovedQty(4, "INBOUND_APPROVED", 3)).toBe(7);
    expect(nextApprovedQty(4, "CHANNEL_SALE", 3)).toBe(1);
    expect(nextApprovedQty(2, "CHANNEL_SALE", 3)).toBeNull();
    expect(nextApprovedQty(2, "RETURN_RESTOCK", 3)).toBe(5);
    expect(isCriticalStock(2, 5)).toBe(true);
    expect(isCriticalStock(2, 0)).toBe(false);
    expect(isHighStock(6, 5)).toBe(true);
    expect(isHighStock(5, 5)).toBe(false);
    expect(isHighStock(10, 0)).toBe(true);
    expect(parseOsTab("kanallar")).toBe("kanallar");
    expect(parseOsTab(undefined)).toBe("havuz");
    expect(pickPoolStore([{ name: "Diğer" }, { name: POOL_STORE_NAME }])?.name).toBe(POOL_STORE_NAME);
  });

  it("şema, migration ve kokpit yüzeyi stok defterini taşır", () => {
    const schema = readFileSync(join(ROOT, "prisma/schema/commerce.prisma"), "utf8");
    const sql = readFileSync(join(ROOT, "prisma/migrations/20261116090000_commerce_os_cockpit/migration.sql"), "utf8");
    const page = readFileSync(join(ROOT, "app/(kernel)/panel/e-ticaret/page.tsx"), "utf8");
    const ui = readFileSync(join(ROOT, "components/commerce/os-cockpit.tsx"), "utf8");
    expect(schema).toContain("approvedStockQty");
    expect(schema).toContain("model StockLedger");
    expect(schema).toContain("model SalesChannel");
    expect(schema).toContain("INBOUND_DRAFT");
    expect(schema).toContain("OWN_STORE");
    expect(sql).toContain("rls_deny_unscoped");
    expect(sql).toContain("stock_ledgers is append-only");
    expect(RLS_FORCE_TABLES).toContain("stock_ledgers");
    expect(RLS_FORCE_TABLES).toContain("sales_channels");
    expect(RLS_FORCE_TABLES).toContain("commerce_inbox_entries");
    expect(page).toContain("requirePageSession");
    expect(ui).toContain("Ürün & Stok Havuzu");
    expect(ui).toContain("Kanallar & Eşitleme");
    expect(ui).toContain("Siparişler & Gelen Kutusu");
    expect(ui).toContain("Kargo Masası");
    expect(ui).toContain("Kâr & Büyüme");
    expect(ui).toContain("ProfitEnginesPanel");
    expect(RLS_FORCE_TABLES).toContain("commerce_unit_economics");
    expect(RLS_FORCE_TABLES).toContain("commerce_bundle_proposals");
    expect(RLS_FORCE_TABLES).toContain("commerce_daily_briefs");
    expect(ui).toContain("Stok bildir (onay bekler)");
    expect(ui).toContain("Onay bekleyen");
    expect(ui).toMatch(/>\s*Onayla\s*<\/Button>/);
    expect(ui).toContain("Kanalları şimdi güncelle");
    expect(ui).toContain("AI Yanıt Öner");
    expect(ui).toContain("Onayla ve Kanala Gönder");
    expect(ui).not.toContain("Örnek Müşteri Sorusu Simüle Et");
    expect(ui).toContain("Reklam Metni Paketi Oluştur");
    expect(ui).not.toContain("Örnek Kanal Siparişi Simüle Et");
    expect(ui).not.toContain("SHOW_SIMULATION_CONTROLS");
    expect(ui).toContain("Trendyol ve Hepsiburada");
    expect(ui).not.toContain("Amazon, N11");
    expect(ui).toContain("Paket senin Kariyer çalışma odana yazılır");
    expect(ui).toContain("ProductCardStudio");
    expect(ui).not.toContain('tezgahToolHref("ecommerce")');
    const studio = readFileSync(join(ROOT, "components/commerce/product-card-studio.tsx"), "utf8");
    expect(studio).toContain('"/api/tezgah/generate"');
    expect(studio).toContain('tool: "ecommerce"');
    expect(studio).toContain('action: "pool"');
    expect(studio).toContain("Havuza kaydet");
  });

  it("katalog kapalıyken plan ücreti yalnız mevcut sipariş mutabakatı için açılış tutarına düşer", async () => {
    const closedCatalog = { findActiveEntry: async () => null };
    await expect(resolveCommerceLicenseCharge(closedCatalog, "commerce-license:growth")).resolves.toMatchObject({
      amountMinor: 349_000,
      unit: "growth",
      honesty: "planned",
      legacyMonthly: false,
    });
    // Eski monthly niyeti fallback üretmez: satır yoksa eski 422/catalog kapısı korunur.
    await expect(resolveCommerceLicenseCharge(closedCatalog, "commerce-license:monthly")).resolves.toBeNull();

    const liveCatalog = {
      findActiveEntry: async () => ({
        id: "catalog_test_growth",
        moduleKey: "commerce-license",
        unitKey: "growth",
        isActive: true,
        unitType: "MINOR",
        currencyCode: "TRY",
        amountMinor: 450_000,
        minMinor: null,
        maxMinor: null,
      } as PriceCatalogEntrySnapshot),
    };
    await expect(resolveCommerceLicenseCharge(liveCatalog, "commerce-license:growth")).resolves.toMatchObject({
      amountMinor: 450_000,
      honesty: "live",
    });

    const bridge = readFileSync(join(ROOT, "lib/commerce/paytr-license-bridge.ts"), "utf8");
    expect(bridge).toContain("commerce.license.catalog_fallback");
    expect(bridge).toContain('reason: "catalog_closed"');
  });

  it("lisans şeridi üç kademeli güncel fiyatı basar; eski tekil monthly yüzeyi yok", () => {
    const amounts = commercePlanOpenAmounts();
    expect(amounts).toEqual({ starter: 149_000, growth: 349_000, scale: 749_000 });
    const ribbon = formatCommercePlanPriceRibbon(amounts);
    expect(ribbon).toBe("Başlangıç ₺1.490 • Büyüme ₺3.490 • E-Ticaret Kurumsal ₺7.490 / Ay");
    expect(ribbon).not.toContain("E-Ticaret İşletme Lisansı");
    expect(commerceLicenseActivateHref("store_1")).toBe("/magazam/store_1/lisans");
    expect(commerceLicenseActivateHref("store_1", "growth")).toBe("/magazam/store_1/lisans?plan=growth");
    expect(commerceLicenseActivateHref(null)).toBe("/magazam/yeni");
    const ui = readFileSync(join(ROOT, "components/commerce/os-cockpit.tsx"), "utf8");
    expect(ui).toContain("TRIAL_INTRO_NOTE");
    expect(ui).toContain("İlk ay fiyatını gör");
    expect(ui).toContain("Paket seç ve aktifleştir →");
    expect(ui).toContain("data-license-activate");
    expect(ui).not.toContain("149000");
    expect(ui).not.toContain("1.490");
    const band = readFileSync(join(ROOT, "lib/commerce/os-license-band.ts"), "utf8");
    expect(band).toContain("resolveCommercePlanOffer");
    expect(band).not.toContain("readCommerceMonthlyAmount");
    const offer = readFileSync(join(ROOT, "lib/commerce/plan-offer.ts"), "utf8");
    expect(offer).toContain("findActiveEntry");
    expect(offer).toContain("listPriceMinor");
    expect(band).not.toContain("149000");
    const load = readFileSync(join(ROOT, "lib/commerce/os-load.ts"), "utf8");
    expect(load).toContain("planCode: true");
    expect(load).toContain("commercePlanTitle");
  });
});

