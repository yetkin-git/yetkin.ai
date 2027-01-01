import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  LEGAL_ACTIVITY_SCOPE_BODY,
  LEGAL_CHECKOUT_CONSENT_COPY,
  LEGAL_CLOUDFLARE_ANALYTICS_NOTE,
  LEGAL_COOKIE_TABLE,
  LEGAL_ENTITY,
  LEGAL_ENTITY_COLOPHON,
  LEGAL_ENTITY_IDS,
  LEGAL_ENTITY_VKN,
  LEGAL_FOOTER_LINKS,
  LEGAL_HOME_CTA,
  LEGAL_HOME_HREF,
  LEGAL_HONESTY_BODY,
  LEGAL_LAUNCH_SECTIONS,
  LEGAL_PAGE_TITLE,
  LEGAL_SECTION_IDS,
  LEGAL_SECTION_TITLES,
  LEGAL_SITE_PATHS,
  LEGAL_SUPPORT_EMAIL,
  LEGAL_SUPPORT_LINE,
  LEGAL_SUPPORT_MAILTO,
  LEGAL_RETENTION_SUMMARY,
  LEGAL_UPDATED_LABEL,
  LEGAL_WALLET_BALANCE_IS_CREDIT,
  LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH,
  LEGAL_WALLET_UNUSED_BALANCE_REFUND_RULE,
} from "@/lib/copy/legal-launch";
import {
  PLATFORM_DISCOVERY_LINKS,
  PLATFORM_DISCOVERY_NAV_LABEL,
} from "@/lib/copy/platform-discovery";
import {
  CHECKOUT_LEGAL_CONSENT_PAYLOAD,
  CHECKOUT_LEGAL_CONSENT_VERSION,
  checkoutLegalConsentSchema,
  toCheckoutConsentEvidence,
} from "@/lib/kernel/legal/checkout-consent";
import { purchaseCourseInputSchema } from "@/lib/academy/schemas";
import { CHECKOUT_BILLING_PAYLOAD } from "@/lib/kernel/identity/billing-info";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("lansman hukuk yüzeyi (O13)", () => {
  it("resmi şirket kartını basar; yasal başlıkları taşır", () => {
    expect(LEGAL_HONESTY_BODY).toContain(LEGAL_ENTITY.tradeName);
    expect(LEGAL_HONESTY_BODY).toContain(`VKN: ${LEGAL_ENTITY.vkn} / ${LEGAL_ENTITY.taxOffice}`);
    expect(LEGAL_HONESTY_BODY).toContain(`MERSİS No: ${LEGAL_ENTITY.mersis}`);
    expect(LEGAL_HONESTY_BODY).toContain("18 yaş ve üzerindeki kullanıcılar");
    expect(LEGAL_HONESTY_BODY).not.toContain("ebeveyn");
    expect(LEGAL_HONESTY_BODY).not.toContain("Canlı vergi mükellefiyeti henüz açık değildir");
    expect(LEGAL_ENTITY.address).toBe("İnönü Mah. 157 Sk. No:3/C Akhisar/Manisa");
    expect(LEGAL_ENTITY_COLOPHON).toContain(LEGAL_ENTITY.address);
    expect(LEGAL_ENTITY).toEqual({
      brandName: "Yetkin AI / yetkin.ai",
      tradeName: "Yapınet Gayrimenkul ve E-Ticaret Limited Şirketi",
      taxOffice: "Akhisar V.D.",
      vkn: "9370683361",
      mersis: "937068336100017",
      address: "İnönü Mah. 157 Sk. No:3/C Akhisar/Manisa",
      supportEmail: "destek@yetkin.ai",
      whatsappDisplay: "0551 675 16 74",
      whatsappE164: "905516751674",
    });
    expect(LEGAL_ENTITY).not.toHaveProperty("iban");
    expect(LEGAL_ENTITY_COLOPHON).toContain(LEGAL_ENTITY.taxOffice);
    expect(LEGAL_ENTITY_VKN).toBe("Akhisar V.D. - 9370683361");
    expect(LEGAL_ENTITY_IDS).toBe(
      `VKN: ${LEGAL_ENTITY.vkn} / ${LEGAL_ENTITY.taxOffice}, MERSİS No: ${LEGAL_ENTITY.mersis}`,
    );
    expect(LEGAL_PAGE_TITLE).toBe("Gizlilik ve yasal çerçeve");
    expect(LEGAL_LAUNCH_SECTIONS).toHaveLength(5);
    expect(LEGAL_LAUNCH_SECTIONS.map((row) => row.title)).toEqual([
      LEGAL_SECTION_TITLES.kvkk,
      LEGAL_SECTION_TITLES.cookies,
      LEGAL_SECTION_TITLES.refund,
      LEGAL_SECTION_TITLES.distance,
      LEGAL_SECTION_TITLES.terms,
    ]);
    expect(LEGAL_SECTION_TITLES.kvkk).toBe("Gizlilik Politikası ve KVKK Aydınlatma Metni");
    expect(LEGAL_SECTION_TITLES.refund).toBe("İptal ve İade Koşulları");
    expect(LEGAL_SECTION_TITLES.distance).toBe(
      "Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi",
    );
    expect(LEGAL_SECTION_TITLES.terms).toBe("Platform Kullanım Şartları & Sorumluluk Sınırları");
    expect(LEGAL_SECTION_IDS.kvkk).toBe("kvkk-cerez");
  });

  it("dijital içerik ifa istisnasını ve ön bilgilendirmeyi gerçek akışla hizalar", () => {
    const distance = LEGAL_LAUNCH_SECTIONS.find((row) => row.slug === "mesafeli-satis");
    const refund = LEGAL_LAUNCH_SECTIONS.find((row) => row.slug === "iade");
    const body = [distance, refund]
      .flatMap((section) => section?.articles.flatMap((article) => article.paragraphs) ?? [])
      .join("\n");
    expect(distance?.articles.some((article) => article.id === "on-bilgilendirme")).toBe(true);
    expect(distance?.articles.some((article) => article.id === "dijital-ifa-istisnasi")).toBe(true);
    expect(distance?.articles.some((article) => article.id === "uyusmazlik-cozumu")).toBe(true);
    expect(body).toContain("Tüketici Hakem Heyetine");
    expect(body).toContain("Tüketici Mahkemesine");
    expect(body).toContain("68. ve 73. maddeleri");
    expect(body).toContain("elektronik ortamda anında ifa edilen hizmet");
    expect(body).toContain("6502 sayılı Kanun");
    expect(body).toContain("erişim ya da çıktı açıldığı anda");
    expect(body).toContain(LEGAL_WALLET_BALANCE_IS_CREDIT);
    expect(body).toContain(LEGAL_WALLET_UNUSED_BALANCE_REFUND_RULE);
    expect(body).not.toContain("self-servis kart iadesiyle");
    expect(body).toContain("tek seferlik ilk ay tanışma fiyatı");
    expect(body).toContain("Başlangıç ve Büyüme planlarında ilk ay liste fiyatının %10'u (%90 indirim)");
    expect(body).toContain("Kurumsal planda liste fiyatının %50'si (%50 indirim)");
    expect(body).toContain("ilk ay hizmet bedelidir");
    expect(body).toContain("30 günlük erişim paketi");
    expect(body).toContain("Tezgâh Üretim Kredisi");
    expect(body).toContain("YetkinHibe Dosyası");
    expect(body).not.toContain("(4) Akademi");
    expect(body).not.toContain("365 gün");
    expect(body).toContain(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH);
    expect(body).not.toContain("emanet zaman aşımı");
    expect(body).not.toContain("freelancer aracılık");
    expect(body).not.toContain("paylaştırmalı tahsilat");
    expect(body).not.toContain("usta IBAN");
    expect(body).toContain(
      "Satın alınan hizmetlere ait faturalar yasal süreçlere uygun düzenlenir. Fatura, kayıtlı e-posta adresine iletilir; bu iletim otomatik e-Arşiv paneli veya anında GİB gönderimi anlamına gelmez. İlan edilen tüm fiyatlara KDV dahildir.",
    );
    expect(body).not.toContain("Canlı e-arşiv");
    expect(body).not.toContain("ebeveyn onayına tabidir");
    expect(body).not.toContain("mükellefiyeti açık değildir");
    expect(body).toContain("Yetkili Ödeme Kuruluşu");
    expect(body).toContain(
      "Ödeme işlemleri Yetkili Ödeme Kuruluşu altyapısı üzerinden güvenle gerçekleştirilir. Kart tahsilatları ve cüzdan bakiyeleri Türk Lirası (TL) cinsinden işlenir. Tezgâh Pro, Tezgâh Üretim Kredisi, E-Ticaret İşletme Lisansı ve YetkinHibe Dosyası bedelleri kataloğumuzda ilan edilen güncel fiyatlar üzerinden tahsil edilir. Havale veya EFT ile tahsilat yapılmaz.",
    );
    expect(body).toContain("Junior bölümü");
    expect(body).toContain("velinin açık aydınlatma onayıyla");
    expect(body).toContain("mağaza panelinden tek tıkla dönem sonu iptal edilebilir");
    expect(body).not.toContain("ikinci bir satın alma adımı istenmez");
    expect(body).not.toContain("ayrıca satın alınması gerekir");
    expect(body).not.toContain("PayTR");
    expect(body).not.toContain("amountMinor");
    expect(body).not.toContain("PriceCatalogEntry");
    expect(body).toContain(`MERSİS No: ${LEGAL_ENTITY.mersis}`);
    expect(LEGAL_CHECKOUT_CONSENT_COPY.distanceLabel).toContain("okudum, kabul ediyorum");
    expect(LEGAL_CHECKOUT_CONSENT_COPY.digitalLabel).toBe(
      "Dijital içeriğin anında ifa edileceğini kabul ediyorum.",
    );
  });

  it("kasa rızası fail-closed’dır; sahte sürüm geçmez", () => {
    expect(CHECKOUT_LEGAL_CONSENT_VERSION).toBe("2026-12-01");
    expect(LEGAL_UPDATED_LABEL).toBe("Yürürlük: 1 Aralık 2026");
    expect(LEGAL_UPDATED_LABEL).toBe(`Yürürlük: 1 Aralık ${CHECKOUT_LEGAL_CONSENT_VERSION.slice(0, 4)}`);
    expect(checkoutLegalConsentSchema.safeParse(CHECKOUT_LEGAL_CONSENT_PAYLOAD).success).toBe(true);
    expect(toCheckoutConsentEvidence(CHECKOUT_LEGAL_CONSENT_PAYLOAD)).toEqual({
      consentVersion: CHECKOUT_LEGAL_CONSENT_VERSION,
      distanceContractAccepted: true,
      digitalImmediatePerformanceAccepted: true,
    });
    expect(purchaseCourseInputSchema.safeParse({ lockId: "lock-1" }).success).toBe(false);
    expect(
      purchaseCourseInputSchema.safeParse({
        lockId: "lock-1",
        ...CHECKOUT_LEGAL_CONSENT_PAYLOAD,
      }).success,
    ).toBe(false);
    expect(
      purchaseCourseInputSchema.safeParse({
        lockId: "lock-1",
        ...CHECKOUT_LEGAL_CONSENT_PAYLOAD,
        billing: CHECKOUT_BILLING_PAYLOAD,
      }).success,
    ).toBe(true);
    expect(checkoutLegalConsentSchema.safeParse({ amountMinor: 1000 }).success).toBe(false);
    expect(
      checkoutLegalConsentSchema.safeParse({
        ...CHECKOUT_LEGAL_CONSENT_PAYLOAD,
        distanceContractAccepted: false,
      }).success,
    ).toBe(false);
  });

  it("runbook PayTR bildirim yolunu taşır; sahte VKN yazılmaz", () => {
    const runbook = readFileSync(join(ROOT, ".system_docs", "OPS_RUNBOOK.md"), "utf8");
    expect(runbook).toContain("/api/payments/webhooks/paytr");
    expect(runbook).not.toMatch(/VKN:\s*\d/);
  });

  it("/legal sayfası resmi sicili ve MERSİS künyesini basar", () => {
    const page = readSrc("app/(public)/legal/page.tsx");
    const slug = readSrc("app/(public)/legal/[slug]/page.tsx");
    const copy = readSrc("lib/copy/legal-launch.ts");
    const contact = readSrc("app/(public)/iletisim/page.tsx");
    const articles = readSrc("components/legal/legal-section-articles.tsx");
    expect(page).toContain("LegalHonestyCard");
    expect(page).toContain("LegalSupportEmailLine");
    expect(page).toContain("LegalEntityColophon");
    expect(page).toContain("LegalBackToHome");
    expect(page).toContain("LEGAL_LAUNCH_SECTIONS");
    expect(page).toContain("LEGAL_PAGE_TITLE");
    expect(page).not.toContain("LEGAL_SUPPORT_LINE");
    expect(slug).toContain("LegalBackToHome");
    expect(slug).toContain("LegalSupportEmailLine");
    expect(slug).toContain("LegalEntityColophon");
    expect(slug).toContain("legalSectionBreadcrumbs");
    expect(slug).toContain("breadcrumbListJsonLd");
    expect(slug).not.toContain("LEGAL_SUPPORT_LINE");
    expect(articles).toContain("LEGAL_SUPPORT_LINE_LABEL");
    expect(articles).toContain("LEGAL_ENTITY_COLOPHON");
    expect(LEGAL_SUPPORT_LINE).toBe(`Destek e-posta: ${LEGAL_SUPPORT_EMAIL}`);
    expect(copy).toContain(LEGAL_ENTITY.tradeName);
    expect(copy).toContain(LEGAL_ENTITY.vkn);
    expect(copy).toContain(LEGAL_ENTITY.taxOffice);
    expect(copy).toContain(LEGAL_ENTITY.mersis);
    expect(copy).toContain(LEGAL_ENTITY.address);
    expect(copy).toContain("Adres: ${LEGAL_ENTITY.address}");
    expect(copy).not.toContain("iban:");
    expect(copy).not.toContain("TR82");
    expect(copy).not.toContain("yapinet360@gmail.com");
    expect(copy).not.toContain("adminEmail");
    expect(copy).not.toContain("emanet zaman aşımı");
    expect(copy).not.toContain("freelancer aracılık");
    expect(copy).not.toContain("paylaştırmalı tahsilat");
    expect(copy).not.toMatch(/usta IBAN/);
    expect(copy).not.toContain("pazaryeri altyapısı");
    expect(copy).toContain(
      "Satın alınan hizmetlere ait faturalar yasal süreçlere uygun düzenlenir. Fatura, kayıtlı e-posta adresine iletilir; bu iletim otomatik e-Arşiv paneli veya anında GİB gönderimi anlamına gelmez. İlan edilen tüm fiyatlara KDV dahildir.",
    );
    expect(copy).not.toContain("Canlı e-arşiv");
    expect(copy).not.toContain("ebeveyn onayına tabidir");
    expect(copy).not.toContain("mükellefiyeti açık değildir");
    expect(copy).not.toMatch(/\bPayTR\b/);
    expect(copy).not.toContain("Junior odası");
    expect(copy).not.toContain("İkinci nakit yazıcı");
    expect(copy).not.toContain("müze yolları");
    expect(copy).not.toContain("Diskte duran diğer odalar");
    expect(copy).not.toContain("Uydurma unvan yazılmaz");
    expect(copy).not.toContain("reşit olmayanların kullanımı");
    expect(copy).not.toContain("ayrıca satın alınması gerekir");
    expect(copy).toContain("Kapalı bölümler vitrinde yer almaz");
    expect(copy).toContain("Platform bakiyesi banka hesabına çekilmez");
    expect(copy).toContain("Junior bölümü");
    expect(copy).toContain("velinin açık aydınlatma onayıyla");
    expect(copy).toContain("tek seferlik ilk ay tanışma fiyatı");
    expect(copy).toContain("Başlangıç ve Büyüme planlarında ilk ay liste fiyatının %10'u (%90 indirim)");
    expect(copy).toContain("Kurumsal planda liste fiyatının %50'si (%50 indirim)");
    expect(copy).toContain(LEGAL_WALLET_UNUSED_BALANCE_REFUND_RULE);
    expect(copy).not.toContain("self-servis kart iadesiyle");
    expect(copy).toContain("LEGAL_RETENTION_SUMMARY");
    expect(copy).not.toContain("ikinci bir satın alma adımı istenmez");
    expect(copy).not.toContain("365 gün");
    expect(copy).not.toContain("(4) Akademi");
    expect(copy).not.toContain("amountMinor");
    expect(copy).not.toContain("PriceCatalogEntry");
    expect(copy).not.toContain("hukuk@yetkin.ai");
    expect(copy).toContain(LEGAL_SUPPORT_EMAIL);
    expect(contact).toContain("LegalSupportEmailLine");
    expect(contact).toContain("LegalEntityColophon");
    expect(contact).toContain("Hızlı destek kanalları");
    expect(contact).toContain("defaultName");
    expect(contact).toContain("defaultEmail");
    expect(contact).toContain("searchParams");
    expect(contact).toContain('rawSubject.toLowerCase() === "pilot"');
    expect(contact).toContain("PILOT_CONTACT_SUBJECT");
    expect(contact).toContain("PILOT_CONTACT_MESSAGE");
    expect(contact).toContain("defaultSubject={defaultSubject}");
    expect(contact).toContain("defaultMessage={defaultMessage}");
    expect(contact.indexOf("<SupportContactForm")).toBeLessThan(contact.indexOf("<LegalHonestyCard"));
    expect(contact.indexOf("Hızlı destek kanalları")).toBeLessThan(contact.indexOf("Faaliyet konusu"));
    expect(readSrc("components/public/support-contact-form.tsx")).toContain('id="destek-formu"');
    expect(readSrc("components/public/support-contact-form.tsx")).toContain("defaultValue={defaultName}");
    expect(readSrc("components/public/support-contact-form.tsx")).toContain("defaultValue={defaultEmail}");
    expect(readSrc("components/public/support-contact-form.tsx")).toContain("useState(defaultSubject.slice(0, 300))");
    expect(readSrc("components/public/support-contact-form.tsx")).toContain("useState(defaultMessage.slice(0, 20000))");
    expect(contact).toContain("LEGAL_ENTITY.taxOffice");
    expect(contact).toContain("LEGAL_ENTITY_VKN");
    expect(contact).toContain("LEGAL_ENTITY.mersis");
    expect(contact).toContain("LEGAL_ENTITY.address");
    expect(contact).toContain("LEGAL_ACTIVITY_SCOPE_BODY");
    expect(contact).toContain("LEGAL_DATA_CONTROLLER_SUMMARY");
    expect(contact).toContain("LEGAL_RETENTION_SUMMARY");
    expect(contact).toContain("Tahsilatın tek kanalı Yetkili Ödeme Kuruluşudur");
    expect(contact).not.toContain("IBAN");
    expect(contact).not.toContain("LEGAL_ENTITY.iban");
    expect(contact).not.toContain("yapinet360@gmail.com");
    expect(contact).not.toContain("LEGAL_ADMIN_EMAIL");
    expect(contact).not.toContain("PayTR");
    // Faaliyet konusu şeffaflığı — unvan/faaliyet hizası tek kaynaktan beslenir.
    expect(LEGAL_ACTIVITY_SCOPE_BODY).toContain(LEGAL_ENTITY.tradeName);
    expect(LEGAL_ACTIVITY_SCOPE_BODY).toContain("AI tabanlı iş ve operasyon işletim platformudur");
    expect(LEGAL_ACTIVITY_SCOPE_BODY).toContain("Yetkin Commerce (E-Ticaret İşletme Lisansı), YetkinHibe, Tezgâh, YetkinCV");
    expect(LEGAL_ACTIVITY_SCOPE_BODY).not.toContain("dijital eğitim ve yetkinlik platformudur");
    expect(LEGAL_ACTIVITY_SCOPE_BODY).not.toContain("B2C");
    expect(LEGAL_ACTIVITY_SCOPE_BODY).not.toContain("freelancer");
    const kvkkBody =
      LEGAL_LAUNCH_SECTIONS.find((row) => row.slug === "gizlilik")
        ?.articles.flatMap((article) => article.paragraphs)
        .join("\n") ?? "";
    expect(kvkkBody).toContain("mağaza ürün, stok ve pazaryeri entegrasyon verileri");
    expect(kvkkBody).toContain("firma profil bilgileri ve proje taslak verileri");
    expect(kvkkBody).toContain("oluşturulan çıktılar");
    expect(kvkkBody).toContain("SHA-256 doğrulama özetleri");
    expect(kvkkBody).toContain("yalnızca ilanı açan yetkili şirketle paylaşılan başvuru bilgileri");
    expect(kvkkBody).toContain("Kredi kartı numaranız platform sunucularımızda asla tutulmaz");
    expect(kvkkBody).toContain("Veri sorumlusu:");
    expect(kvkkBody).toContain("Analitik Çerezleri Kabul Et");
    expect(kvkkBody).toContain("Sadece Zorunlu");
    expect(kvkkBody).toContain(LEGAL_CLOUDFLARE_ANALYTICS_NOTE);
    expect(kvkkBody.toLocaleLowerCase("tr")).not.toContain("kişisel veri işlemez");
    expect(LEGAL_RETENTION_SUMMARY).toContain("yeni GA4 ölçümü başlamaz");
    expect(LEGAL_RETENTION_SUMMARY).not.toContain("yeni ölçüm başlamaz");
    const cookiesBody =
      LEGAL_LAUNCH_SECTIONS.find((row) => row.slug === "cerez")
        ?.articles.flatMap((article) => article.paragraphs)
        .join("\n") ?? "";
    expect(cookiesBody).toContain(LEGAL_CLOUDFLARE_ANALYTICS_NOTE);
    expect(LEGAL_COOKIE_TABLE.columns).toEqual(["Ad", "Sağlayıcı", "Amaç", "Süre", "Tür"]);
    const cookieNames = LEGAL_COOKIE_TABLE.rows.map((row) => row[0]);
    expect(cookieNames).toEqual([
      "sb-<proje-ref>-auth-token (ve .0, .1 parçaları)",
      "sb-<proje-ref>-auth-token-code-verifier",
      "yetkin_cookie_consent",
      "yetkin_yuzey",
      "guest_question_count",
      "guest_device_id",
      "_ga",
      "_ga_<ölçüm-kimliği>",
    ]);
    for (const row of LEGAL_COOKIE_TABLE.rows) {
      expect(row).toHaveLength(5);
      expect(["Zorunlu", "Analitik"]).toContain(row[4]);
    }
    const commerceBody = ["iade", "mesafeli-satis", "kullanim"]
      .map(
        (slug) =>
          LEGAL_LAUNCH_SECTIONS.find((row) => row.slug === slug)
            ?.articles.flatMap((article) => article.paragraphs)
            .join("\n") ?? "",
      )
      .join("\n");
    expect(commerceBody).toContain("Tezgâh Pro");
    expect(commerceBody).toContain("E-Ticaret İşletme Lisansı");
    expect(commerceBody).toContain("tek seferlik dijital");
    expect(copy).toContain("LEGAL_ACTIVITY_SCOPE_BODY");
    for (const slug of ["gizlilik", "mesafeli-satis", "kullanim"]) {
      const section = LEGAL_LAUNCH_SECTIONS.find((row) => row.slug === slug);
      const sectionBody = section?.articles.flatMap((article) => article.paragraphs).join("\n") ?? "";
      expect(sectionBody, slug).toContain(LEGAL_ACTIVITY_SCOPE_BODY);
    }
    expect(LEGAL_SUPPORT_EMAIL).toBe("destek@yetkin.ai");
    expect(LEGAL_SUPPORT_MAILTO).toBe("mailto:destek@yetkin.ai");
    for (const section of LEGAL_LAUNCH_SECTIONS) {
      const body = section.articles.flatMap((article) => article.paragraphs).join("\n");
      expect(body, section.slug).toContain(LEGAL_SUPPORT_EMAIL);
      expect(body, section.slug).toContain(LEGAL_ENTITY.tradeName);
      expect(body, section.slug).toContain(LEGAL_ENTITY.vkn);
      expect(body, section.slug).toContain(LEGAL_ENTITY.mersis);
      expect(body, section.slug).toContain(LEGAL_ENTITY.taxOffice);
      expect(body, section.slug).toContain(LEGAL_ENTITY.address);
    }
  });

  it("bağımsız URL'ler, footer ve robots yasal vitrine bağlıdır", () => {
    const slug = readSrc("app/(public)/legal/[slug]/page.tsx");
    const footer = readSrc("components/legal/legal-site-footer.tsx");
    const publicLayout = readSrc("app/(public)/layout.tsx");
    const authLayout = readSrc("app/(auth)/layout.tsx");
    const shell = readSrc("components/shell/app-shell-switch.tsx");
    const home = readSrc("app/(public)/page.tsx");
    const robots = readSrc("app/robots.ts");
    const sitemap = readSrc("app/sitemap.ts");
    // Faz 2: sayfa kaydı artık önbellekli yükleyiciden okur; `legalSectionBySlug`
    // doğrudan çağrılmaz (istek başına yeniden çözüm yerine süreç içi önbellek).
    expect(slug).toContain("loadLegalSection");
    expect(slug).toContain("dynamicParams = false");
    expect(footer).toContain("LEGAL_FOOTER_LINKS");
    expect(footer).toContain("CookiePreferencesButton");
    expect(footer).toContain("PLATFORM_DISCOVERY_LINKS");
    expect(footer).toContain("PLATFORM_DISCOVERY_NAV_LABEL");
    // P1-04: alt bilgi sabit (fixed) değil, akış düzenindedir.
    expect(footer).not.toMatch(/className="[^"]*\bfixed\b/u);
    expect(footer).not.toContain("bottom-0");
    expect(footer).toContain("mt-12 border-t");
    expect(footer).not.toContain("opacity-55");
    expect(footer).toContain("link.label");
    expect(footer).not.toContain("LEGAL_ENTITY.tradeName");
    expect(footer).not.toContain("LEGAL_ENTITY.vkn");
    expect(footer).not.toContain("LEGAL_ENTITY.mersis");
    expect(footer).not.toContain("LEGAL_ENTITY.address");
    expect(footer).not.toContain("SecurePaymentMarks");
    expect(footer).not.toContain("data-legal-entity-colophon");
    expect(footer).toContain("LEGAL_FOOTER_LINKS");
    expect(publicLayout).toContain("LegalSiteFooter");
    // P1-04: LegalSiteFooter akış düzeninde; sabit katman olmadığı için pb-32 gerekmez.
    expect(publicLayout).not.toMatch(/pb-3[02]/u);
    expect(publicLayout).not.toContain("pb-36");
    expect(authLayout).not.toContain("LegalSiteFooter");
    expect(authLayout).not.toContain("pb-36");
    expect(shell).not.toContain("LegalSiteFooter");
    expect(shell).not.toContain("pb-36");
    // Ürün vitrinleri satır içi yasal nav şeridi taşır; şirket künyesi
    // (unvan / VKN / MERSİS / adres) birincil footer görünümünde yoktur.
    // Fixed kamu tabanı AppShell sidebar'ı ile çakıştığı için şerit akış içidir.
    const strip = readSrc("components/legal/legal-colophon-strip.tsx");
    expect(strip).toContain("LEGAL_FOOTER_LINKS");
    expect(strip).toContain("PLATFORM_DISCOVERY_LINKS");
    expect(strip).toContain("PLATFORM_DISCOVERY_NAV_LABEL");
    expect(strip).not.toContain("LEGAL_ENTITY.tradeName");
    expect(strip).not.toContain("LEGAL_ENTITY.vkn");
    expect(strip).not.toContain("LEGAL_ENTITY.mersis");
    expect(strip).not.toContain("LEGAL_ENTITY.address");
    expect(strip).not.toContain("SecurePaymentMarks");
    expect(strip).toContain("opacity-90");
    expect(strip).not.toContain("opacity-70");
    expect(strip).not.toContain("fixed inset-x-0");
    for (const layout of [
      "archived/academy/app/layout.tsx",
      "app/career/layout.tsx",
      "app/freelancer/layout.tsx",
    ]) {
      expect(readSrc(layout), layout).toContain("LegalColophonStrip");
    }
    expect(readSrc("app/(kernel)/pasaport/page.tsx")).toContain("LegalColophonStrip");
    expect(readSrc("archived/academy/app/page.tsx")).toContain("pageMetadata");
    expect(readSrc("archived/academy/app/layout.tsx")).not.toContain("pageMetadata");
    expect(readSrc("app/dashboard/layout.tsx")).not.toContain("LegalSiteFooter");
    expect(readSrc("app/dashboard/layout.tsx")).not.toContain("LegalColophonStrip");
    expect(home).not.toContain("/legal/gizlilik");
    expect(home).not.toContain("/legal/cerez");
    expect(home).not.toContain("/legal/mesafeli-satis");
    expect(home).not.toContain("/legal/iade");
    expect(home).not.toContain("legalCta");
    expect(home).not.toContain("Yasal metinler");
    expect(robots).toContain("/legal");
    expect(robots).toContain("LEGAL_SITE_PATHS");
    expect(robots).toContain("SITEMAP_STATIC_PATHS");
    expect(robots).toContain("ROBOTS_DISALLOW_PATHS");
    expect(sitemap).not.toContain("LEGAL_SITE_PATHS");
    expect(sitemap).toContain("SITEMAP_STATIC_PATHS");
    expect(readSrc("app/(public)/hakkimizda/page.tsx")).toContain("LEGAL_ABOUT_LEAD");
    expect(readSrc("app/(public)/hakkimizda/page.tsx")).toContain("LEGAL_ACTIVITY_SCOPE_BODY");
    expect(readSrc("app/(public)/hakkimizda/page.tsx")).toContain("LEGAL_ENTITY.tradeName");
    expect(sitemap).not.toContain("ACADEMY_GROWTH_SKU_SLUGS");
    expect(sitemap).not.toContain("publishedCoursesFromSeed");
    expect(LEGAL_FOOTER_LINKS.map((link) => link.href)).toEqual([
      "/legal/gizlilik",
      "/legal/cerez",
      "/legal/iade",
      "/legal/mesafeli-satis",
      "/legal/kullanim",
      "/hakkimizda",
      "/iletisim",
    ]);
    expect(LEGAL_FOOTER_LINKS.map((link) => link.label)).toEqual([
      "Gizlilik",
      "Çerez",
      "İade",
      "Mesafeli satış",
      "Kullanım şartları",
      "Hakkımızda",
      "İletişim & Destek",
    ]);
    expect(LEGAL_SITE_PATHS).not.toContain("mailto:destek@yetkin.ai");
    expect(PLATFORM_DISCOVERY_NAV_LABEL).toBe("Platform & Keşif");
    expect(PLATFORM_DISCOVERY_LINKS.map((link) => link.href)).toEqual([
      "/e-ticaret",
      "/tezgah",
      "/hibe",
      "/career",
      "/rehber",
      "/fiyatlandirma",
      "/tetkik",
      "/pazaryeri-kar-hesaplama",
      "/sanal-pos-komisyon-hesaplama",
      "/kargo-desi-hesaplama",
      "/sozluk",
    ]);
    expect(PLATFORM_DISCOVERY_LINKS.map((link) => link.label)).toEqual([
      "E-Ticaret",
      "Tezgâh",
      "YetkinHibe",
      "Kariyer",
      "Rehber",
      "Fiyatlandırma",
      "Web Site Analizi",
      "Pazaryeri kâr hesaplama",
      "Sanal POS komisyon hesaplama",
      "Kargo desi hesaplama",
      "Sözlük",
    ]);
  });

  it("birincil kamu DOM şirket künyesi ve ödeme rozeti basmaz; JSON-LD ile /legal künyeyi taşır", () => {
    const vitrineFiles = [
      "components/legal/legal-site-footer.tsx",
      "components/legal/legal-colophon-strip.tsx",
      "app/(public)/layout.tsx",
      "app/(public)/page.tsx",
    ] as const;
    const banned = [
      "LEGAL_ENTITY.tradeName",
      "LEGAL_ENTITY.vkn",
      "LEGAL_ENTITY.mersis",
      "LEGAL_ENTITY.address",
      "LEGAL_ENTITY_COLOPHON",
      "LEGAL_ENTITY_IDS",
      "LEGAL_ENTITY_VKN",
      "SecurePaymentMarks",
      "data-legal-entity-colophon",
      "data-home-payment-marks",
      "data-ssl-mark",
      "data-paytr-mark",
      "Yapınet",
      "9370683361",
      "937068336100017",
      "Akhisar/Manisa",
    ] as const;
    for (const file of vitrineFiles) {
      const src = readSrc(file);
      for (const needle of banned) {
        expect(src, `${file} ← ${needle}`).not.toContain(needle);
      }
    }
    expect(readSrc("lib/copy/json-ld.ts")).toContain("legalName: LEGAL_ENTITY.tradeName");
    expect(readSrc("app/layout.tsx")).toContain("siteGraphJsonLd");
    expect(readSrc("app/(public)/legal/page.tsx")).toContain("LegalEntityColophon");
    expect(readSrc("app/(public)/legal/[slug]/page.tsx")).toContain("LegalEntityColophon");
    expect(readSrc("app/(public)/legal/[slug]/page.tsx")).toContain("LegalHonestyCard");
  });

  it("eski yasal URL'ler next.config kalıcı 301 ile kanonik sluga döner", () => {
    const config = readSrc("next.config.ts");
    expect(config).toContain('source: "/legal/gizlilik-politikasi"');
    expect(config).toContain('destination: "https://yetkin.ai/legal/gizlilik"');
    expect(config).toContain('source: "/legal/kvkk"');
    expect(config).toContain('source: "/legal/cerez-politikasi"');
    expect(config).toContain('destination: "https://yetkin.ai/legal/cerez"');
    expect(config).toContain('source: "/legal/iade-sartlari"');
    expect(config).toContain('destination: "https://yetkin.ai/legal/iade"');
    expect(config).toContain('source: "/legal/kullanim-kosullari"');
    expect(config).toContain('destination: "https://yetkin.ai/legal/kullanim"');
    expect(config).toContain('source: "/legal/kullanim-sartlari"');
    expect(config).toContain('source: "/legal/kullanici-sozlesmesi"');
    expect(config).toContain('source: "/legal/mesafeli-satis-sozlesmesi"');
    expect(config).toContain('destination: "https://yetkin.ai/legal/mesafeli-satis"');
  });

  it("eski /en önekli GSC adresleri 301 ile kanoniğe iner ve site haritasında yoktur", async () => {
    const { default: nextConfig } = await import("../../next.config");
    const rules = await nextConfig.redirects();
    const bySource = new Map(rules.map((rule) => [rule.source, rule]));
    const expected = [
      ["/en/legal/mesafeli-satis-sozlesmesi", "https://yetkin.ai/legal/mesafeli-satis"],
      ["/en/legal/cerez-politikasi", "https://yetkin.ai/legal/cerez"],
      ["/en/legal/gizlilik-politikasi", "https://yetkin.ai/legal/gizlilik"],
      ["/en/fiyatlandirma", "https://yetkin.ai/fiyatlandirma"],
    ] as const;
    const wwwIndex = rules.findIndex((rule) => rule.source === "/:path*");
    expect(wwwIndex).toBeGreaterThan(-1);
    for (const [source, destination] of expected) {
      const rule = bySource.get(source);
      expect(rule).toMatchObject({ destination, statusCode: 301 });
      expect(rule).not.toHaveProperty("permanent");
      expect(rules.findIndex((row) => row.source === source)).toBeLessThan(wwwIndex);
    }
    const { default: sitemap } = await import("@/app/sitemap");
    const urls = (await sitemap()).map((entry) => entry.url);
    for (const [source] of expected) {
      expect(urls).not.toContain(`https://yetkin.ai${source}`);
    }
    expect(urls.some((url) => new URL(url).pathname.startsWith("/en"))).toBe(false);
    expect(urls).toContain("https://yetkin.ai/fiyatlandirma");
  });

  it("sitemap loc alanları https://yetkin.ai mutlak adresidir", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    const { default: sitemap } = await import("@/app/sitemap");
    const { default: robots } = await import("@/app/robots");
    const urls = (await sitemap()).map((entry) => entry.url);
    // Kök marka iniş sayfası indekslenebilir (P1 tedavi): 308 kilidi kalktı.
    expect(urls).toContain("https://yetkin.ai");
    expect(urls).not.toContain("https://yetkin.ai/legal");
    expect(urls).not.toContain("https://yetkin.ai/legal/gizlilik");
    expect(urls).not.toContain("https://yetkin.ai/legal/cerez");
    expect(urls).not.toContain("https://yetkin.ai/legal/kullanim");
    expect(urls).toContain("https://yetkin.ai/iletisim");
    expect(urls).not.toContain("https://yetkin.ai/academy");
    expect(urls).toContain("https://yetkin.ai/career");
    expect(urls).toContain("https://yetkin.ai/vize");
    expect(urls).toContain("https://yetkin.ai/hakkimizda");
    expect(urls).not.toContain("https://yetkin.ai/freelancer");
    expect(urls).not.toContain("https://yetkin.ai/en/fiyatlandirma");
    expect(urls).not.toContain("https://yetkin.ai/en/legal/gizlilik-politikasi");
    expect(urls).not.toContain("https://yetkin.ai/en/legal/cerez-politikasi");
    expect(urls).not.toContain("https://yetkin.ai/en/legal/mesafeli-satis-sozlesmesi");
    expect(urls.some((url) => url.includes("/en/"))).toBe(false);
    for (const url of urls) {
      expect(url.startsWith("https://yetkin.ai")).toBe(true);
      expect(url.startsWith("/")).toBe(false);
    }
    expect(robots().sitemap).toBe("https://yetkin.ai/sitemap.xml");
    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules[0] : rules;
    expect(rule).toMatchObject({
      allow: expect.arrayContaining(["/career", "/vize", "/legal", "/fiyatlandirma"]),
      disallow: expect.arrayContaining(["/login", "/api/"]),
    });
    expect(rule?.disallow ?? []).not.toContain("/freelancer");
    expect(rule?.disallow ?? []).not.toContain("/dashboard");
    expect(rule?.disallow ?? []).not.toContain("/kariyer");
    expect(rule?.disallow ?? []).not.toContain("/academy");
    vi.unstubAllEnvs();
  });

  it("yasal sayfalar Hukuk rozetinin üstünde anasayfa çıkışı basar", () => {
    const back = readSrc("components/legal/legal-back-to-home.tsx");
    const page = readSrc("app/(public)/legal/page.tsx");
    const slug = readSrc("app/(public)/legal/[slug]/page.tsx");
    expect(LEGAL_HOME_CTA).toBe("Ana Sayfaya Dön");
    expect(LEGAL_HOME_HREF).toBe("/");
    expect(back).toContain("LEGAL_HOME_CTA");
    expect(back).toContain("LEGAL_HOME_HREF");
    expect(back).toContain("BrandIcon");
    expect(back).toContain('data-legal-home=""');
    expect(back).not.toContain("router.back");
    expect(page.indexOf("LegalBackToHome")).toBeLessThan(page.indexOf("Hukuk"));
    expect(slug.indexOf("LegalBackToHome")).toBeLessThan(slug.indexOf("Hukuk"));
  });

  it("satın alma ve cüzdan yükleme kasa tiklerini ve API rızasını taşır", () => {
    const purchaseUi = readSrc("archived/academy/components/purchase-button.tsx");
    const wallet = readSrc("components/kernel/wallet-top-up-form.tsx");
    const modal = readSrc("components/kernel/quick-top-up-modal.tsx");
    const purchaseApi = readSrc("app/api/academy/courses/[id]/purchase/route.ts");
    const topUpApi = readSrc("app/api/(kernel)/wallet/top-up/route.ts");
    for (const source of [purchaseUi, wallet]) {
      expect(source).toContain("CheckoutConsentFields");
      expect(source).toContain("CheckoutBillingFields");
      expect(source).toContain("CHECKOUT_LEGAL_CONSENT_VERSION");
      expect(source).toContain("SecurePaymentMarks");
    }
    expect(modal).not.toContain("CheckoutConsentFields");
    expect(modal).not.toContain("CheckoutBillingFields");
    expect(modal).toContain("CHECKOUT_LEGAL_CONSENT_VERSION");
    expect(modal).toContain("SecurePaymentMarks");
    expect(purchaseUi).toContain("data-checkout-tik-tak");
    expect(modal).toContain("data-paytr-iframe-only");
    expect(purchaseApi).toContain("CHECKOUT_LEGAL_CONSENT_REQUIRED");
    expect(topUpApi).toContain("CHECKOUT_LEGAL_CONSENT_REQUIRED");
    expect(purchaseApi).toContain("toCheckoutConsentEvidence");
    expect(topUpApi).toContain("toCheckoutConsentEvidence");
    expect(purchaseApi).toContain("consentVersion");
    expect(topUpApi).toContain("consentVersion");
    expect(topUpApi).toContain("paymentOrder.create");
    expect(purchaseApi).toContain("persistCheckoutBilling");
    expect(topUpApi).toContain("persistCheckoutBilling");
    const start = purchaseUi.indexOf("const startPaytrCheckout");
    const guard = purchaseUi.indexOf("if (!consentReady)", start);
    const iframeCall = purchaseUi.indexOf("requestPaytrIframe(", start);
    expect(start).toBeGreaterThan(0);
    expect(guard).toBeGreaterThan(start);
    expect(iframeCall).toBeGreaterThan(guard);
    const submit = wallet.indexOf("async function onSubmit");
    const walletGuard = wallet.indexOf("if (!distanceAccepted || !digitalAccepted)", submit);
    const walletFetch = wallet.indexOf("fetch(", submit);
    expect(walletGuard).toBeGreaterThan(submit);
    expect(walletFetch).toBeGreaterThan(walletGuard);
    expect(wallet).toContain("disabled={pending || !distanceAccepted || !digitalAccepted || !billing.hydrated}");
    expect(readSrc("apps/rail-is/src/screens/WalletTopUpScreen.tsx")).toContain(
      `DRON_CHECKOUT_CONSENT_VERSION = "${CHECKOUT_LEGAL_CONSENT_VERSION}"`,
    );
  });

  it("E2E iade senaryosu SSOT cüzdan maddesini arar; otomatik karta iade vaadi yok", () => {
    const e2e = readSrc("tests/e2e/legal-launch.spec.ts");
    expect(e2e).toContain("LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH");
    expect(e2e).not.toContain("orijinal kredi");
    expect(e2e).not.toContain("orijinal kredi/banka kartına");
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).toContain(LEGAL_WALLET_BALANCE_IS_CREDIT);
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).toContain(LEGAL_WALLET_UNUSED_BALANCE_REFUND_RULE);
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).toContain("ön ödemeli dijital üretim kredisidir");
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).toContain("nakde çevrilmez");
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).toContain(
      "Aktif edilmiş dijital abonelikler ve kullanılan üretim kredileri iade kapsamı dışındadır",
    );
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).not.toContain("self-servis");
    expect(LEGAL_CHECKOUT_CONSENT_COPY.walletHint).toContain(LEGAL_WALLET_BALANCE_IS_CREDIT);
    expect(LEGAL_CHECKOUT_CONSENT_COPY.walletHint).toContain(LEGAL_WALLET_UNUSED_BALANCE_REFUND_RULE);
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).not.toContain("otomatik olarak karta dönmez");
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).not.toContain("destek kanalından alınır");
    expect(LEGAL_WALLET_UNUSED_BALANCE_PARAGRAPH).not.toContain("orijinal kredi");
  });

  it("sözleşme metni PayTR yazmaz; kasa logo ve SSL görseli istisnadır", () => {
    const marks = readSrc("lib/copy/payment-marks.ts");
    const badge = readSrc("components/legal/secure-payment-marks.tsx");
    const footer = readSrc("components/legal/legal-site-footer.tsx");
    const home = readSrc("app/(public)/page.tsx");
    const copy = readSrc("lib/copy/legal-launch.ts");
    expect(copy).not.toMatch(/\bPayTR\b/);
    expect(marks).toContain("PAYTR_MARK_LABEL");
    expect(marks).toContain('"PayTR"');
    expect(marks).toContain("/paytr-logo.svg");
    expect(marks).toContain("SSL / Güvenli Ödeme");
    expect(marks).toContain("3D Secure");
    expect(badge).toContain("PAYTR_LOGO_SRC");
    expect(badge).toContain("data-paytr-mark");
    expect(badge).toContain("data-ssl-mark");
    expect(badge).toContain("data-3d-secure-mark");
    expect(footer).not.toContain("SecurePaymentMarks");
    expect(home).not.toContain("SecurePaymentMarks");
    expect(home).not.toContain("data-home-payment-marks");
  });
});
