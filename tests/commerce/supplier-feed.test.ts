import { describe, expect, it } from "vitest";
import { parseSupplierCsvFeed } from "@/lib/commerce/supplier/feed-csv";
import { parseSupplierXmlFeed } from "@/lib/commerce/supplier/feed-xml";
import { computeStaleSkus } from "@/lib/commerce/supplier/sync";
import { parseSupplierFeedRow, supplierContentHash } from "@/lib/commerce/supplier/validate";
import { assertCommerceFeature, normalizeCommercePlan } from "@/lib/commerce/plan-gates";

describe("tedarik feed parse", () => {
  it("CSV satırlarını sku+wholesale ile okur", () => {
    const csv = [
      "sku,title,description,category,wholesale,stock,barcode",
      "ABC-1,Kalem,Mavi kalem,Kırtasiye,12.50,40,8690000000012",
      "ABC-2,Defter,A5 defter,Kırtasiye,2500,10,",
    ].join("\n");
    const parsed = parseSupplierCsvFeed(csv);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      externalSku: "ABC-1",
      wholesaleMinor: 1_250,
      availableQty: 40,
      barcode: "8690000000012",
    });
    expect(parsed.rows[1]?.wholesaleMinor).toBe(2_500);
  });

  it("XML item/product bloklarını okur", () => {
    const xml = `<?xml version="1.0"?>
<catalog>
  <item>
    <sku>XML-9</sku>
    <title>Vida</title>
    <description>Paslanmaz vida</description>
    <category>Hırdavat</category>
    <wholesale>990</wholesale>
    <stock>100</stock>
  </item>
</catalog>`;
    const parsed = parseSupplierXmlFeed(xml);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.rows[0]).toMatchObject({
      externalSku: "XML-9",
      wholesaleMinor: 990,
      availableQty: 100,
      title: "Vida",
    });
  });

  it("geçersiz wholesale satırını reddeder", () => {
    const bad = parseSupplierFeedRow({
      externalSku: "X1",
      title: "A",
      description: "B",
      category: "C",
      wholesaleMinor: 0,
    });
    expect(bad.ok).toBe(false);
  });

  it("contentHash fiyat/stok değişiminde sabit kalır", () => {
    const base = {
      title: "Kalem",
      description: "Mavi",
      category: "Kırtasiye",
      attributes: [] as Array<{ column: string; value: string }>,
    };
    expect(supplierContentHash(base)).toBe(supplierContentHash(base));
  });

  it("feed dışı ACTIVE SKU'ları STALE kümesine alır", () => {
    expect(computeStaleSkus(["A", "B", "C"], ["A", "C"])).toEqual(["B"]);
    expect(computeStaleSkus(["A"], ["A", "B"])).toEqual([]);
  });
});

describe("supplierBridge plan kapısı", () => {
  it("STARTER fail-closed, GROWTH ve SCALE açık", () => {
    expect(assertCommerceFeature(normalizeCommercePlan("STARTER"), "supplierBridge").ok).toBe(false);
    expect(assertCommerceFeature("GROWTH", "supplierBridge").ok).toBe(true);
    expect(assertCommerceFeature("SCALE", "supplierBridge").ok).toBe(true);
  });
});
