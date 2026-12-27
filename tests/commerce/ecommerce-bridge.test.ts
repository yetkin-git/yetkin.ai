import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ecommerceCardToDraftProduct, parseEcommerceCardMarkdown, poolProductInput } from "@/lib/commerce/ecommerce-bridge";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { TEZGAH_TOOLS, tezgahToolAnchorPath } from "@/lib/tezgah/catalog";

const ROOT = process.cwd();

describe("e-ticaret kartı taslak aktarımı", () => {
  it("başlık, kategori ve açıklamayı taslak gövdeye yazar", () => {
    const draft = ecommerceCardToDraftProduct({
      title: "  Pamuklu battaniye  ",
      category: " Anne ve bebek ",
      description: "  ## Ürün açıklaması\n- Yıkanabilir  ",
    });
    expect(draft.ok).toBe(true);
    if (!draft.ok) {
      return;
    }
    expect(draft.trimmed).toBe(false);
    expect(draft.body).toEqual({
      mode: "draft",
      title: "Pamuklu battaniye",
      category: "Anne ve bebek",
      description: "## Ürün açıklaması\n- Yıkanabilir",
      attributes: [],
      other: "",
      sku: null,
      onHandQty: 0,
      safetyBuffer: 0,
    });
    expect(draft.body).not.toHaveProperty("barcode");
    expect(draft.body).not.toHaveProperty("amountMinor");
  });

  it("boş alanı ve uzun başlığı reddeder; açıklamayı 4000 karakterde keser", () => {
    expect(
      ecommerceCardToDraftProduct({ title: " ", category: "Bebek", description: "Metin" }).ok,
    ).toBe(false);
    const longTitle = ecommerceCardToDraftProduct({
      title: "A".repeat(201),
      category: "Bebek",
      description: "Metin",
    });
    expect(longTitle.ok).toBe(false);
    if (!longTitle.ok) {
      expect(longTitle.error).toBe("Ürün adı en çok 200 karakter olmalıdır.");
    }
    const longCategory = ecommerceCardToDraftProduct({
      title: "Battaniye",
      category: "K".repeat(81),
      description: "Metin",
    });
    expect(longCategory.ok).toBe(false);
    const longDescription = ecommerceCardToDraftProduct({
      title: "Battaniye",
      category: "Bebek",
      description: "M".repeat(4_001),
    });
    expect(longDescription.ok).toBe(true);
    if (longDescription.ok) {
      expect(longDescription.trimmed).toBe(true);
      expect(longDescription.body.description).toHaveLength(4_000);
      expect(longDescription.body.mode).toBe("draft");
    }
  });

  it("tezgâh kartını başlık, açıklama ve SEO olarak ayırır", () => {
    const parsed = parseEcommerceCardMarkdown(
      [
        "Kategori: Anne ve Bebek > Bebek Tekstili > Battaniye",
        "## Başlık",
        "Pamuklu Bebek Battaniyesi",
        "## Ürün açıklaması",
        "- Yıkanabilir",
        "## SEO anahtar kelimeleri",
        "bebek battaniyesi, pamuk",
        "## Müşteri sorusu yanıtı",
        "Evet, makinede yıkanır.",
      ].join("\n"),
      { title: "Form adı", category: "Form" },
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.title).toBe("Pamuklu Bebek Battaniyesi");
    expect(parsed.category).toBe("Anne ve Bebek > Bebek Tekstili > Battaniye");
    expect(parsed.description).toContain("Yıkanabilir");
    expect(parsed.description).toContain("bebek battaniyesi, pamuk");
    expect(parsed.description).toContain("makinede yıkanır");
    expect(parsed.description).not.toContain("Form adı");

    const longCategory = parseEcommerceCardMarkdown("## Başlık\nBattaniye\n## Ürün açıklaması\n- İnce", {
      category: "K".repeat(90),
    });
    expect(longCategory.ok).toBe(true);
    if (longCategory.ok) {
      expect(longCategory.category).toHaveLength(80);
    }

    const fallback = parseEcommerceCardMarkdown("## Başlık\nBattaniye\n## Ürün açıklaması\n- İnce", {
      category: "Bebek",
    });
    expect(fallback.ok).toBe(true);
    if (fallback.ok) {
      expect(fallback.category).toBe("Bebek");
    }

    const general = parseEcommerceCardMarkdown("## Başlık\nBattaniye\n## Ürün açıklaması\n- İnce");
    expect(general.ok).toBe(true);
    if (general.ok) {
      expect(general.category).toBe("Genel");
    }
    expect(parseEcommerceCardMarkdown("   ").ok).toBe(false);
    expect(parseEcommerceCardMarkdown("yalnız gövde").ok).toBe(false);
  });

  it("havuz eylemi markdown kartını düz alanların önüne alır", () => {
    const fromCard = poolProductInput({
      action: "pool",
      markdown: "## Başlık\nKart başlığı\n## Ürün açıklaması\n- Madde\n## SEO anahtar kelimeleri\npamuk",
      title: "Form adı",
      category: "Form kat",
      description: "yok sayılır",
    });
    expect(fromCard).toMatchObject({
      ok: true,
      title: "Kart başlığı",
      category: "Form kat",
    });
    if (fromCard.ok) {
      expect(fromCard.description).toContain("Madde");
      expect(fromCard.description).toContain("pamuk");
      expect(fromCard.description).not.toContain("yok sayılır");
    }
    expect(
      poolProductInput({ title: "Form adı", category: "Bebek", description: "Düz açıklama" }),
    ).toEqual({
      ok: true,
      title: "Form adı",
      category: "Bebek",
      description: "Düz açıklama",
    });
  });

  it("ürün kartı çıktısındaki aktarım düğmesi havuza yazar; misafir kayda döner", () => {
    const workbench = readFileSync(join(ROOT, "components/tezgah/workbench.tsx"), "utf8");
    const transfer = readFileSync(join(ROOT, "components/tezgah/ecommerce-draft-transfer.tsx"), "utf8");
    const studio = readFileSync(join(ROOT, "components/commerce/product-card-studio.tsx"), "utf8");
    const handlers = readFileSync(join(ROOT, "lib/commerce/os-handlers.ts"), "utf8");
    expect(TEZGAH_TOOLS.find((tool) => tool.id === "ecommerce")?.blurb).toBe(
      "Trendyol, Hepsiburada, Amazon ve N11 uyumlu başlık, madde işaretli açıklama, arama kelimeleri ve soru yanıtı.",
    );
    expect(workbench).toContain("<EcommerceDraftTransfer");
    expect(workbench).toContain('active.id === "ecommerce"');
    expect(transfer).toContain("E-Ticaret Havuzuma Aktar →");
    expect(transfer).toContain("Hesap aç, kartı aktar");
    expect(transfer).toContain("{GUEST_LABEL}");
    expect(transfer).toContain('"/api/commerce/os"');
    expect(transfer).toContain('action: "pool"');
    expect(transfer).toContain('"/panel/e-ticaret?sekme=havuz"');
    expect(transfer).toContain('tezgahToolAnchorPath("ecommerce")');
    expect(buildCitizenRegisterHref(tezgahToolAnchorPath("ecommerce"))).toContain(
      encodeURIComponent("/tezgah#ecommerce"),
    );
    expect(handlers).toContain("poolProductInput");
    expect(studio).toContain('"/api/commerce/os"');
    expect(studio).toContain('action: "pool"');
    expect(studio).toContain('"/api/tezgah/generate"');
    expect(studio).toContain('tool: "ecommerce"');
    expect(studio).toContain("Havuza kaydet");
  });
});
