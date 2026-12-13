import { describe, expect, it } from "vitest";
import {
  ecommercePazaryeriHref,
  ecommerceReklamHref,
  ecommerceStudioPhotoHref,
} from "@/lib/tezgah/ecommerce/bridges";
import { buildEcommerceCsv, ECOMMERCE_CSV_COLUMNS, parseEcommerceMarkdown } from "@/lib/tezgah/ecommerce/csv";
import { buildTetkikCsv, TETKIK_CSV_COLUMNS, tetkikCsvFileName } from "@/lib/tezgah/tetkik/csv";
import type { TetkikReport } from "@/lib/tezgah/tetkik/types";
import * as feedbackRoute from "@/app/api/tezgah/feedback/route";

describe("Tezgâh E-Ticaret CSV dışa aktarımı", () => {
  it("UTF-8 BOM, kategori ve müşteri soru-cevap sütunlarıyla ürün kartını CSV üretir", () => {
    const markdown = [
      "Kategori: Aksesuar > Cüzdan > Deri Cüzdan",
      "## Başlık",
      "El Yapımı Hakiki Deri Cüzdan - Kahverengi",
      "",
      "## Ürün açıklaması",
      "- %100 hakiki dana derisinden üretilmiştir.",
      "- 8 kart bölmesi ve 2 nakit gözü bulunur.",
      "",
      "## SEO anahtar kelimeleri",
      "deri cüzdan, el yapımı cüzdan, erkek cüzdan, kahverengi cüzdan",
      "",
      "## Müşteri sorusu yanıtı",
      "Hediye kutusunda gönderilir mi? Evet, kutusunda gider.",
    ].join("\n");

    const parsed = parseEcommerceMarkdown({ markdown, productName: "Deri Cüzdan" });
    expect(parsed.sku).toBe("YTK-EL-YAPIMI-HAKIKI-DERI-CU");
    expect(parsed.title).toBe("El Yapımı Hakiki Deri Cüzdan - Kahverengi");
    expect(parsed.tags).toContain("deri cüzdan");
    expect(parsed.category).toBe("Aksesuar > Cüzdan > Deri Cüzdan");
    expect(parsed.faq).toContain("Hediye kutusunda gönderilir mi");

    const csv = buildEcommerceCsv({ markdown, productName: "Deri Cüzdan" });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const headerLine = csv.slice(1).split("\n")[0];
    expect(headerLine).toBe(ECOMMERCE_CSV_COLUMNS.join(","));
    expect(ECOMMERCE_CSV_COLUMNS).toContain("Kategori");
    expect(ECOMMERCE_CSV_COLUMNS).toContain("Müşteri Soru-Cevap");
    expect(csv).toContain("El Yapımı Hakiki Deri Cüzdan - Kahverengi");
    expect(csv).toContain("deri cüzdan, el yapımı cüzdan");
    expect(csv).toContain("Aksesuar > Cüzdan > Deri Cüzdan");
    expect(csv).toContain("Hediye kutusunda gönderilir mi");
  });

  it("formül enjeksiyonu karakterlerini tek tırnak ile korur", () => {
    const markdown = [
      "## Başlık",
      "=HYPERLINK(\"http://evil.test\")",
      "## Ürün açıklaması",
      "+100 TL indirimli",
      "## SEO anahtar kelimeleri",
      "@etiket",
    ].join("\n");

    const csv = buildEcommerceCsv({ markdown });
    expect(csv).toContain("\"'=HYPERLINK");
    expect(csv).toContain("'+100 TL indirimli");
    expect(csv).toContain("'@etiket");
  });

  it("form kategori yedeğini ve soru-cevap formül kalkanını korur", () => {
    const markdown = [
      "## Başlık",
      "Battaniye",
      "## Ürün açıklaması",
      "Pamuk",
      "## Müşteri sorusu yanıtı",
      "=CMD()",
    ].join("\n");
    const parsed = parseEcommerceMarkdown({ markdown, category: "Anne ve bebek" });
    expect(parsed.category).toBe("Anne ve bebek");
    expect(parsed.faq).toBe("=CMD()");
    expect(buildEcommerceCsv({ markdown, category: "Anne ve bebek" })).toContain("'=CMD()");
  });

  it("komşu tezgâh köprüleri ürün adı ve özellikleri query ile taşır", () => {
    const studio = ecommerceStudioPhotoHref({
      productName: "Pamuklu bebek battaniyesi",
      features: "100×100 cm, yıkanabilir pamuk",
    });
    expect(studio).toContain("tool=studio-photo");
    expect(studio).toContain("productName=");
    expect(studio).toContain("features=");
    const ads = ecommerceReklamHref({
      productName: "Pamuklu bebek battaniyesi",
      features: "100×100 cm, yıkanabilir pamuk",
    });
    expect(ads).toContain("tool=reklam");
    expect(ads).toContain("businessName=");
    expect(ads).toContain("offer=");
    expect(ads).toContain("aim=ecommerce");
    const catalog = ecommercePazaryeriHref({
      productName: "Pamuklu bebek battaniyesi",
      features: "100×100 cm, yıkanabilir pamuk",
      category: "Anne ve bebek",
      brand: "SoftHome",
      market: "trendyol",
    });
    expect(catalog).toContain("tool=pazaryeri");
    expect(catalog).toContain("market=trendyol");
    const products = new URL(String(catalog), "https://yetkin.ai").searchParams.get("products") ?? "";
    expect(products).toContain("Pamuklu bebek battaniyesi");
    expect(products).toContain("Kategori: Anne ve bebek");
    expect(products).toContain("Olcu:");
  });
});

describe("Tezgâh Web Site Analizi (Tetkik) CSV dışa aktarımı", () => {
  const sampleReport: TetkikReport = {
    tool: "tetkik",
    score: 72,
    maxScore: 100,
    disclaimer: "Ölçüm ana sayfanın ilk HTML’idir.",
    measuredAt: "2026-12-11T09:00:00.000Z",
    url: "https://ornekfirma.com.tr",
    businessName: "Örnek Firma A.Ş.",
    freelancerName: "Yetkin",
    agencyName: null,
    pageTitle: "Örnek Firma",
    ttfbMs: 320,
    htmlBytes: 42_000,
    checks: [
      {
        id: "title",
        label: "Başlık",
        earned: 8,
        weight: 8,
        passed: true,
        detail: "Başlık uzunluğu ideal.",
        opportunity: "Başlık eksik.",
      },
      {
        id: "whatsappOrPhone",
        label: "WhatsApp veya telefon",
        earned: 0,
        weight: 14,
        passed: false,
        detail: "İletişim bağlantısı bulunamadı.",
        opportunity: "WhatsApp veya telefon ekleyin.",
      },
    ],
    opportunities: ["WhatsApp veya telefon ekleyin."],
    action: { stage: "ads", title: "Dönüşüm", body: "WhatsApp ekleyin." },
    techSeo: [
      {
        id: "robotsTxt",
        label: "robots.txt",
        status: "found",
        detail: "robots.txt erişilebilir.",
      },
    ],
    narrative: "",
  };

  it("UTF-8 BOM, 5 sütun ve Geçti/Kaldı satırları üretir", () => {
    const csv = buildTetkikCsv(sampleReport);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\n");
    expect(lines[0]).toBe(TETKIK_CSV_COLUMNS.join(","));
    expect(lines[1]).toContain("Başlık,SEO,Geçti,8/8,Başlık uzunluğu ideal.");
    expect(lines[2]).toContain("WhatsApp veya telefon,Dönüşüm,Kaldı,0/14,WhatsApp veya telefon ekleyin.");
    expect(lines[3]).toContain("robots.txt,Teknik SEO,Geçti,—,robots.txt erişilebilir.");
    expect(tetkikCsvFileName(sampleReport)).toBe("web-site-analizi-ornek-firma-a-s.csv");
  });
});

describe("POST /api/tezgah/feedback", () => {
  it("public auth beyanına sahiptir ve geçerli geri bildirimi 200 ile kaydeder", async () => {
    expect(feedbackRoute.auth).toBe("public");

    const okRes = await feedbackRoute.POST(
      new Request("https://yetkin.ai/api/tezgah/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "ecommerce",
          rating: "needs_work",
          note: "Daha kısa başlık önerisi faydalı olur.",
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { ok?: boolean; data?: { recorded?: boolean } };
    expect(okJson.ok).toBe(true);
    expect(okJson.data?.recorded).toBe(true);

    const badRes = await feedbackRoute.POST(
      new Request("https://yetkin.ai/api/tezgah/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "ecommerce", rating: "invalid" }),
      }),
    );
    expect(badRes.status).toBe(400);
  });
});
