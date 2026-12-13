import { describe, expect, it } from "vitest";
import {
  assertSupplierCopyPublishGate,
  isSupplierCopyContent,
  rewriteSupplierCatalogCopy,
  SUPPLIER_COPY_SIMILARITY_THRESHOLD,
  supplierCopySimilarityRatio,
} from "@/lib/commerce/supplier/import-rewrite";

describe("tedarik AI özgünleştirme / kopya kapısı", () => {
  it("aynı metin ≥ %85 benzerlik → kopya", () => {
    const source = {
      title: "Ergonomik ofis koltuğu siyah",
      description: "Bel destekli ofis koltuğu. Ayarlı kolçak ve tekerlekli taban.",
      category: "Mobilya",
    };
    const ratio = supplierCopySimilarityRatio(source, source);
    expect(ratio).toBeGreaterThanOrEqual(SUPPLIER_COPY_SIMILARITY_THRESHOLD);
    expect(isSupplierCopyContent(ratio)).toBe(true);
  });

  it("özgünleştirme benzerliği eşiğin altında kalır", () => {
    const source = {
      title: "Ergonomik ofis koltuğu siyah",
      description: "Bel destekli ofis koltuğu. Ayarlı kolçak ve tekerlekli taban. Dayanıklı kumaş.",
      category: "Mobilya",
    };
    const rewritten = rewriteSupplierCatalogCopy(source);
    expect(rewritten.title.length).toBeGreaterThan(0);
    expect(rewritten.description.length).toBeGreaterThan(0);
    expect(rewritten.rewrittenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(rewritten.isCopy).toBe(false);
    expect(rewritten.similarityRatio).toBeLessThan(SUPPLIER_COPY_SIMILARITY_THRESHOLD);
  });

  it("ACTIVE yayın kapısı kopya metni 422 ile reddeder", () => {
    const supplier = {
      title: "Mavi kalem seti",
      description: "Okul için mavi tükenmez kalem seti onlu paket.",
      category: "Kırtasiye",
    };
    const denied = assertSupplierCopyPublishGate({
      nextStatus: "ACTIVE",
      previousStatus: "DRAFT",
      product: supplier,
      supplier,
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.status).toBe(422);
      expect(denied.error).toMatch(/Kopya içerik/i);
    }
  });

  it("DRAFT kayıt kopya kapısından muaftır", () => {
    const supplier = {
      title: "Mavi kalem seti",
      description: "Okul için mavi tükenmez kalem seti onlu paket.",
      category: "Kırtasiye",
    };
    const allowed = assertSupplierCopyPublishGate({
      nextStatus: "DRAFT",
      previousStatus: "DRAFT",
      product: supplier,
      supplier,
    });
    expect(allowed.ok).toBe(true);
  });

  it("özgünleştirilmiş metin ACTIVE yayınlanabilir", () => {
    const supplier = {
      title: "Mavi kalem seti",
      description: "Okul için mavi tükenmez kalem seti onlu paket. Kaymaz gövde.",
      category: "Kırtasiye",
    };
    const rewritten = rewriteSupplierCatalogCopy(supplier);
    const allowed = assertSupplierCopyPublishGate({
      nextStatus: "ACTIVE",
      previousStatus: "DRAFT",
      product: {
        title: rewritten.title,
        description: rewritten.description,
        category: rewritten.category,
      },
      supplier,
    });
    expect(allowed.ok).toBe(true);
  });
});
