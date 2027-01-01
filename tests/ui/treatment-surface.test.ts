import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { productsJsonLd, serializeJsonLd } from "@/lib/copy/json-ld";
import { PAGE_SEO, sitemapRoutePolicy } from "@/lib/copy/seo";
import { TEZGAH_FREE_MONTHLY_CREDITS, TEZGAH_GUEST_DAILY_LIMIT, TEZGAH_PRO_MONTHLY_CREDITS } from "@/lib/tezgah/catalog";
import { tezgahProPoolLimit } from "@/lib/tezgah/quota";
import { TRIAL_COPY } from "@/lib/pricing/trial-copy";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function publicPageFiles(dir = join(ROOT, "app/(public)"), out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      publicPageFiles(full, out);
    } else if (entry.name === "page.tsx" || entry.name === "loading.tsx") {
      out.push(full);
    }
  }
  return out;
}

/**
 * Tedavi (TEDAVI_RAPORU) — ticari huni, SEO ve marka dili mühürleri.
 *
 * Bu dosya bulgu kimlikleriyle hizalıdır; her `describe` bir bulgunun
 * geri dönüş yapmadığını doğrular. Dizge dondurmak yerine **sözleşme** doğrular:
 * sabit kaynağı, yüzeyin bağı, şemanın tutumluluğu.
 */

describe("B-02 / S-01 — Tezgâh Pro kredisi gerçek ve tek kaynaklı", () => {
  it("Pro aylık kredi havuzu ücretsiz havuzun üzerindedir", () => {
    expect(TEZGAH_PRO_MONTHLY_CREDITS).toBe(500);
    expect(TEZGAH_FREE_MONTHLY_CREDITS).toBe(30);
    expect(TEZGAH_PRO_MONTHLY_CREDITS).toBeGreaterThan(TEZGAH_FREE_MONTHLY_CREDITS);
    // Havuz tavanı Pro'da ücretsiz sayaca düşmez.
    expect(tezgahProPoolLimit("lite")).toBe(TEZGAH_PRO_MONTHLY_CREDITS);
    // Tetkik ömür boyu 1 sözleşmesi Pro'da da korunur.
    expect(tezgahProPoolLimit("tetkik")).toBe(1);
    // Misafir günlük tavanı aylık havuza bağlanmaz (IP kovası paylaşılır).
    expect(TEZGAH_GUEST_DAILY_LIMIT).toBe(3);
  });

  it("Pro kullanıcı 'ücretsiz hak' cümlesi görmez; sayaç kendi dilini basar", () => {
    const catalog = readSrc("lib/tezgah/catalog.ts");
    expect(catalog).toContain("tezgahProQuotaLine");
    expect(catalog).toContain("tezgahToolQuotaLineForLane");
    expect(catalog).toContain("TEZGAH_PRO_QUOTA_MESSAGE");
    // Ücretsiz satır hâlâ ücretsiz kullanıcı için durur (regresyon değil, ayrım).
    expect(catalog).toContain("Kalan üretim hakkı");

    const route = readSrc("app/api/tezgah/quota/route.ts");
    expect(route).toContain("tezgahToolQuotaLineForLane");
    expect(route).toContain("tezgahPoolQuotaLineForLane");

    const workbench = readSrc("components/tezgah/workbench.tsx");
    expect(workbench).toContain("tezgahToolQuotaLineForLane");
  });

  it("fiyat sayfası Pro kredisini sabitten okur, elle yazmaz", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(page).toContain("TEZGAH_PRO_MONTHLY_CREDITS");
    // Eski elle yazılmış vaat kalmadı.
    expect(page).not.toContain('"Yüksek kota"');
    const vitrine = readSrc("lib/pricing/public-vitrine.ts");
    expect(vitrine).toContain("TEZGAH_PRO_MONTHLY_CREDITS");
  });
});

describe("B-05 — deneme metni tek doğruluk kaynağından", () => {
  it("SSOT paketi tüm yüzeyleri besler", () => {
    expect(TRIAL_COPY.periodDays).toBe(30);
    expect(TRIAL_COPY.headline).toContain("İlk ay tanışma fiyatı");
    expect(TRIAL_COPY.cancelLine).toContain("Dönem sonu iptali");
    expect(TRIAL_COPY.honestyLine).toContain("kart doğrulama için ayrıca ücret alınmaz");
    expect(TRIAL_COPY.honestyLine).not.toContain("iade taahhüdü değildir");

    for (const file of [
      "lib/pricing/public-vitrine.ts",
      "components/commerce/license-checkout.tsx",
      "lib/rehber/workflows.ts",
    ]) {
      expect(readSrc(file), file).toContain("lib/pricing/trial-copy");
    }
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    // Sadeleştirme turu: 563 karakterlik "Dürüstlük notu" kutusu kaldırıldı.
    // Metin kaybolmadı — kart/checkout tek satırı `TRIAL_CARD_MICRO` okur,
    // hukuki ayrıntı `/legal/mesafeli-satis` sözleşmesine taşındı.
    expect(page).toContain("TRIAL_CARD_MICRO");
    expect(page).toContain("data-pricing-micro");
    expect(page).not.toContain("TRIAL_HONESTY_NOTE");
    expect(page).toContain("/legal/mesafeli-satis");
  });
});

describe("B-01 / §4.3 — YetkinCV ücretsiz sınav + ücretli yayın", () => {
  it("katalog birimi geri açıldı **çünkü** ödeme rotası var (sıra korunur)", () => {
    const catalogWrite = readSrc("lib/kernel/admin/catalog-write.ts");
    // Birim artık açılabilir: ödeme rotası onu tüketiyor.
    expect(catalogWrite).toContain('unitKey: "yetkincv-exam"');
    // Diğer açılabilir birimler durur (regresyon değil).
    expect(catalogWrite).toContain('unitKey: "job-screening-pack"');
    expect(catalogWrite).toContain('unitKey: "monthly"');

    // Sıra: ödeme rotası → CLEARED kancası → katalog satırı.
    expect(existsSync(join(ROOT, "app/api/career/yetkincv/purchase/route.ts"))).toBe(true);
    const purchase = readSrc("app/api/career/yetkincv/purchase/route.ts");
    expect(purchase).toContain("placeSingleCatalogPurchase");
    expect(purchase).toContain("YETKINCV_PUBLICATION_UNIT");
    expect(purchase).toContain("buildYetkinCvPublicationPurpose");
    expect(purchase).toContain("certificateHash");
    expect(purchase).toContain('auth = "session"');

    const publication = readSrc("lib/career/yetkincv-publication.ts");
    expect(publication).toContain("sealedPublication");
    expect(publication).toContain("fulfillYetkinCvPublication");

    const hook = readSrc("lib/career/register-paytr-license-hook.ts");
    expect(hook).toContain("registerCareerLicenseHook");
    expect(hook).toContain("fulfillYetkinCvPublication");

    // Vitrin dürüstlüğü: sınav ücretsiz, yayın tek seferlik; puan satın alınmaz.
    const vitrine = readSrc("lib/pricing/public-vitrine.ts");
    expect(vitrine).toContain('id: "career:yetkincv-exam"');
    expect(vitrine).toContain("Puanı uygulamalı test belirler.");
    expect(vitrine).toContain("Sınav, puan, SWOT ve 30/60/90 planı ücretsizdir");
  });

  it("sınav, puan, SWOT ve 30/60/90 planı ücretsiz kalır (ödeme rotası bunlara dokunmaz)", () => {
    // `/api/career/yetkincv` yalnız start/submit işler; ücret kontrolü yoktur.
    const route = readSrc("app/api/career/yetkincv/route.ts");
    expect(route).toContain("startYetkinCvSitting");
    expect(route).toContain("sealYetkinCvSitting");
    expect(route).not.toContain("placeSingleCatalogPurchase");
    expect(route).not.toContain("paymentOrder");
    // Mühür üretimi ücretsizdir: `sealedPublication` varsayılanı false.
    const schema = readSrc("prisma/schema/career.prisma");
    expect(schema).toContain("sealedPublication             Boolean   @default(false)");
  });
});

describe("B-03 — kayıt sonrası ilk değer anı", () => {
  it("yeni kullanıcı Tezgâh’a iner; giriş yapan kokpite döner", () => {
    const redirects = readSrc("lib/kernel/auth/redirects.ts");
    expect(redirects).toContain("AUTH_SIGNUP_FIRST_VALUE_NEXT");
    expect(redirects).toContain("markSignupFirstValueLanding");
    expect(redirects).toContain("SIGNUP_FIRST_VALUE_PARAM");
    // Genel dönüş varsayılanı kokpit kalır.
    expect(redirects).toContain('AUTH_CALLBACK_DEFAULT_NEXT = "/dashboard"');

    const page = readSrc("app/tezgah/page.tsx");
    expect(page).toContain("SIGNUP_FIRST_VALUE_PARAM");
    expect(page).toContain("data-tezgah-first-visit");
    expect(page).toContain('href="/e-ticaret#eticaret-planlar"');
    expect(page).toContain("tüm fiyatları karşılaştır");
  });

  it("yeni kullanıcının sıradaki eylemi kilitli hibe odası değildir", () => {
    const nba = readSrc("lib/dashboard/next-best-action.ts");
    expect(nba).toContain("tezgah_first");
    expect(nba).toContain("isFreshUser");
    const card = readSrc("components/dashboard/next-best-action-card.tsx");
    expect(card).toContain("tezgah_first");
  });
});

describe("4.4 — dönüşüm hunisi olayları bağlı", () => {
  it("huni olayları tanımlı ve tetikleme noktalarına bağlı", () => {
    const conversion = readSrc("lib/kernel/sem/conversion.ts");
    for (const event of [
      "tezgah_first_output",
      "tezgah_quota_wall",
      "pricing_view",
      "pricing_cta_click",
    ]) {
      expect(conversion, event).toContain(event);
    }
    // Aktivasyon: üye sunucu bayrağı + misafir istemci-idempotent ilk üretim.
    expect(readSrc("lib/tezgah/engine.ts")).toContain("firstOutput");
    expect(readSrc("components/tezgah/workbench.tsx")).toContain('emitSemConversion("tezgahFirstOutput"');
    expect(readSrc("components/tezgah/workbench.tsx")).toContain('emitSemConversion("tezgahGuestFirstOutput"');
    expect(readSrc("components/tezgah/workbench.tsx")).toContain('emitSemConversion("tezgahQuotaWall"');
    expect(readSrc("components/pricing/pricing-checkout-tracker.tsx")).toContain('emitSemConversion("pricingCtaClick"');
    expect(readSrc("components/pricing/pricing-checkout-tracker.tsx")).toContain('emitSemConversion("pricingView"');
    expect(readSrc("app/(public)/fiyatlandirma/page.tsx")).toContain("data-pricing-intent");
    // Ticari CTA ve pilot/WhatsApp ölçümü ortak kamu tracker'a bağlıdır.
    expect(readSrc("components/public/public-sem-click-tracker.tsx")).toContain('emitSemConversion("commerceCtaClick"');
    expect(readSrc("components/public/public-sem-click-tracker.tsx")).toContain('emitSemConversion("pilotCtaClick"');
    expect(readSrc("components/public/public-sem-click-tracker.tsx")).toContain('emitSemConversion("whatsappClick"');
    expect(readSrc("app/(public)/layout.tsx")).toContain("PublicSemClickTracker");
    expect(readSrc("app/(public)/page.tsx")).toContain('data-sem-kind="commerce"');
    expect(readSrc("app/(public)/e-ticaret/page.tsx")).toContain('data-sem-kind="commerce"');
    expect(readSrc("components/pricing/pilot-banner.tsx")).toContain('data-sem-kind="pilot"');
    expect(readSrc("components/pricing/pilot-banner.tsx")).toContain('data-sem-kind="whatsapp"');
    // Doğrulama bekleyen kayıt sign_up_pending olarak kaybolmaz.
    expect(readSrc("components/auth/register-form.tsx")).toContain('emitSemConversion("signUpPending"');
  });
});

describe("SEO — Product/Offer, llms.txt, sitemap önceliği", () => {
  it("Product şeması tutarı çağırandan alır; tutar yoksa şemaya girmez", () => {
    const nodes = productsJsonLd({
      name: "test",
      path: "/fiyatlandirma",
      items: [
        {
          id: "tezgah:pro",
          name: "Tezgâh Pro",
          description: "test",
          priceMajor: "590.00",
          path: "/fiyatlandirma",
        },
        {
          id: "career:yetkincv-exam",
          name: "YetkinCV",
          description: "test",
          priceMajor: null,
          path: "/fiyatlandirma",
        },
      ],
    });
    // ItemList + yalnız tutarı olan ürün.
    expect(nodes).toHaveLength(2);
    const list = nodes[0]!;
    expect(list["@type"]).toBe("ItemList");
    expect(list.numberOfItems).toBe(1);
    const product = nodes[1]!;
    expect(product["@type"]).toBe("Product");
    expect(product["@id"]).toBe("https://yetkin.ai/fiyatlandirma#tezgah-pro");
    expect((product["@id"] as string).match(/#/gu)).toHaveLength(1);
    const listItems = list.itemListElement as Array<{ item: { "@id": string } }>;
    expect(listItems[0]?.item["@id"]).toBe(product["@id"]);
    const offer = product.offers as Record<string, unknown>;
    expect(offer.price).toBe("590.00");
    expect(offer.priceCurrency).toBe("TRY");
    expect(offer.availability).toBe("https://schema.org/InStock");
    expect(offer).not.toHaveProperty("priceSpecification");
  });

  it("Product şeması image, shippingDetails ve hasMerchantReturnPolicy taşır; sahte puan yok", () => {
    const nodes = productsJsonLd({
      name: "test",
      path: "/fiyatlandirma",
      items: [
        { id: "tezgah:pro", name: "Tezgâh Pro", description: "t", priceMajor: "590.00", path: "/fiyatlandirma" },
      ],
    });
    const product = nodes[1]!;
    expect(product.image).toEqual(["https://yetkin.ai/opengraph-image"]);
    expect(product).not.toHaveProperty("aggregateRating");
    expect(product).not.toHaveProperty("review");

    const offer = product.offers as Record<string, unknown>;
    expect(offer.shippingDetails).toEqual({
      "@type": "OfferShippingDetails",
      shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "TRY" },
      shippingDestination: { "@type": "DefinedRegion", addressCountry: "TR" },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
        transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
      },
    });
    expect(offer.hasMerchantReturnPolicy).toEqual({
      "@type": "MerchantReturnPolicy",
      applicableCountry: "TR",
      returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
      merchantReturnLink: "https://yetkin.ai/legal/iade",
    });

    // Serileştirilmiş çıktı geçerli JSON ve @-kaçışı geri çevrilebilir.
    const parsed = JSON.parse(serializeJsonLd({ "@context": "https://schema.org", "@graph": nodes }));
    expect(parsed["@graph"]).toHaveLength(2);
  });

  it("tutarı olmayan tek ürün boş grafik döndürür (uydurma Offer yok)", () => {
    expect(
      productsJsonLd({
        name: "test",
        path: "/fiyatlandirma",
        items: [
          { id: "x", name: "X", description: "x", priceMajor: null, path: "/fiyatlandirma" },
        ],
      }),
    ).toEqual([]);
  });

  it("fiyat sayfası JSON-LD ve huni izleyicisini bağlar", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(page).toContain("productsJsonLd");
    expect(page).toContain("JsonLd");
    expect(page).toContain("PricingCheckoutTracker");
    expect(page).toContain("data-pricing-cta");
  });

  it("llms.txt ucu canlı katalogdan fiyat okur ve ücretsiz içerik üretir", () => {
    const route = readSrc("app/llms.txt/route.ts");
    expect(route).toContain("loadPublicPricingVitrine");
    expect(route).toContain("force-dynamic");
    expect(route).toContain("text/plain; charset=utf-8");
    expect(route).toContain("TEZGAH_PRO_MONTHLY_CREDITS");
    expect(route).toContain("CANONICAL_SITE_ORIGIN");
  });

  it("sitemap önceliği: satış sayfası 0.9, yasal 0.3", () => {
    expect(sitemapRoutePolicy(PAGE_SEO.pricing.path).priority).toBe(0.9);
    expect(sitemapRoutePolicy("/legal").priority).toBe(0.3);
    expect(sitemapRoutePolicy("/legal/gizlilik").priority).toBe(0.3);
    // Yasal bant iletisim/hakkimizda'yı yutmaz.
    expect(sitemapRoutePolicy("/iletisim").priority).toBe(0.5);
    expect(sitemapRoutePolicy("/hakkimizda").priority).toBe(0.5);
  });
});

describe("M-03 — kamu üst menüsü ortak bileşende", () => {
  it("public layout top bar basar; ana sayfa çift header üretmez", () => {
    expect(readSrc("app/(public)/layout.tsx")).toContain("PublicTopBar");
    const page = readSrc("app/(public)/page.tsx");
    expect(page).not.toContain("<header");
    const topBar = readSrc("components/public/public-top-bar.tsx");
    expect(topBar).toContain("PUBLIC_TOP_BAR_PATHS");
    expect(topBar).toContain("HomeAccountNav");
    expect(topBar).toContain("BrandIcon");
    for (const href of ["/tezgah", "/career", "/kurumsal", "/rehber"]) {
      expect(topBar, href).toContain(`"${href}"`);
    }
    // K1: Fiyatlandırma üst menüde görünür.
    expect(topBar).toContain('"/fiyatlandirma"');
    expect(topBar).toContain("PublicMobileNav");
    expect(topBar).toContain("hidden min-w-0 flex-1 flex-nowrap");
    expect(topBar).not.toContain("flex-wrap");
    const mobileNav = readSrc("components/public/public-mobile-nav.tsx");
    expect(mobileNav).toContain("aria-expanded");
    expect(mobileNav).toContain("min-h-11 min-w-11");
    expect(mobileNav).toContain("top-16");
  });
});

describe("WCAG 2.2 — satır içi bağlantı dokunma hedefleri", () => {
  it("destek, auth ve fiyatlandırma bağlantıları 44 px hedef taşır", () => {
    for (const file of [
      "components/legal/legal-section-articles.tsx",
      "app/(public)/iletisim/page.tsx",
      "components/auth/login-form.tsx",
      "components/auth/google-continue-button.tsx",
      "components/auth/register-form.tsx",
      "app/(public)/fiyatlandirma/page.tsx",
    ]) {
      expect(readSrc(file), file).toContain("inline-flex min-h-11 items-center");
    }
    expect(readSrc("components/public/support-contact-form.tsx")).not.toContain("noValidate");
  });
});

describe("Semantik HTML — tek main landmark", () => {
  it("kamu kabuğu main basar; sayfalar iç içe main üretmez", () => {
    expect(readSrc("app/(public)/layout.tsx")).toContain("<main>{children}</main>");
    for (const file of publicPageFiles()) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/<main(?=[s>])/u);
    }
  });
});

describe("S-03 / S-04 — yatay taşma, viewport ve manifest", () => {
  it("ana sayfa w-screen + negatif margin kullanmaz", () => {
    const page = readSrc("app/(public)/page.tsx");
    expect(page).not.toContain("w-screen");
    expect(page).not.toContain("margin-inline:calc");
  });

  it("kök layout viewport/themeColor taşır; manifest dosyası vardır", () => {
    const layout = readSrc("app/layout.tsx");
    expect(layout).toContain("export const viewport");
    expect(layout).toContain("themeColor");
    expect(layout).toContain("viewportFit");
    const manifest = readSrc("app/manifest.ts");
    expect(manifest).toContain("MetadataRoute.Manifest");
    expect(manifest).toContain("/icon.svg");
    expect(manifest).toContain("/apple-icon.png");
    expect(manifest).toContain("theme_color");
  });
});

describe("M-04 / P-01 — env doğrulaması ve iz temizliği", () => {
  it("instrumentation env şemasını çağırır ama build'i kırmaz", () => {
    const instrumentation = readSrc("instrumentation.ts");
    expect(instrumentation).toContain("getEnv");
    expect(instrumentation).toContain("ops.env.invalid");
    expect(instrumentation).toContain("ops.env.payments_unconfigured");
    expect(instrumentation).toContain("form ve LLM uclari 429");
    expect(instrumentation).toContain('rateLimitStore === "fail-closed-partial" ? 429 : 200');
    // Fail-closed değil: süreç düşürülmez.
    expect(instrumentation).not.toContain("process.exit");
    // DB importu yasak kuralı korunur (TTFB).
    expect(instrumentation).not.toContain("@/lib/kernel/db");
  });

  it("kullanılmayan font izden çıkarıldı", () => {
    const config = readSrc("next.config.ts");
    expect(config).not.toContain("NotoSans-Regular.woff");
    expect(config).not.toContain('"@digabi/noto-sans"');
  });
});

describe("Ticari huni Faz 2 — H-01…H-11 geri dönüş mühürleri", () => {
  it("ilk değer sayfalarında yapay jargon ve İlk 5 kalıntısı yok", () => {
    for (const file of [
      "app/tezgah/page.tsx",
      "components/tezgah/workbench.tsx",
      "app/(public)/pazaryeri-kar-hesaplama/page.tsx",
      "lib/copy/seo.ts",
      "lib/copy/guides.ts",
    ]) {
      const source = readSrc(file);
      expect(source, file).not.toContain("ikna ve dönüşüm karnesi");
      expect(source, file).not.toContain("tahmini katkı kârını ve başabaş fiyatını");
      expect(source, file).not.toContain("kayıt olmadan alın");
    }
    expect(readSrc("lib/copy/seo.ts")).toContain("Web Site Analizi — SEO ve satış performansı");
    expect(readSrc("lib/copy/guides.ts")).toContain("SEO ve satış performansını kayıt olmadan al.");

    const pilot = readSrc("lib/copy/pilot-program.ts");
    expect(pilot).toContain("Erken erişim: ücretsiz kurulum ve kârlılık analizi");
    expect(pilot).toContain("PILOT | Erken Erişim Pilot Başvurusu");
    expect(pilot).not.toContain("İlk 5");
  });

  it("hibe ön tarama vaadi tekrarlanmaz; hesap/ücretsiz bilgisi widget girişinde kalır", () => {
    const widget = readSrc("components/hibe/grant-eligibility-widget.tsx");
    expect(widget).toContain("Tarama ücretsizdir ve hesap gerektirmez.");
    expect(widget).not.toContain("Hesap ve e-posta gerekmez; tarama ücretsizdir.");

    const page = readSrc("app/(public)/hibe/page.tsx");
    expect(page).not.toContain("Ön tarama ücretsizdir");
    expect(page).not.toContain("Ön uygunluk taraması ücretsizdir");
    expect(page).toContain("Nihai kararı ilgili kurum verir.");
  });

  it("e-ticaret oturumsuz hero'sunda tek birincil plan CTA'sı ve metin giriş bağlantısı vardır", () => {
    const page = readSrc("app/(public)/e-ticaret/page.tsx");
    expect(page).toContain('href="#eticaret-planlar"');
    expect(page).toContain('data-sem-surface="ecommerce_hero"');
    expect(page).toContain('data-sem-intent="choose_plan"');
    expect(page).toContain('{COPY.choosePlanCta}');
    expect(page).toContain("inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold");
    expect(page).not.toContain("const registerHref");
    expect(page).not.toContain('variant="ghost" size="lg">{COPY.choosePlanCta}');
  });

  it("ticari huni hedef dosyalarında 12 px altı metin kalmadı; ana sayfa bağı 44 px hedefe çıktı", () => {
    for (const file of [
      "app/(public)/fiyatlandirma/page.tsx",
      "app/(public)/e-ticaret/page.tsx",
      "components/tezgah/workbench.tsx",
    ]) {
      const source = readSrc(file);
      expect(source, file).not.toContain("text-[11px]");
      expect(source, file).not.toContain("text-[10px]");
    }
    expect(readSrc("app/(public)/fiyatlandirma/page.tsx")).toContain(
      '<Link href="/" className="inline-flex min-h-11 items-center text-[var(--safir-deep)] hover:underline">',
    );
  });
});

describe("Faz 1 genel tedavi — P0/P1 geri dönüş mühürleri", () => {
  it("hassas formlar POST taşır ve hidrasyon öncesi gönderimi pasiftir", () => {
    for (const file of [
      "components/auth/login-form.tsx",
      "components/auth/register-form.tsx",
      "components/public/support-contact-form.tsx",
      "components/auth/reset-password-form.tsx",
      "components/auth/forgot-password-form.tsx",
    ]) {
      const source = readSrc(file);
      expect(source, file).toContain('method="post"');
      expect(source, file).toContain("useJsReady");
      expect(source, file).toContain("JsRequiredFormNotice");
      expect(source, file).toContain("disabled={!jsReady");
    }
    const notice = readSrc("components/ui/js-required-form-notice.tsx");
    expect(notice).toContain("LEGAL_SUPPORT_MAILTO");
    expect(notice).toContain("<noscript>");
    expect(readSrc("app/(auth)/loading.tsx")).toContain("JsRequiredFormNotice");
    expect(readSrc("app/loading.tsx")).toContain("JsRequiredFormNotice");
  });

  it("çerez şeridi yapışkan akışta kendi yükseklik payını basar", () => {
    const banner = readSrc("components/legal/cookie-consent-banner.tsx");
    expect(banner).toContain('className="sticky bottom-0 z-50');
    expect(banner).not.toContain("fixed inset-x-0");
    expect(banner).toContain("COOKIE_CONSENT_OPEN_EVENT");
    expect(banner).toContain("compactBody");
    expect(banner).toContain("necessaryCompact");
    expect(banner).toContain("acceptCompact");
    expect(readSrc("app/layout.tsx")).toContain("<CookieConsentBanner initialChoice={consent} />");
    expect(readSrc("components/legal/legal-site-footer.tsx")).toContain("CookiePreferencesButton");
    expect(readSrc("components/legal/cookie-preferences-button.tsx")).toContain("openCookieConsentPreferences");
    expect(readSrc("app/globals.css")).toContain("scroll-padding-bottom: 4.5rem");
  });

  it("ürün açıklaması niyeti ecommerce aracına bağlıdır", () => {
    const copy = readSrc("lib/copy/sen-voice/public.ts");
    expect(copy).toContain('const PRODUCT_DESCRIPTION_HREF = "/tezgah?tool=ecommerce"');
    expect(copy).toMatch(/title: "Ürünümü Satışa Hazırla"[\s\S]*?href: PRODUCT_DESCRIPTION_HREF/);
    expect(readSrc("lib/pricing/public-vitrine.ts")).toContain("PUBLIC_SEN.home.productDescriptionHref");
  });

  it("misafir Pro çapası scroll payı ve net CTA metni taşır", () => {
    const page = readSrc("app/(public)/fiyatlandirma/page.tsx");
    expect(page).toContain('id="guest-checkout-heading" className="scroll-mt-24');
    expect(page).toContain("Kayıt olmadan Pro ödeme adımına geç");
    expect(page).not.toContain("Misafir Pro ödeme formunu gör");
  });
});
