import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildHomeProofLines,
  HOME_PROOF_MIN_COUNT,
  isPublishableProofCount,
  type HomeSocialProof,
} from "@/lib/pricing/home-social-proof";
import { TALENT_DIRECTORY_K_MIN } from "@/lib/career/k-anonymity";
import { PUBLIC_GRANT_PROGRAM_LIST } from "@/lib/copy/grant-programs";
import {
  PILOT_BODY,
  PILOT_CONTACT_HREF,
  PILOT_CONTACT_MESSAGE,
  PILOT_CONTACT_SUBJECT,
  PILOT_WHATSAPP_HREF,
  PILOT_WHATSAPP_MESSAGE,
} from "@/lib/copy/pilot-program";
import { HOME_PROOF_FALLBACK_LINES } from "@/lib/pricing/home-trust-badges";
import { PRICING_PURCHASE_FAQ } from "@/lib/pricing/pricing-faq";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

const ZERO: HomeSocialProof = {
  verifiedSeals: 0,
  publicCards: 0,
  documents: 0,
  verifiedExperts: 0,
};

describe("ana sayfa sosyal kanıt — sahte veri yasağı", () => {
  it("tüm sayaçlar sıfırken kanıt satırı üretmez; güven şeridi yine basılır (D5)", () => {
    expect(buildHomeProofLines(ZERO)).toEqual([]);
    // D5: sosyal kanıt yokken boşluk kalmaz — sabit güven rozetleri her zaman basılır.
    const strip = readSrc("components/public/home-social-proof-strip.tsx");
    expect(strip).toContain("data-home-trust-strip");
    expect(strip).toContain("HOME_TRUST_BADGES");
    expect(strip).toContain("data-home-social-proof");
    expect(strip).toContain("lines.length > 0");
    expect(strip).not.toContain("return null");
  });

  it("eşik altı yedek şerit kurucu pilot mesajı taşır; kıtlık ve genel ürün tekrarı yok", () => {
    expect(HOME_PROOF_FALLBACK_LINES.map((line) => line.id)).toEqual(["founder", "contact"]);
    expect(HOME_PROOF_FALLBACK_LINES.map((line) => `${line.label} ${line.hint}`).join("\n")).not.toMatch(
      /Trendyol|Hepsiburada|PayTR|Yerli|kontenjan/,
    );
    const strip = readSrc("components/public/home-social-proof-strip.tsx");
    expect(strip).toContain("Kurucu pilot programı · Doğrudan destek");
    expect(strip).not.toContain("Doğrulanabilir ürün gerçekleri");
    expect(readSrc("lib/pricing/home-trust-badges.ts")).not.toContain("pazaryeri diliyle");
  });

  it("eşiğin altındaki sayaç yayımlanmaz; eşik aşılınca satır çıkar", () => {
    expect(HOME_PROOF_MIN_COUNT).toBeGreaterThan(0);
    expect(isPublishableProofCount(0)).toBe(false);
    expect(isPublishableProofCount(1)).toBe(false);
    expect(isPublishableProofCount(HOME_PROOF_MIN_COUNT - 1)).toBe(false);
    expect(isPublishableProofCount(HOME_PROOF_MIN_COUNT)).toBe(true);
    expect(isPublishableProofCount(3.5)).toBe(false);

    const tiny = buildHomeProofLines({ ...ZERO, documents: 1 });
    expect(tiny).toEqual([]);
    const enough = buildHomeProofLines({ ...ZERO, documents: 42 });
    expect(enough).toHaveLength(1);
    expect(enough[0]?.id).toBe("documents");
    // Sayı tr-TR biçiminde basılır; uydurma metin yok.
    expect(enough[0]?.label).toContain("42");
    expect(enough[0]?.label).toContain("belge");
  });

  it("uzman sayacı k-anonimlik eşiği ile ürün tabanının büyüğünü arar", () => {
    const belowK = buildHomeProofLines({ ...ZERO, verifiedExperts: TALENT_DIRECTORY_K_MIN - 1 });
    expect(belowK.some((line) => line.id === "experts")).toBe(false);
    const atThreshold = buildHomeProofLines({
      ...ZERO,
      verifiedExperts: Math.max(TALENT_DIRECTORY_K_MIN, HOME_PROOF_MIN_COUNT),
    });
    expect(atThreshold.some((line) => line.id === "experts")).toBe(true);
  });

  it("binlik ayırıcı tr-TR biçimindedir", () => {
    const lines = buildHomeProofLines({ ...ZERO, verifiedSeals: 1234 });
    expect(lines[0]?.label).toContain("1.234");
  });

  it("sayaçlar DB'den okunur; DB yoksa sıfır döner (uydurma yok)", () => {
    const source = readSrc("lib/pricing/home-social-proof.ts");
    expect(source).toContain('import "server-only"');
    expect(source).toContain("yetkinCvSeal.count");
    expect(source).toContain("tezgahOutput.count");
    expect(source).toContain("DATABASE_URL");
    expect(source).toContain("catch {");
    // Kişisel veri seçilmez; yalnız sayım.
    expect(source).not.toContain("user:");
    expect(source).not.toContain("displayName");
    expect(source).not.toContain("email");
    // Uydurma referans/yorum metni yok.
    for (const fake of ["testimonial", "trustpilot", "logo duvarı"]) {
      expect(source.toLowerCase()).not.toContain(fake);
    }
  });

  it("ana sayfa şeridi gerçek yükleyiciye bağlar", () => {
    const page = readSrc("app/(public)/page.tsx");
    expect(page).toContain("HomeSocialProofStrip");
    expect(page).toContain("loadHomeSocialProof");
    expect(page).toContain("buildHomeProofLines");
    expect(page).toContain("<Suspense");
    expect(page).toContain("async function HomeSocialProofSlot");
  });
});

describe("fiyatlandırma karşılaştırma matrisi", () => {
  it("semantik tablo basar: caption + thead + tbody ve dört özellik satırı", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(page).toContain("data-pricing-compare");
    expect(page).toContain("relative mt-4 overflow-x-auto");
    expect(page).toContain("<table");
    expect(page).toContain("<caption");
    expect(page).toContain("<thead");
    expect(page).toContain("<tbody");
    expect(page).toContain("scope=\"col\"");
    expect(page).toContain("scope=\"row\"");
    for (const feature of [
      "Üretim hakkı",
      "DOCX / ZIP İndirme",
      "Pazaryeri Entegrasyonu",
      "Hibe Dosyası",
      "YetkinCV Pasaportu",
      "Web Site Analizi (tetkik)",
      "Canlı site yayını",
      "Öncelikli Destek",
    ]) {
      expect(page, feature).toContain(feature);
    }
    // Sütunlar paket kimlikleriyle hizalı.
    for (const column of ["Ücretsiz", "Tezgâh Pro", "E-Ticaret", "Hibe Dosyası", "YetkinCV", "Aday Eleme"]) {
      expect(page, column).toContain(column);
    }
  });

  it("kota satırı gerçek misafir limitini koddan okur", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    const quota = readSrc("lib/copy/free-quota.ts");
    expect(page).toContain("FREE_QUOTA_PUBLIC_LINE");
    expect(quota).toContain("TEZGAH_GUEST_DAILY_LIMIT");
    expect(quota).toContain("TEZGAH_FREE_MONTHLY_CREDITS");
    expect(quota).toContain("from \"@/lib/tezgah/catalog\"");
  });

  it("fiyat kartında ürün karşılığı olmayan satır kalmadı", () => {
    const vitrine = readSrc("lib/pricing/public-vitrine.ts");
    expect(vitrine).not.toContain("Seviye Testi");
    expect(vitrine).toContain("YetkinCV & Yetkinlik Pasaportu");
  });

  it("Faz 2B-2: kamu vitrini katalog satırlarını tek batch sorguda okur", () => {
    const vitrine = readSrc("lib/pricing/public-vitrine.ts");
    const store = readSrc("lib/kernel/pricing/prisma-catalog-store.ts");
    expect(vitrine).toContain("listActiveEntriesByKeys(PUBLIC_VITRINE_CATALOG_KEYS)");
    expect(vitrine).toContain("readTezgahPackAmount(catalogAmount)");
    expect(vitrine).toContain("resolveHibeDossierPrice(catalogAmount)");
    expect(vitrine).toContain("loadKurumsalOfferPricesUncached(batchedCatalog)");
    expect(vitrine).not.toContain("catalog.findActiveEntry(");
    expect(vitrine).not.toContain("await Promise.all([");
    expect(store).toContain("async listActiveEntriesByKeys");
    expect(store).toContain("findMany({");
  });

  it("satın alma kararı kartın üstünde: kota, deneme, hibe ayrımı ve erişim", () => {
    const vitrine = readSrc("lib/pricing/public-vitrine.ts");
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(vitrine).toContain("FREE_QUOTA_PUBLIC_LINE");
    expect(readSrc("lib/copy/free-quota.ts")).toContain("TEZGAH_GUEST_DAILY_LIMIT");
    expect(vitrine).toContain("Kayıt olmadan Tezgâh ve ön taramalar açık.");
    expect(vitrine).toContain("Örnek: 200 ürün kartı, 150 teklif ve 150 reklam metni.");
    expect(vitrine).toContain("Otomatik yenileme yok.");
    expect(vitrine).toContain("İptal adımı gerekmez.");
    expect(vitrine).toContain("TRIAL_VERIFY_LINE");
    expect(vitrine).toContain("trialRenewalLine");
    expect(vitrine).toContain("Uygunluk taraması ücretsiz.");
    expect(vitrine).toContain("Tam proje dosyası tek seferlik");
    expect(vitrine).toContain("ilan hakkın aynı gün açılır");
    expect(vitrine).toContain("grantAgency");
    expect(vitrine).toContain("readHibeCatalogAmount");
    expect(vitrine).toContain("loadKurumsalOfferPricesUncached");
    expect(vitrine).not.toContain("loadKurumsalOfferPrices()");
    expect(readSrc("lib/sales/kurumsal-offers.ts")).toContain("export async function loadKurumsalOfferPricesUncached");
    expect(vitrine).not.toContain("Ajans lisansı: 10 mağaza");
    expect(vitrine).not.toContain("Talebinizi");
    expect(vitrine).not.toContain("self-servis talep");
    expect(page).toContain("data-pricing-decision");
    expect(page).toContain("data-vitrine-trial-headline");
  });

  it("Faz 5: commerce kartında taban yenileme cümlesi tekrarlanmaz; karar rehberi anchor'ları vardır", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(page).not.toContain("TRIAL_RENEWAL_FLOOR_LINE");
    expect(page).not.toContain("data-pricing-renewal-floor");
    expect(page).toContain("item.trial?.renewalLabel ?? item.statusLabel");
    expect(page).toContain("data-pricing-decision-guide");
    for (const label of [
      "Pazaryerlerimi yönetmek istiyorum",
      "İçerik veya site üretmek istiyorum",
      "Hibe / destek dosyası lazım",
      "Aday veya ekip değerlendiriyorum",
    ]) {
      expect(page, label).toContain(label);
    }
    for (const anchor of ["pricing-commerce", "pricing-tezgah", "pricing-hibe", "pricing-kurumsal"]) {
      expect(page, anchor).toContain(`#${anchor}`);
      expect(page, anchor).toContain(`id="${anchor}"`);
    }
    expect(page).toContain("Başlangıç 1 pazaryeri içindir.");
    expect(page).toContain("Büyüme ve üzerindedir.");
  });

  it("Faz 2: kurumsal vitrin anchor'ı var olan paket bölümüne iner", () => {
    const vitrine = readSrc("lib/pricing/public-vitrine.ts");
    const kurumsal = readSrc("app/(public)/kurumsal/page.tsx");
    expect(vitrine).toContain('"/kurumsal#kurumsal-paketler"');
    expect(vitrine).not.toContain('"/kurumsal#kurumsal-paket"');
    expect(kurumsal).toContain('id="kurumsal-paketler"');
    expect(kurumsal).not.toContain('id="kurumsal-paket"');
  });

  it("Faz 2: pilot CTA'ları yapılandırılmış iletişim ve WhatsApp başlangıcı taşır", () => {
    expect(PILOT_CONTACT_HREF).toBe("/iletisim?konu=pilot");
    expect(PILOT_CONTACT_SUBJECT).toBe("PILOT | Erken Erişim Pilot Başvurusu");
    const whatsapp = new URL(PILOT_WHATSAPP_HREF);
    expect(whatsapp.origin).toBe("https://wa.me");
    expect(whatsapp.pathname).toBe("/905516751674");
    expect(whatsapp.searchParams.get("text")).toBe(PILOT_WHATSAPP_MESSAGE);
    expect(PILOT_WHATSAPP_MESSAGE).toBe("Merhaba, erken erişim pilot programına başvurmak istiyorum.");
    expect(PILOT_WHATSAPP_MESSAGE).not.toContain("Mağazam:");
    expect(PILOT_CONTACT_MESSAGE).toContain("Mağazam:");
    expect(PILOT_BODY).toContain("Erken erişim dönemi");
    expect(PILOT_BODY).not.toContain("kontenjan");

    for (const file of [
      "components/pricing/pilot-banner.tsx",
      "app/(public)/fiyatlandirma/page.tsx",
    ]) {
      const source = readSrc(file);
      expect(source, file).toContain("PILOT_CONTACT_HREF");
      expect(source, file).toContain("PILOT_WHATSAPP_HREF");
      expect(source, file).not.toContain("LEGAL_SUPPORT_MAILTO");
      expect(source, file).not.toContain("LEGAL_WHATSAPP_HREF");
    }

    // Faz 5 / P2: ana sayfada pilot teklifi yalnız gövdedeki PilotBanner'dan basılır;
    // sosyal kanıt şeridi ikinci bir data-home-pilot bölümü üretmez.
    const homeStrip = readSrc("components/public/home-social-proof-strip.tsx");
    expect(homeStrip).not.toContain("PILOT_CONTACT_HREF");
    expect(homeStrip).not.toContain("data-home-pilot");
    expect(readSrc("app/(public)/page.tsx")).toContain("<PilotBanner");
  });

  it("hibe ve fiyatlandırma aynı destek programı listesini basar", () => {
    expect(PUBLIC_GRANT_PROGRAM_LIST).toBe(
      "KOSGEB, TÜBİTAK, TKDK, Kalkınma Ajansları ve İhracat",
    );
    expect(readSrc("app/(public)/hibe/page.tsx")).toContain("PUBLIC_GRANT_PROGRAM_LIST");
    expect(readSrc("lib/pricing/public-vitrine.ts")).toContain("PUBLIC_GRANT_PROGRAM_LIST");
    expect(readSrc("lib/copy/seo.ts")).toContain("PUBLIC_GRANT_PROGRAM_LIST");
  });

  it("P4: fatura rozeti yasal e-Arşiv gerçeğiyle hizalıdır; anında GİB vaadi yok", () => {
    const badges = readSrc("lib/pricing/home-trust-badges.ts");
    expect(badges).toContain("Kurumsal e-Arşiv fatura");
    expect(badges).toContain("Ödeme sonrası faturan e-postana iletilir");
    expect(badges).toContain("Tezgâh ve açık araçlar kartsız denenir");
    expect(badges).not.toContain("Kredi kartı gerekmeden ücretsiz deneme");
    expect(badges).not.toContain("Anında fatura");
    const pricing = readSrc("app/(public)/fiyatlandirma/page.tsx");
    const kurumsal = readSrc("app/(public)/kurumsal/page.tsx");
    const trustList = readSrc("components/pricing/trust-badge-list.tsx");
    expect(pricing).toContain("<TrustBadgeList />");
    expect(kurumsal).toContain("<TrustBadgeList />");
    expect(pricing).not.toContain("const TRUST_BADGES");
    expect(kurumsal).not.toContain("const TRUST_BADGES");
    expect(trustList).toContain("HOME_TRUST_BADGES");
    expect(trustList).toContain("{badge.hint}");
    expect(pricing).not.toContain("Fatura tahsilatta kesilir");
    expect(pricing).toContain("sticky left-0 z-10");
    expect(pricing).toContain("border-r border-[var(--border)]");
  });

  it("C-05: satın alma SSS'i ilk ay, iptal, fatura ve iade kurallarını basar", () => {
    expect(PRICING_PURCHASE_FAQ.map((row) => row.question)).toEqual([
      "İlk ay tanışma fiyatı nasıl başlar?",
      "VKN veya TCKN neden isteniyor?",
      "İstediğim zaman iptal edebilir miyim?",
      "İade ve cayma koşulu nedir?",
      "Faturayı nasıl alırsın?",
      "İlk ay sürerken ücretli döneme geçersem kalan günler yanar mı?",
    ]);
    const answers = PRICING_PURCHASE_FAQ.map((row) => row.answer).join("\n");
    expect(answers).toContain("Başlangıç ve Büyüme'de %90");
    expect(answers).toContain("Kurumsal'da %50");
    expect(answers).toContain("vergi kimliği başına bir kez");
    expect(answers).toContain("erişim dönem sonuna kadar sürer");
    expect(answers).toContain("ilk ay hizmet bedelidir");
    expect(answers).toContain("otomatik e-Arşiv paneli veya anında GİB gönderimi anlamına gelmez");
    expect(answers).toContain("Kalan günler korunur");
    expect(answers).not.toContain("koşulsuz iade");
    expect(answers).not.toContain("anında GİB gönderimi yapılır");

    const pricing = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(pricing).toContain("PRICING_PURCHASE_FAQ");
    expect(pricing).toContain("Satın alma hakkında sık sorulanlar");
    expect(pricing).toContain("includeJsonLd");
  });
});
