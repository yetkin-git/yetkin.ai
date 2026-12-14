import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEZGAH_TOOLS } from "@/lib/tezgah/catalog";
import {
  DUKKAN_AUTOFILL_MODEL_ID,
  DUKKAN_AUTOFILL_ROLE,
  autofillDukkanFields,
  normalizeDukkanAutofillPayload,
} from "@/lib/tezgah/dukkan/autofill";
import { dukkanEcommerceHref, dukkanReklamHandoffHref } from "@/lib/tezgah/dukkan/bridges";
import {
  DUKKAN_DEFAULT_LEVEL,
  DUKKAN_FILENAME,
  DUKKAN_FREE_LEVEL_ID,
  DUKKAN_LEVELS,
  isDukkanPaidLevel,
  DUKKAN_PUBLISH_GUIDE_FILENAME,
  DUKKAN_ROBOTS_FILENAME,
  DUKKAN_SCHEMA_FILENAME,
  DUKKAN_TOOL_LABEL,
  DUKKAN_SECTORS,
  DUKKAN_STRUCTURAL_SEALS,
  DUKKAN_ZIP_FILENAME,
} from "@/lib/tezgah/dukkan/copy";
import { generateDukkanPage } from "@/lib/tezgah/dukkan/engine";
import {
  buildDukkanPack,
  inspectDukkanDelivery,
  renderDukkanHtml,
} from "@/lib/tezgah/dukkan/render";
import {
  dukkanGenerateRequestSchema,
  parseDukkanFaq,
  parseDukkanPackages,
  parseDukkanReviews,
  readDukkanDraft,
  type DukkanGenerateRequest,
} from "@/lib/tezgah/dukkan/schema";
import { resetTezgahEntitlementReadersForTests, setTezgahEntitlementReadersForTests } from "@/lib/tezgah/paid-lane";
import { crc32, readStoreZipEntries } from "@/lib/tezgah/pro/zip";
import { resetTezgahQuotaForTests } from "@/lib/tezgah/quota";
import { tetkikExtractWhatsapp } from "@/lib/tezgah/tetkik/handoff";
import { parseHomepageHtml } from "@/lib/tezgah/tetkik/parse-html";
import type { TetkikReport } from "@/lib/tezgah/tetkik/types";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

const BASE: DukkanGenerateRequest = {
  businessName: "Karaoğlu Fırın",
  sector: "restoran",
  level: "standart",
  place: "Kadıköy",
  whatsapp: "0532 111 22 33",
  services: "Taze ekmek\nPoğaça\nSimit",
  tone: "dogal",
  packages: "Sabah Paketi | Poğaça + çay | 120 TL\nÖğle Menü | Çorba + ana yemek | 280 TL",
  hours: "Hafta içi 08:00–20:00",
  faq: "Teslimat var mı? | Aynı gün mahalle içi.\nPark yeri? | Cadde üzerinde.",
  reviews: "Ayşe K. | Poğaçalar sıcacık geldi.\nMehmet T. | Sabah siparişi hep zamanında.",
};

describe("Masa 3 — dukkan istasyonu (72 → 88+)", () => {
  it("on beş sektör yapısal mühürle basılır; sahte 100/100 yoktur", async () => {
    expect(DUKKAN_SECTORS).toHaveLength(15);
    expect(DUKKAN_STRUCTURAL_SEALS.map((seal) => seal.label)).toEqual([
      "Mobil Uyumlu (Viewport)",
      "Sıfır Script / XSS Korumalı",
      "WhatsApp & Telefon Dönüşüm Hattı",
      "Semantik SEO Başlık Yapısı",
    ]);

    for (const sector of DUKKAN_SECTORS) {
      const result = await generateDukkanPage({
        actorId: `guest:dukkan-station-${sector.id}`,
        guest: true,
        request: { ...BASE, level: "basit", delivery: "download", sector: sector.id, packages: "", hours: "", faq: "" },
      });
      expect(result.ok, sector.id).toBe(true);
      if (!result.ok) {
        return;
      }
      expect(result.seals.every((seal) => seal.passed), sector.id).toBe(true);
      expect(result.html).not.toMatch(/100\s*\/\s*100|Öz-skor|ttfbMs\s*:\s*1/);
      expect(result.html).not.toMatch(/<script/i);
      expect("score" in result).toBe(false);
    }

    const renderSrc = readSrc("lib/tezgah/dukkan/render.ts");
    expect(renderSrc).not.toContain("ttfbMs: 1");
    expect(renderSrc).not.toContain("scoreHomepageHtml");
    expect(renderSrc).not.toContain("scored.score !== 100");

    const engineSrc = readSrc("lib/tezgah/dukkan/engine.ts");
    expect(engineSrc).not.toContain("score: 100");
    expect(engineSrc).toContain("seals");

    const preview = readSrc("components/tezgah/dukkan-preview.tsx");
    expect(preview).toContain("Yapısal kontrol onayları");
    expect(preview).not.toContain("Öz-skor");
    expect(preview).not.toContain("100 / 100");
  });

  it("isteğe bağlı fiyat kartı ve SSS XSS enjeksiyonunu engeller", () => {
    expect(parseDukkanPackages(BASE.packages)).toHaveLength(2);
    expect(parseDukkanFaq(BASE.faq)).toHaveLength(2);

    const poisoned: DukkanGenerateRequest = {
      ...BASE,
      packages: `<script>alert(1)</script> | <img src=x onerror=alert(1)> | 10 TL`,
      hours: `javascript:alert(1)`,
      faq: `Soru onerror=x | Cevap <script>evil</script>`,
    };
    const draft = readDukkanDraft(poisoned);
    expect(draft).not.toBeNull();
    if (!draft) {
      return;
    }
    const html = renderDukkanHtml(draft);
    expect(inspectDukkanDelivery(html).ok).toBe(true);
    expect(html).toContain("Vitrin paketleri");
    expect(html).toContain("Sık sorulanlar");
    expect(html).toContain("javascript&#58;alert(1)");
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/javascript\s*:/i);
    expect(html).not.toMatch(/<[^>]*\son[a-z0-9]+\s*=/i);
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("onerror&#61;");
    expect(html).toContain("javascript&#58;");
    expect(html).not.toContain("application/ld+json");
  });

  it("zip paketinde index.html + yayınlama rehberi vardır", () => {
    const draft = readDukkanDraft(BASE);
    expect(draft).not.toBeNull();
    if (!draft) {
      return;
    }
    const pack = buildDukkanPack(draft);
    expect(pack.zipFilename).toBe(DUKKAN_ZIP_FILENAME);
    expect(pack.html).toContain("<!DOCTYPE html>");
    expect(pack.guide).toContain(DUKKAN_PUBLISH_GUIDE_FILENAME);
    expect(pack.guide).toContain("https");
    expect(pack.zip.length).toBeGreaterThan(200);
    expect(crc32(pack.zip)).toBeTypeOf("number");
    const asText = new TextDecoder().decode(pack.zip);
    expect(asText).toContain("index.html");
    expect(asText).toContain(DUKKAN_PUBLISH_GUIDE_FILENAME);
  });

  it("reklam handoff + e-ticaret köprüsü + arşiv html indirmesi mühürlüdür", () => {
    const href = dukkanReklamHandoffHref({
      businessName: "Karaoğlu Fırın",
      sector: "restoran",
      place: "Kadıköy",
      services: ["Taze ekmek", "Poğaça", "Simit"],
    });
    expect(href).toContain("tool=reklam");
    expect(href).toContain("businessName=");
    expect(href).toContain("Karao");
    expect(href).toContain("offer=");
    expect(dukkanEcommerceHref(true)).toBe("/panel/e-ticaret?sekme=havuz");
    expect(dukkanEcommerceHref(false)).toContain("/register?next=");
    expect(dukkanEcommerceHref(false)).toContain(encodeURIComponent("/panel/e-ticaret?sekme=havuz"));

    const preview = readSrc("components/tezgah/dukkan-preview.tsx");
    expect(preview).toContain("Sitelerime Ekle ve Yayına Hazırla");
    expect(preview).toContain("/tezgah/sitelerim");
    expect(preview).toContain("data-dukkan-publish");
    expect(preview).toContain("Bu Site İçin Reklam Paketi Oluştur");
    expect(preview).toContain("E-Ticaret Mağazası Aç");
    expect(preview).toContain("data-dukkan-reklam-handoff");
    expect(preview).toContain("dukkanReklamHandoffHref");
    expect(preview).toContain("DUKKAN_FILENAME");
    expect(preview).toContain("DUKKAN_ZIP_FILENAME");
    expect(DUKKAN_FILENAME).toBe("web-site.html");
    expect(DUKKAN_ZIP_FILENAME).toBe("web-site.zip");

    const portfolio = readSrc("components/tezgah/output-portfolio.tsx");
    expect(portfolio).toContain('toolKey === "dukkan"');
    expect(portfolio).toContain(".html İndir");
    expect(portfolio).toContain("data-dukkan-archive-html");
    expect(portfolio).toContain("/api/tezgah/outputs/");

    const route = readSrc("app/api/tezgah/dukkan/generate/route.ts");
    expect(route).toContain("recordSignedTezgahOutput");
    expect(route).toContain('toolKey: "dukkan"');
    expect(route).toContain("outputContent: result.html");
    expect(route).toContain("seals");
    expect(route).toContain("zipBase64");
  });
});

function levelHtml(level: "basit" | "standart" | "kurumsal", overrides: Partial<DukkanGenerateRequest> = {}): string {
  const draft = readDukkanDraft({ ...BASE, level, ...overrides });
  expect(draft).not.toBeNull();
  if (!draft) {
    throw new Error("örnek site okunamadı");
  }
  const html = renderDukkanHtml(draft);
  expect(inspectDukkanDelivery(html, level).ok, level).toBe(true);
  return html;
}

describe("Web Site Oluşturucu — Basit / Standart / Kurumsal", () => {
  it("araç adı ve seviye sözlüğü kilitlidir; seviye adı Pro değil Kurumsal'dır", () => {
    expect(DUKKAN_TOOL_LABEL).toBe("Web Site Oluşturucu");
    expect(DUKKAN_LEVELS.map((level) => [level.id, level.label, level.summary])).toEqual([
      ["basit", "Basit", "Tek sayfa iletişim & WhatsApp vitrini"],
      ["standart", "Standart", "Paket/fiyat kartları, müşteri yorumları & SSS"],
      ["kurumsal", "Kurumsal", "Çok bölümlü kurumsal yapı, SEO meta & Schema hazır paket"],
    ]);
    // "Pro" yalnız Tezgâh'ın 30 günlük paketidir; site seviyesi etiketinde geçmez.
    expect(DUKKAN_LEVELS.some((level) => /\bpro\b/i.test(`${level.id} ${level.label}`))).toBe(false);
    expect(DUKKAN_DEFAULT_LEVEL).toBe("basit");
    const { level: _level, ...legacy } = BASE;
    void _level;
    const parsed = dukkanGenerateRequestSchema.parse(legacy);
    expect(parsed.level).toBe("basit");
    expect(parsed.delivery).toBe("preview");
    expect(dukkanGenerateRequestSchema.safeParse({ ...BASE, level: "kurumsal" }).success).toBe(true);
    // Eski istemcilerin `pro` değeri sözleşmeyi bozmaz; Kurumsal'a eşlenir.
    expect(dukkanGenerateRequestSchema.parse({ ...BASE, level: "pro" }).level).toBe("kurumsal");
    expect(dukkanGenerateRequestSchema.safeParse({ ...BASE, level: "premium" }).success).toBe(false);
  });

  it("seviye kapısı: önizleme tüm seviyelerde ücretsizdir; Standart ve Kurumsal indirme satın alma ister", () => {
    expect(DUKKAN_FREE_LEVEL_ID).toBe("basit");
    expect(DUKKAN_LEVELS.map((level) => [level.id, isDukkanPaidLevel(level.id)])).toEqual([
      ["basit", false],
      ["standart", true],
      ["kurumsal", true],
    ]);
  });

  it("Basit: tek sayfa iletişim vitrini; paket, yorum, SSS ve Schema yoktur", () => {
    const html = levelHtml("basit");
    expect(html).toContain("Hizmetler");
    expect(html).toContain("https://wa.me/905321112233");
    expect(html).toContain("tel:+905321112233");
    expect(html).toContain("yetkin.ai ile hazırlandı");
    expect(html).toContain('href="https://yetkin.ai"');
    expect(html).not.toContain("Bu doküman/çıktı yetkin.ai Tezgâhı ile üretilmiştir");
    expect(html).not.toContain("Vitrin paketleri");
    expect(html).not.toContain("Müşteri yorumları");
    expect(html).not.toContain("Sık sorulanlar");
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toContain("og:title");
    expect(html).not.toMatch(/<script/i);
  });

  it("Standart: paket kartları, müşteri yorumları ve SSS bölümleri; yorum uydurulmaz", () => {
    const html = levelHtml("standart");
    expect(html).toContain("Vitrin paketleri");
    expect(html).toContain("Sabah Paketi");
    expect(html).toContain("Müşteri yorumları");
    expect(html).toContain("Ayşe K.");
    expect(html).toContain("Sık sorulanlar");
    expect(html).not.toContain("yetkin.ai ile hazırlandı");
    expect(html).not.toContain("Bu doküman/çıktı yetkin.ai Tezgâhı ile üretilmiştir");
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toMatch(/<script/i);

    // Girdi yoksa paket ve SSS hizmet/saat/bölgeden türer; fiyat ve yorum uydurulmaz.
    const bare = levelHtml("standart", { packages: "", faq: "", reviews: "", hours: "" });
    expect(bare).toContain("Taze ekmek");
    expect(bare).toContain("Fiyat için yaz");
    expect(bare).toContain("Hizmet bölgesi: Kadıköy.");
    expect(bare).toContain("Müşteri yorumları burada yayınlanır.");
    expect(bare).toContain("Yorum yaz (WhatsApp)");
    expect(bare).not.toMatch(/\d+\s*TL/);
    expect(bare).not.toContain("Ayşe K.");
    expect(parseDukkanReviews("")).toEqual([]);
    expect(parseDukkanReviews("Ayşe | Güzel")).toEqual([{ author: "Ayşe", text: "Güzel" }]);
    expect(parseDukkanReviews("tek parça")).toBeNull();
    expect(parseDukkanReviews(Array.from({ length: 5 }, () => "Ali | Çok iyi").join("\n"))).toBeNull();
  });

  it("Kurumsal: çok bölümlü yapı, üst menü, SEO meta ve Schema (JSON-LD) bir arada gelir", () => {
    const html = levelHtml("kurumsal");
    for (const anchor of ["hakkimizda", "hizmetler", "surec", "paketler", "yorumlar", "sss", "iletisim"]) {
      expect(html, anchor).toContain(`id="${anchor}"`);
      expect(html, anchor).toContain(`href="#${anchor}"`);
    }
    expect(html).toContain("Nasıl çalışırız?");
    expect(html).toContain('<meta name="robots" content="index, follow">');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('property="og:description"');
    expect(html).toContain('name="twitter:card"');
    expect(html).toContain('<script type="application/ld+json">');
    expect(html).not.toContain("yetkin.ai ile hazırlandı");
    expect(html).not.toContain("Bu doküman/çıktı yetkin.ai Tezgâhı ile üretilmiştir");

    const parsed = parseHomepageHtml(html);
    expect(parsed.openGraph).toBe(true);
    expect(parsed.headingLevels[0]).toBe(1);
    expect(parsed.headingLevels.filter((level) => level === 1)).toHaveLength(1);
    expect(parsed.headingLevels.slice(1).every((level) => level === 2)).toBe(true);

    const block = /<script type="application\/ld\+json">([^<]*)<\/script>/.exec(html);
    expect(block).not.toBeNull();
    const schema = JSON.parse(block?.[1] ?? "{}") as { "@graph": { "@type": string }[] };
    expect(schema["@graph"].map((node) => node["@type"])).toEqual(["LocalBusiness", "FAQPage"]);
    // Betik bloğu dışında çalışan betik yoktur.
    expect(html.replace(/<script type="application\/ld\+json">[^<]*<\/script>/, "")).not.toMatch(/<script/i);
  });

  it("Kurumsal Schema bloğu enjeksiyonu taşımaz; mühür geçer", () => {
    const html = levelHtml("kurumsal", {
      businessName: `Acme </script><script>alert(1)</script>`,
      place: "javascript:alert(1)",
      faq: `Soru onerror=x | Cevap </script><script>evil()</script> javascript:alert(2)`,
      reviews: "Ali | <img src=x onerror=alert(1)>",
    });
    const stripped = html.replace(/<script type="application\/ld\+json">[^<]*<\/script>/, "");
    expect(stripped).not.toMatch(/<script/i);
    expect(html).not.toMatch(/javascript\s*:/i);
    expect(stripped).not.toMatch(/<[^>]*\son[a-z0-9]+\s*=/i);
    expect(html).not.toMatch(/<img\b/i);
  });

  it("Kurumsal zip: index.html, rehber, robots.txt ve Schema kopyası; diğer seviyelerde yalnız ikisi", () => {
    for (const level of ["basit", "standart", "kurumsal"] as const) {
      const draft = readDukkanDraft({ ...BASE, level });
      expect(draft).not.toBeNull();
      if (!draft) {
        return;
      }
      const names = readStoreZipEntries(buildDukkanPack(draft).zip).map((entry) => entry.name);
      if (level === "kurumsal") {
        expect(names).toEqual(["index.html", DUKKAN_PUBLISH_GUIDE_FILENAME, DUKKAN_ROBOTS_FILENAME, DUKKAN_SCHEMA_FILENAME]);
        const pack = buildDukkanPack(draft);
        expect(pack.guide).toContain("canonical");
        expect(pack.guide).toContain("Schema");
      } else {
        expect(names).toEqual(["index.html", DUKKAN_PUBLISH_GUIDE_FILENAME]);
      }
    }
  });

  it("motor seviyeyi geri verir; üç seviyenin mührü de geçer (ücretli seviyeler Pro penceresiyle)", async () => {
    resetTezgahQuotaForTests();
    setTezgahEntitlementReadersForTests({ proActive: async () => true });
    try {
      for (const level of ["basit", "standart", "kurumsal"] as const) {
        const result = await generateDukkanPage({
          actorId: `user-dukkan-level-${level}`,
          guest: false,
          request: dukkanGenerateRequestSchema.parse({ ...BASE, level, delivery: "download" }),
        });
        expect(result.ok, level).toBe(true);
        if (result.ok) {
          expect(result.level).toBe(level);
          expect(result.delivery).toBe("full");
          expect(result.seals.every((seal) => seal.passed)).toBe(true);
        }
      }
    } finally {
      resetTezgahEntitlementReadersForTests();
    }
    // Kurumsal seviyede Schema'sı kopmuş sayfa reddedilir.
    const draft = readDukkanDraft({ ...BASE, level: "kurumsal" });
    expect(draft).not.toBeNull();
    if (!draft) {
      return;
    }
    const noSchema = renderDukkanHtml(draft).replace(/<script type="application\/ld\+json">[^<]*<\/script>/, "");
    expect(inspectDukkanDelivery(noSchema, "kurumsal").ok).toBe(false);
    expect(inspectDukkanDelivery(noSchema, "standart").ok).toBe(true);
  });

  it("sunucu kapısı: önizleme ücretsiz, indirme ve ücretli seviye hak/kredi doğrulaması ister", () => {
    const engine = readSrc("lib/tezgah/dukkan/engine.ts");
    expect(engine).toContain("isDukkanPaidLevel");
    expect(engine).toContain("openTemplateGate");
    expect(engine).toContain("markTemplatePreview");
    expect(engine).not.toMatch(/remaining:\s*1,\s*limit:\s*1/);
    const route = readSrc("app/api/tezgah/dukkan/generate/route.ts");
    // Arşiv yalnız tam teslimatta yazılır; önizleme arşive temiz HTML sızdırmaz.
    expect(route).toContain('result.delivery === "full"');
    const gate = readSrc("lib/tezgah/template-gate.ts");
    expect(gate).toContain("consumeTezgahPaidOnlySlot");
    expect(gate).toContain("consumeTezgahQuota");
  });

  it("dukkan formunda fırın/poğaça sabit placeholder kalmaz; AI autofill ve açılır panel mühürlüdür", async () => {
    const dukkan = TEZGAH_TOOLS.find((tool) => tool.id === "dukkan");
    expect(dukkan).toBeDefined();
    for (const field of dukkan?.fields ?? []) {
      expect(field.placeholder, field.name).not.toMatch(/Karaoğlu|Poğaça|poğaça|Simit|Ayşe K\.|Mehmet T\./);
    }

    expect(DUKKAN_AUTOFILL_ROLE).toBe("LITE_STREAM");
    expect(DUKKAN_AUTOFILL_MODEL_ID).toBe("gemini-3.5-flash-lite");

    const parsed = normalizeDukkanAutofillPayload(
      [
        "```json",
        JSON.stringify({
          services: ["CNC Metal Kesim", "Toptan Sac Büküm", "Özel Kalıp İmalatı"],
          packages: [
            { name: "Numune Üretim", description: "İlk parti teknik üretim | kontrol", priceLabel: "Teklif al" },
            { name: "Seri Tedarik", description: "Aylık düzenli sevkiyat", priceLabel: "Fiyat için yaz" },
          ],
          hours: "Hafta içi 08:30–18:00, Cumartesi 09:00–13:00",
          faq: [
            { question: "Minimum sipariş adedi nedir?", answer: "Ürün grubuna göre WhatsApp üzerinden netleşir." },
            { question: "Türkiye geneline sevkiyat var mı?", answer: "Anlaşmalı ambar ve lojistik ile gönderim yapılır." },
          ],
        }),
        "```",
      ].join("\n"),
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.services.split("\n")).toHaveLength(3);
    expect(parseDukkanPackages(parsed?.packages ?? "")).toHaveLength(2);
    expect(parseDukkanFaq(parsed?.faq ?? "")).toHaveLength(2);

    let seenModel = "";
    const ok = await autofillDukkanFields(
      {
        actorId: "guest:dukkan-autofill-test",
        businessName: "Anadolu Metal",
        sector: "uretim",
        place: "OSTİM, Ankara",
      },
      {
        resolveModel: async () => "gemini-3.5-flash-lite",
        invoke: async (params) => {
          seenModel = params.model ?? "";
          return {
            text: JSON.stringify({
              services: ["CNC Lazer Kesim", "Abkant Büküm", "Kaynaklı İmalat", "Toptan Parça Tedariki"],
              packages: [
                { name: "Proje Bazlı Üretim", description: "Teknik resme göre özel imalat", priceLabel: "Teklif al" },
              ],
              hours: "Hafta içi 08:00–18:00",
              faq: [{ question: "Teklif ne kadar sürede gelir?", answer: "Aynı iş günü içinde dönüş yapılır." }],
            }),
            model: "gemini-3.5-flash-lite",
            provider: "gemini",
            usage: { promptTokens: 100, completionTokens: 120, totalTokens: 220 },
          };
        },
      },
    );
    expect(seenModel).toBe("gemini-3.5-flash-lite");
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.data.services.split("\n")).toHaveLength(4);
      expect(parseDukkanPackages(ok.data.packages)).toHaveLength(1);
      expect(parseDukkanFaq(ok.data.faq)).toHaveLength(1);
    }

    const failed = await autofillDukkanFields(
      {
        actorId: "guest:dukkan-autofill-fail",
        businessName: "Anadolu Metal",
        sector: "uretim",
        place: "OSTİM, Ankara",
      },
      {
        resolveModel: async () => "gemini-3.5-flash-lite",
        invoke: async () => null,
      },
    );
    expect(failed.ok).toBe(false);

    const workbench = readSrc("components/tezgah/workbench.tsx");
    expect(workbench).toContain('delivery: "preview"');
    expect(workbench).toContain("tetkikExtractWhatsapp");
    expect(workbench).toContain('level: "basit"');
    expect(workbench).not.toContain("services: services || current.services");
    expect(workbench).toContain("fieldTouched");
    expect(workbench).toContain("/api/tezgah/dukkan/autofill");
    expect(workbench).toContain("✨ AI ile Alanları Doldur");
    expect(workbench).toContain("Gelişmiş Vitrin Detayları (İsteğe Bağlı)");
    expect(workbench).toContain("data-dukkan-advanced-panel");
    expect(workbench).toContain("data-dukkan-field-valid");
    expect(workbench).toContain("data-dukkan-field-error");
    expect(workbench).toContain("Seçim gerekli");
    expect(workbench).toContain("✓ Geçerli");
    expect(workbench).toContain("data-dukkan-missing-summary");
    expect(workbench).toContain('scrollIntoView({ behavior: "smooth", block: "center" })');
    expect(workbench).toContain("tetkikExtractWhatsapp");
    expect(workbench).not.toContain("DUKKAN_DEFAULT_TONE_ID");
    expect(workbench).toContain("InlineSpinner");
  });

  it("tetkik metninden TR cep numarasını WhatsApp alanına çevirir", () => {
    const report = {
      narrative: "Sipariş için 0532 111 22 33 yazın.",
      pageSnippet: {
        title: "",
        metaDescription: "",
        h1: "",
        ctaTexts: [],
        canonical: "",
        ogTitle: "",
      },
      checks: [],
      opportunities: [],
    } as unknown as TetkikReport;
    expect(tetkikExtractWhatsapp(report)).toBe("05321112233");
    expect(tetkikExtractWhatsapp({ ...report, narrative: "sabit hat 0212 111 22 33" })).toBeNull();
  });
});
