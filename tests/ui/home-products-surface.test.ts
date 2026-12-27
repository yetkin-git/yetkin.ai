import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEN_VOICE } from "@/lib/copy/sen-voice";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

// Hero revizyonu: 8 istasyonluk tezgâh ızgarası yerine 4 ürün kartı.
// Sıra vitrin odağına göredir: Yetkin Commerce öne çıkan ana karttır.
const PRODUCT_IDS = ["commerce", "tezgah", "hibe", "yetkincv"] as const;

describe("ana sayfa dört ürün vitrini", () => {
  it("sayfa kaynağında dört ürün linkini bu sırayla basar; zincir durur", () => {
    const page = readSrc("app/(public)/page.tsx");
    const copySrc = readSrc("lib/copy/sen-voice/public.ts");
    const home = SEN_VOICE.public.home;
    const hrefs = ["/e-ticaret", "/tezgah", "/hibe", "/career#yetkincv"];

    expect(home.products.map((item) => item.id)).toEqual([...PRODUCT_IDS]);
    expect(home.products.map((item) => item.href)).toEqual(hrefs);
    expect(home.products.map((item) => item.title)).toEqual([
      "Yetkin Commerce",
      "AI Tezgâh",
      "YetkinHibe",
      "YetkinCV",
    ]);
    expect(home.productsTitle).toBe("Dört ürün, siparişten kanıta tek hesap");
    // Sayı iddiası kart sayısından türetilir: başlık ile vitrin eşleşir.
    expect(home.products).toHaveLength(4);
    expect(home.productsTitle.startsWith("Dört")).toBe(true);
    expect(home.productsKicker).toBe("Akıllı iş araçları");

    // Kaynak sırası: kimlikler `products: [` bloğunda bu sırayla geçer.
    let cursor = copySrc.indexOf("products: [");
    expect(cursor).toBeGreaterThan(-1);
    for (const id of PRODUCT_IDS) {
      const needle = `id: "${id}"`;
      const at = copySrc.indexOf(needle, cursor);
      expect(at).toBeGreaterThan(cursor);
      cursor = at + needle.length;
    }

    // Vitrin vurgusu: yalnız ilk kart (Yetkin Commerce) "Öne Çıkan" rozeti taşır.
    expect(home.productsFeaturedLabel).toBe("Öne Çıkan");
    expect(
      home.products.map((item) => ("featured" in item && item.featured === true ? item.id : null)).filter(Boolean),
    ).toEqual(["commerce"]);
    expect(page).toContain("copy.productsFeaturedLabel");
    expect(page).toContain("data-home-products-featured-badge");
    expect(page).toContain("PRODUCT_FEATURED_CARD_CLASS");
    // Kart tıklanabilirliği ve sıcak hat bozulmaz.
    expect(page).toContain("CLICKABLE_CARD_CLASS} ${PRODUCT_CARD_MOTION_CLASS} ${tone.hover}");

    expect(page).toContain("copy.products");
    expect(page).toContain("item.href");
    expect(page).toContain("data-home-products");
    expect(page).toContain("home-products-heading");
    for (const href of hrefs) {
      expect(copySrc).toContain(href);
    }
    const tasksAt = page.indexOf("data-home-tasks");
    const chainAt = page.indexOf("data-home-value-chain");
    const productsAt = page.indexOf("data-home-products");
    expect(tasksAt).toBeGreaterThan(-1);
    expect(chainAt).toBeGreaterThan(tasksAt);
    expect(productsAt).toBeGreaterThan(chainAt);

    expect(home.chain).toHaveLength(3);
    expect(home.chainTitle).toBe("Ücretsiz dene → Sonucu gör → Paket seç");
    expect(home.chain[0]).toMatchObject({ href: "/tezgah?tool=tetkik", title: "Ücretsiz dene" });
    expect(home.chain[2]).toMatchObject({ href: "/fiyatlandirma", title: "Paket seç" });
    expect(page).toContain("href={copy.primaryHref}");
    expect(page).toContain("copy.chain");
    expect(page).toContain("lg:grid-cols-3");
    expect(page).not.toContain("HomeOfferSection");
    expect(page).not.toContain("Hazırlanıyor");
    expect(home.chain.map((step) => step.title)).toEqual(["Ücretsiz dene", "Sonucu gör", "Paket seç"]);
    expect(home.title).not.toContain("İşverenlerle Buluş");
    expect(home.description).not.toContain("teklif ver");
  });

  it("dört ürün kartı tek satır ızgarada durur; sayaç ve ürün numarası diziden türer", () => {
    const page = readSrc("app/(public)/page.tsx");
    const home = SEN_VOICE.public.home;
    // Sayaç elle yazılmaz: "{copy.products.length} ürün, tek hesap" → 4.
    expect(page).toContain("{copy.products.length} ürün, tek hesap");
    expect(home.products.length).toBe(4);
    // lg: 4 sütun × 1 satır. 4 kart tam dolu tek satır kurar; yetim kart kalmaz.
    expect(page).toContain('data-home-products-grid=""');
    expect(page).toMatch(/grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-home-products-grid/);
    expect(home.products.length % 4).toBe(0);
    expect(home.products.length / 4).toBe(1);
    expect(page).toContain('Ürün {String(index + 1).padStart(2, "0")}');
    // Son kart (YetkinCV) kendi tonuna ve ikonuna sahiptir.
    expect(page).toContain("yetkincv: {");
    expect(page).toContain("BadgeCheck");
    expect(home.products.at(-1)).toMatchObject({ id: "yetkincv", href: "/career#yetkincv" });
  });

  it("ana kart Yetkin Commerce vitrinini (/e-ticaret) açar; diğer kartlar kendi kapılarına iner", () => {
    const home = SEN_VOICE.public.home;
    const commerce = home.products.find((item) => item.id === "commerce");
    expect(commerce?.title).toBe("Yetkin Commerce");
    // Kamu vitrini ham `/e-ticaret` basar; korumalı `/panel/e-ticaret` ana sayfada yok.
    expect(commerce?.href).toBe("/e-ticaret");
    expect(commerce?.body).toContain("Trendyol");
    expect(commerce?.body).toContain("Hepsiburada");
    expect(commerce?.body).toContain("Amazon TR");
    expect(commerce?.body).toContain("N11");
    expect(commerce?.body).toContain("kâr");
    const tezgah = home.products.find((item) => item.id === "tezgah");
    expect(tezgah).toMatchObject({ title: "AI Tezgâh", href: "/tezgah" });
    expect(tezgah?.body).toContain("misafir kotası");
    const hibe = home.products.find((item) => item.id === "hibe");
    expect(hibe).toMatchObject({ title: "YetkinHibe", href: "/hibe" });
    expect(hibe?.body).toContain("ücretsiz");
    expect(hibe?.body).toContain("ücretlidir");
    const yetkincv = home.products.find((item) => item.id === "yetkincv");
    expect(yetkincv).toMatchObject({ title: "YetkinCV", href: "/career#yetkincv" });
    expect(yetkincv?.body).toContain("0–100");
    expect(JSON.stringify(home.products)).not.toContain("Sektörel Dijital Dükkan");
  });

  it("ürün kartı metni fiyatsızdır; freelancer yolu yoktur", () => {
    const page = readSrc("app/(public)/page.tsx");
    const home = SEN_VOICE.public.home;
    const text = [
      home.productsKicker,
      home.productsTitle,
      ...home.products.flatMap((item) => [item.title, item.body, item.href]),
    ].join("\n");
    // Fiyat kilidi: "TL" tek başına bir para birimidir; "HTML" gibi sözcük parçaları değil.
    expect(text).not.toMatch(/(?<!\p{L})TL(?!\p{L})|₺/u);
    expect(text).not.toMatch(/\b\d+\s*TL\b/u);
    expect(home.products.map((item) => item.href).join("\n")).not.toContain("/freelancer");
    expect(page).not.toContain("/freelancer");
    expect(home.tracks.map((track) => track.href)).toEqual(["/e-ticaret", "/tezgah?tool=ecommerce", "/hibe#home-grant"]);
    expect(home.chain.some((step) => step.href === "/fiyatlandirma")).toBe(true);
    expect(home.tracks.some((track) => track.href === "/kurumsal")).toBe(false);
    const lower = text.toLocaleLowerCase("tr");
    expect(lower).not.toMatch(/(?<!\p{L})siz\p{L}*/u);
  });
});
