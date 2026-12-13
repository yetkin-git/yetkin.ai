import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { tezgahToolHref } from "@/lib/tezgah/catalog";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

// Vitrin odağı: Web Site Analizi 1., Web Site Oluşturucu 2. istasyon; diğerleri devamında.
const BENCH_TOOLS = ["tetkik", "dukkan", "ecommerce", "proposal", "pazaryeri", "reklam", "grant", "mobil"] as const;

describe("ana sayfa sekizli tezgâh vitrini", () => {
  it("sayfa kaynağında sekiz araç linkini bu sırayla basar; zincir durur", () => {
    const page = readSrc("app/(public)/page.tsx");
    const copySrc = readSrc("lib/copy/sen-voice/public.ts");
    const home = SEN_VOICE.public.home;
    // CRO (P0): hibe aracı korumalı `/hibe` duvarına değil, ana sayfadaki ücretsiz
    // uygunluk testine (`#home-grant`) iner. Kayıt dosya aşamasında istenir.
    const hrefs = BENCH_TOOLS.map((id) => (id === "grant" ? "#home-grant" : tezgahToolHref(id)));

    expect(home.bench.map((item) => item.id)).toEqual([...BENCH_TOOLS]);
    expect(home.bench.map((item) => item.href)).toEqual(hrefs);
    expect(home.bench.map((item) => item.title)).toEqual([
      "Web Site Analizi",
      "Web Site Oluşturucu",
      "E-Ticaret Ürün Kartı",
      "Müşteri Teklif Yazıcı",
      "Pazaryeri Ürün Listesi",
      "Reklam Metni Paketi",
      "Hibe ön uygunluk taraması",
      "Mobil Vitrin (PWA) Oluşturucu",
    ]);
    expect(home.benchTitle).toBe("Sekiz iş aracı, bugün kullanıma hazır");
    // Sayı iddiası kart sayısından türetilir: başlık ile vitrin eşleşir.
    expect(home.bench).toHaveLength(8);
    expect(home.benchTitle.startsWith("Sekiz")).toBe(true);
    expect(home.benchKicker).toBe("Tezgâh araçları");

    // Kaynak sırası: kimlikler `bench:` bloğunda bu sırayla geçer.
    let cursor = copySrc.indexOf("bench: [");
    expect(cursor).toBeGreaterThan(-1);
    for (const id of BENCH_TOOLS) {
      const needle = `id: "${id}"`;
      const at = copySrc.indexOf(needle, cursor);
      expect(at).toBeGreaterThan(cursor);
      cursor = at + needle.length;
    }

    // Vitrin vurgusu: yalnız ilk iki istasyon "Öne Çıkan" rozeti taşır.
    expect(home.benchFeaturedLabel).toBe("Öne Çıkan");
    expect(
      home.bench.map((item) => ("featured" in item && item.featured === true ? item.id : null)).filter(Boolean),
    ).toEqual(["tetkik", "dukkan"]);
    expect(page).toContain("copy.benchFeaturedLabel");
    expect(page).toContain("data-home-bench-featured-badge");
    expect(page).toContain("BENCH_FEATURED_CARD_CLASS");
    // Kart tıklanabilirliği ve sıcak hat bozulmaz.
    expect(page).toContain("CLICKABLE_CARD_CLASS} ${BENCH_CARD_MOTION_CLASS} ${tone.hover}");

    expect(page).toContain("copy.bench");
    expect(page).toContain("item.href");
    expect(page).toContain("data-home-bench");
    expect(page).toContain("home-bench-heading");
    for (const href of hrefs) {
      expect(copySrc).toContain(href);
    }
    // Korumalı hedef ham basılmaz: hibe çapaya iner. E-ticaret kamu vitrinidir; ham adresle açılır.
    expect(home.bench.map((item) => item.href)).not.toContain("/hibe");
    const tasksAt = page.indexOf("data-home-tasks");
    const chainAt = page.indexOf("data-home-value-chain");
    const benchAt = page.indexOf("data-home-bench");
    expect(tasksAt).toBeGreaterThan(-1);
    expect(chainAt).toBeGreaterThan(tasksAt);
    expect(benchAt).toBeGreaterThan(chainAt);

    expect(home.chain).toHaveLength(3);
    expect(home.chainTitle).toBe("Ücretsiz dene → Sonucu gör → Paket seç");
    expect(home.chain[0]).toMatchObject({ href: home.primaryHref, title: "Ücretsiz dene" });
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

  it("sekiz istasyon 4×2 simetrik ızgarada durur; sayaç ve istasyon numarası diziden türer", () => {
    const page = readSrc("app/(public)/page.tsx");
    const home = SEN_VOICE.public.home;
    // Sayaç elle yazılmaz: "{copy.bench.length} aktif üretim istasyonu" → 8.
    expect(page).toContain("{copy.bench.length} aktif üretim istasyonu");
    expect(home.bench.length).toBe(8);
    // lg: 4 sütun × 2 satır. 8 kart tam iki dolu satır kurar; yetim kart kalmaz.
    expect(page).toContain('data-home-bench-grid=""');
    expect(page).toMatch(/grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-home-bench-grid/);
    expect(home.bench.length % 4).toBe(0);
    expect(home.bench.length / 4).toBe(2);
    expect(page).toContain('İstasyon {String(index + 1).padStart(2, "0")}');
    // 8. istasyon (Mobil Vitrin) kendi tonuna ve ikonuna sahiptir.
    expect(page).toContain("mobil: {");
    expect(page).toContain("Smartphone");
    expect(home.bench.at(-1)).toMatchObject({ id: "mobil", href: "/tezgah?tool=mobil" });
  });

  it("vitrin kartı web site oluşturucuyu net anlatır; adres parametresi geriye dönük `dukkan` kalır", () => {
    const home = SEN_VOICE.public.home;
    const card = home.bench.find((item) => item.id === "dukkan");
    expect(card?.title).toBe("Web Site Oluşturucu");
    expect(card?.href).toBe("/tezgah?tool=dukkan");
    expect(card?.body).toContain("Tek tıkla");
    expect(card?.body).toContain("kurumsal veya vitrin");
    expect(card?.body).toContain("Basit önizleme ücretsiz");
    expect(card?.body).toContain("indirme hak veya kredi");
    for (const level of ["Basit", "Standart", "Kurumsal"]) {
      expect(card?.body).toContain(level);
    }
    // "Pro" yalnız Tezgâh paketidir; site seviyesi adı değildir.
    expect(card?.body).not.toMatch(/\bPro\b/);
    const mobil = home.bench.find((item) => item.id === "mobil");
    expect(mobil?.body).toContain("ana ekrana eklenebilir");
    expect(mobil?.body).toContain("WhatsApp");
    expect(mobil?.body).toContain("ZIP");
    expect(JSON.stringify(home)).not.toContain("Sektörel Dijital Dükkan");
  });

  it("tezgâh araç metni fiyatsızdır; freelancer yolu yoktur", () => {
    const page = readSrc("app/(public)/page.tsx");
    const home = SEN_VOICE.public.home;
    const text = [home.benchKicker, home.benchTitle, ...home.bench.flatMap((item) => [item.title, item.body, item.href])].join(
      "\n",
    );
    // Fiyat kilidi: "TL" tek başına bir para birimidir; "HTML" gibi sözcük parçaları değil.
    expect(text).not.toMatch(/(?<!\p{L})TL(?!\p{L})|₺/u);
    expect(text).not.toMatch(/\b\d+\s*TL\b/u);
    expect(home.bench.map((item) => item.href).join("\n")).not.toContain("/freelancer");
    expect(home.bench.map((item) => item.href).join("\n")).not.toContain("/career");
    expect(page).not.toContain("/freelancer");
    expect(home.tracks.map((track) => track.href)).toEqual([home.productDescriptionHref, "/e-ticaret", "/hibe#home-grant", "/kurumsal"]);
    expect(home.chain.some((step) => step.href === "/fiyatlandirma")).toBe(true);
    expect(home.tracks.some((track) => track.href === "/kurumsal")).toBe(true);
    const lower = text.toLocaleLowerCase("tr");
    expect(lower).not.toMatch(/(?<!\p{L})siz\p{L}*/u);
  });
});
