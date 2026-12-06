import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { tezgahToolHref } from "@/lib/tezgah/catalog";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

const BENCH_TOOLS = ["ecommerce", "proposal", "tetkik", "dukkan", "pazaryeri", "reklam", "grant"] as const;

describe("ana sayfa yedili tezgâh vitrini", () => {
  it("sayfa kaynağında yedi araç linkini bu sırayla basar; zincir durur", () => {
    const page = readSrc("app/(public)/page.tsx");
    const copySrc = readSrc("lib/copy/sen-voice/public.ts");
    const home = SEN_VOICE.public.home;
    // CRO (P0): hibe aracı korumalı `/hibe` duvarına değil, ana sayfadaki ücretsiz
    // uygunluk testine (`#home-grant`) iner. Kayıt dosya aşamasında istenir.
    const hrefs = BENCH_TOOLS.map((id) => (id === "grant" ? "#home-grant" : tezgahToolHref(id)));

    expect(home.bench.map((item) => item.id)).toEqual([...BENCH_TOOLS]);
    expect(home.bench.map((item) => item.href)).toEqual(hrefs);
    expect(home.bench.map((item) => item.title)).toEqual([
      "E-Ticaret Ürün Kartı",
      "Müşteri Teklif Yazıcı",
      "Web Site Analizi",
      "Sektörel Dijital Dükkan",
      "Pazaryeri Ürün Listesi",
      "Reklam Metni Paketi",
      "Hibe ön uygunluk taraması",
    ]);
    expect(home.benchTitle).toBe("Yedi iş aracı, bugün kullanıma hazır");
    // Sayı iddiası kart sayısından türetilir: başlık ile vitrin eşleşir.
    expect(home.bench).toHaveLength(7);
    expect(home.benchTitle.startsWith("Yedi")).toBe(true);
    expect(home.benchKicker).toBe("Tezgâh araçları");

    let cursor = copySrc.indexOf("bench:");
    expect(cursor).toBeGreaterThan(-1);
    for (const href of hrefs.slice(1)) {
      const at = copySrc.indexOf(href, cursor);
      expect(at).toBeGreaterThan(cursor);
      cursor = at + href.length;
    }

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

    expect(home.chain).toHaveLength(5);
    expect(home.chainTitle).toBe("Üret → Sat → Finanse et → Kanıtla → Ekibini Kur");
    expect(home.chain[0]).toMatchObject({ href: home.primaryHref, title: "Üret" });
    expect(page).toContain("href={copy.primaryHref}");
    expect(page).toContain("copy.chain");
    expect(page).not.toContain("HomeOfferSection");
    expect(page).not.toContain("Hazırlanıyor");
    expect(home.chain.map((step) => step.title)).toEqual(["Üret", "Sat", "Finanse et", "Kanıtla", "Ekibini Kur"]);
    expect(home.title).not.toContain("İşverenlerle Buluş");
    expect(home.description).not.toContain("teklif ver");
  });

  it("tezgâh araç metni fiyatsızdır; freelancer yolu yoktur", () => {
    const page = readSrc("app/(public)/page.tsx");
    const home = SEN_VOICE.public.home;
    const text = [home.benchKicker, home.benchTitle, ...home.bench.flatMap((item) => [item.title, item.body, item.href])].join(
      "\n",
    );
    expect(text).not.toMatch(/TL|₺/u);
    expect(text).not.toMatch(/\b\d+\s*TL\b/u);
    expect(home.bench.map((item) => item.href).join("\n")).not.toContain("/freelancer");
    expect(home.bench.map((item) => item.href).join("\n")).not.toContain("/career");
    expect(page).not.toContain("/freelancer");
    expect(home.tracks.map((track) => track.href)).toEqual([home.primaryHref, "/e-ticaret", "/hibe#home-grant", "/kurumsal"]);
    expect(home.chain.some((step) => step.href === "/career#yetkincv")).toBe(true);
    const lower = text.toLocaleLowerCase("tr");
    expect(lower).not.toMatch(/(?<!\p{L})siz\p{L}*/u);
  });
});
