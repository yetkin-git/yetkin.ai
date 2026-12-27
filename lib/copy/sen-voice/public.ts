import { YETKIN_BRAND } from "@/lib/copy/brand";
import { ANASAYFA_ENTER_CTA } from "@/lib/copy/platform-discovery";
import {
  TRIAL_BADGE,
  TRIAL_HONESTY_LINE,
  TRIAL_PERIOD_DAYS,
  TRIAL_VERIFY_AMOUNT_LABEL,
} from "@/lib/pricing/trial-copy";
import { COMMERCE_PLANS } from "@/lib/commerce/plan-gates";
import { formatMinorCompact } from "@/lib/kernel/money/format";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";

/**
 * Ana sayfa ürün vitrini kimlikleri — sayı iddiasının tek kaynağı.
 *
 * Dört ürün kartı (Yetkin Commerce öne çıkan): sipariş→kâr hattı önce,
 * sonra üretim (Tezgâh), destek (YetkinHibe) ve kanıt (YetkinCV).
 * Kart eklenirse kimlik de eklenir ve başlık kendiliğinden uyar.
 */
const HOME_PRODUCT_IDS = ["commerce", "tezgah", "hibe", "yetkincv"] as const;

const PRODUCT_COUNT = HOME_PRODUCT_IDS.length;

/**
 * Sayı **koddan** türetilir: ürün dizisinin uzunluğu. Elle yazılan sayı
 * başlık ile vitrin uyuşmazlığı üretirdi; başlıkta rakam değil Türkçe
 * sayı sözcüğü kullanılır.
 */
const TR_COUNT_WORDS = ["Sıfır", "Bir", "İki", "Üç", "Dört", "Beş", "Altı", "Yedi", "Sekiz", "Dokuz", "On"] as const;
const PRODUCT_COUNT_WORD = TR_COUNT_WORDS[PRODUCT_COUNT] ?? String(PRODUCT_COUNT);

const PROFIT_AUDIT_HREF = "/pazaryeri-kar-hesaplama" as const;
const POS_FEE_AUDIT_HREF = "/sanal-pos-komisyon-hesaplama" as const;
const DESI_SHIPPING_AUDIT_HREF = "/kargo-desi-hesaplama" as const;
const PROFIT_AUDIT_LINK_LABEL =
  "Kayıt olmadan hemen dene: Ücretsiz Pazaryeri Kâr Hesaplama" as const;
const TEZGAH_HUB_HREF = "/tezgah" as const;
const PRODUCT_DESCRIPTION_HREF = "/tezgah?tool=ecommerce" as const;
/** Çift kilitli hat: hesap başına ömür boyu 1 + alan adı başına 1 kez ücretsiz analiz. */
const WEB_ANALYSIS_HREF = "/tezgah?tool=tetkik" as const;
const YETKINCV_EXAM_HREF = "/career#yetkincv" as const;
const HIBE_DOSSIER_SECTION_ID = "hibe-proje-dosyasi" as const;
const HIBE_AGENCY_SECTION_ID = "hibe-ajans-paketi" as const;
/** Panel ajans masası — `mod=agency` sekme yokken ajans sekmesini açar. */
const HIBE_AGENCY_PANEL_HREF = "/panel/hibe?mod=agency" as const;

/** Hero mikro-metni fiyatları koddan üretir; üç plan tutarı elle kopyalanmaz. */
const COMMERCE_RENEWAL_PRICE_SERIES = COMMERCE_PLANS.map((plan) =>
  formatMinorCompact(plan.listPriceMinor, SETTLEMENT_CURRENCY),
).join("/");

export const HOME_PRIMARY_TRIAL_NOTE =
  TRIAL_VERIFY_AMOUNT_LABEL.replace(",00", "") +
  " kart doğrulama · VKN/TCKN · " +
  String(TRIAL_PERIOD_DAYS) +
  " gün sonra " +
  COMMERCE_RENEWAL_PRICE_SERIES +
  " · tek tıkla iptal";

/** Rail SEN aksı — kamu yüzeyi (iniş, hata, 404). Müze sen-voice kopyalanmaz. */
export const PUBLIC_SEN = {
  home: {
    badge: YETKIN_BRAND,
    /**
     * SEO-03 + M-01: H1/meta başlığı.
     *
     * Önce "İşini Büyüten… Tek Hesap, Sıfır Karmaşa." (74 karakterdi) hem "siz"
     * aksında başlıyordu hem SERP'te `%s · yetkin.ai` şablonuyla ~86 karaktere
     * çıkıp kırpılıyordu. Yeni başlık sen aksında ve şablonla birlikte ~45
     * karakter — Google başlık sınırının (≈60) rahatça içinde.
     */
    // P1-08 + Hero revizyonu: KOBİ ve e-ticaret satıcısı kitlesine netleştirildi;
    // ana vaat Yetkin Commerce kârlılık hattıdır (başlık + şerit ≤60 karakter kuralı korunur).
    title: "Pazaryeri siparişini ve kârını tek panelden yönet.",
    description:
      "Trendyol, Hepsiburada, Amazon TR ve N11 siparişlerini ve stoklarını tek panelden yönet. Komisyon, kargo ve indirim sonrası gerçek kârını gör; zarar ettiren fiyatlara geçmeden müdahale et.",
    /** Kapalı Akademi yüzeyi hâlâ bu anahtarı okur; ana sayfa kullanmaz. */
    academyCta: "Hibe Masası",
    /** Kök iniş — zincir / tezgâh bağlantısı. */
    tezgahCta: "Tezgâhı Aç",
    /**
     * Kök iniş — vitrin odağı: birincil eylem Yetkin Commerce vitrinini açar
     * (`/e-ticaret`: 30 gün deneme, kart doğrulamalı); ikincil eylem kurulum
     * akışını anlatan Rehber'i açar. Genel Tezgâh girişi `tezgahHubHref`.
     * Ürün açıklaması kısayolu `productDescriptionHref` pricing yüzeyinde durur.
     */
    primaryHref: "/e-ticaret#eticaret-planlar",
    primaryCta: "30 gün denemeyi incele",
    buildHref: "#nasil-calisir",
    buildCta: "Nasıl çalışır?",
    /** Hero sağ vitrin kartı: rozet + her aksiyon için tek satırlık açıklama. */
    showcaseBadge: "Yetkin Commerce",
    showcaseKicker: TRIAL_BADGE,
    primaryTrialNote: HOME_PRIMARY_TRIAL_NOTE,
    primaryHint: "Fiyatı ve koşulları planlar bölümünde görürsün.",
    buildHint: "Adım adım kurulum ve kullanım akışı.",
    tezgahHubHref: TEZGAH_HUB_HREF,
    /** Ürün vitrini ilk kartına basılan öne çıkan rozeti. */
    productsFeaturedLabel: "Öne Çıkan",
    /** E-ticaret ürün açıklaması kısayolu — vitrin, huni ve 1. kart bunu kullanır. */
    productDescriptionHref: PRODUCT_DESCRIPTION_HREF,
    loginCta: "Giriş Yap",
    registerCta: "Kayıt Ol",
    cockpitCta: ANASAYFA_ENTER_CTA,
    trustEyebrow: `Neden ${YETKIN_BRAND}?`,
    trustTitle: "Güven taahhüdü",
    trust: [
      "Taslaklar hızla hazırlanır, yayına senin onayınla çıkar",
      "Kart numaran bizde saklanmaz; ödemeler PayTR güvencesiyle işlenir.",
      "Yenileme için ödeme sağlayıcısı belirteci saklanır.",
      "Puanı test sonucu belirler, her belge bağlantıyla doğrulanır",
    ],
    productsKicker: "Akıllı iş araçları",
    productsTitle: `${PRODUCT_COUNT_WORD} ürün, siparişten kanıta tek hesap`,
    products: [
      // Vitrin odağı: ilk kart Yetkin Commerce'dir (öne çıkan rozet).
      {
        id: "commerce",
        title: "Yetkin Commerce",
        body: "Trendyol, Hepsiburada, Amazon TR ve N11 sipariş ve stoğunu tek panelde yönet; komisyon, kargo ve indirim sonrası gerçek kârını gör.",
        href: "/e-ticaret",
        featured: true,
      },
      {
        id: "tezgah",
        title: "AI Tezgâh",
        body: "Ürün kartı, teklif ve ürün metni, site analizi ve vitrin çıktısını dene; misafir kotası ve üretim haklarınla çalış.",
        href: TEZGAH_HUB_HREF,
      },
      {
        id: "hibe",
        title: "YetkinHibe",
        body: "İşletme profiline uyan açık KOSGEB, TÜBİTAK ve destek çağrılarını ücretsiz tara. Tam proje dosyası ayrı ve ücretlidir.",
        href: "/hibe",
      },
      {
        id: "yetkincv",
        title: "YetkinCV",
        body: "CV özetini yapıştır, uygulamalı vaka testini çöz; 0–100 puanın doğrulanabilir rozet ve kamu kanıt sayfasına dönüşür.",
        href: YETKINCV_EXAM_HREF,
      },
    ],
    /**
     * Dönüşüm hunisi (O3/D1): tekrarlayan "Beş halka" yerine üç net adım.
     * Ücretsiz Dene → Sonucu Gör → Paket Seç.
     */
    chainKicker: "Nasıl çalışır?",
    chainTitle: "Ücretsiz dene → Sonucu gör → Paket seç",
    chain: [
      {
        step: "1",
        title: "Ücretsiz dene",
        body: "Web analizi veya ürün açıklamasını kayıt olmadan çalıştır.",
        href: WEB_ANALYSIS_HREF,
        cta: "Ücretsiz dene",
      },
      {
        step: "2",
        title: "Sonucu gör",
        body: "Teklif ve ürün metni taslağını anında al; işine yarayan çıktıyı kaydet.",
        href: PRODUCT_DESCRIPTION_HREF,
        cta: "Tezgâhı aç",
      },
      {
        step: "3",
        title: "Paket seç",
        body: "Kota yetmeyince Pro, kredi veya e-ticaret lisansını net fiyatla seç.",
        href: "/fiyatlandirma",
        cta: "Fiyatlandırmayı aç",
      },
    ],
    tracksKicker: "Hızlı giriş",
    tracksTitle: "Ne yapmak istiyorsun?",
    tracks: [
      {
        title: "Pazaryerlerimi yönet",
        note: "E-ticaret lisansı",
        body: "Sipariş ve stok tek panelde durur; komisyon ve kargo sonrası kârını da görürsün.",
        href: "/e-ticaret",
        cta: "E-ticaret paketlerini gör",
        trialNote: TRIAL_HONESTY_LINE,
        quickTry: {
          href: PROFIT_AUDIT_HREF,
          label: PROFIT_AUDIT_LINK_LABEL,
        },
      },
      {
        title: "Ürünümü Satışa Hazırla",
        note: "Kayıtsız dene",
        body: "Ürün açıklaması ve reklam metni tek formdan çıkar.",
        href: TEZGAH_HUB_HREF,
        cta: "Tezgâh’ı aç",
      },
      {
        title: "Hibe Uygunluğumu Kontrol Et",
        note: "Ücretsiz tarama",
        body: "Açık destek çağrılarıyla ön uyumunu gör. Tam proje dosyası ayrı ve ücretlidir.",
        href: "/hibe#home-grant",
        cta: "Taramayı aç",
      },
    ],
    faqHeading: "Sık sorulanlar",
    /**
     * SEO Tedavi (Faz 2): `/sozluk` ve `/tetkik` site haritasında 0.8 öncelikle
     * duruyordu ama siteden **0 iç bağlantı** alıyordu (yetim sayfa). Bu bölüm
     * yasal footer'dan bağımsız, semantik bir keşif şerididir; footer'dan bir
     * satır çıksa da bağlar durur.
     */
    resourcesKicker: "Kaynaklar",
    resourcesTitle: "Platform Rehberi ve Açık Araçlar",
    resourcesLead:
      "Açık araçlar kayıt istemeden çalışır. Sözlük, rehber ve vitrin platformu tanıtan bilgi içeriğidir; iş aracı sayılmaz.",
    resourceGroups: {
      tool: {
        title: "Açık araçlar",
        note: "Girdini verirsin, sonucu kayıt olmadan görürsün.",
      },
      platform: {
        title: "Platform rehberi",
        note: "Platformu ve ticaret dilini tanıtan bilgi içeriği.",
      },
    },
    resources: [
      {
        title: "Sözlük",
        body: "Dijital ticaret ve iş araçlarının 30 terimi, her biri Tezgâh uygulama örneğiyle.",
        href: "/sozluk",
        kind: "platform",
        cta: "Sözlüğü aç",
      },
      {
        title: "Web Site Analizi",
        body: "Sitenin SEO ve satış performansını ölç; eksikleri hazır çözümlerle gör.",
        href: "/tetkik",
        kind: "tool",
        cta: "Analizi aç",
      },
      {
        title: "Rehber",
        body: "Adım adım uygulama rehberleri: ürün açıklaması, içerik planı, teklif akışı.",
        href: "/rehber",
        kind: "platform",
        cta: "Rehbere git",
      },
      {
        title: "Yetenek Vitrini",
        body: "Sınavı geçen yeteneklerin doğrulanmış profilleri.",
        href: "/career/vitrin",
        kind: "platform",
        cta: "Vitrini aç",
      },
      {
        title: "Pazaryeri Kâr Hesaplama",
        body: "Satış fiyatını, maliyeti, kargoyu ve komisyonu gir; net kârını ve zarar etmeden satabileceğin en düşük fiyatı kayıt olmadan görürsün.",
        href: PROFIT_AUDIT_HREF,
        kind: "tool",
        cta: "Kârı hesapla",
      },
      {
        title: "Sanal POS Komisyon Hesaplama",
        body: "Satış tutarı, komisyon, sabit ücret ve taksitten net tahsilatı ve efektif maliyeti kayıt olmadan görürsün.",
        href: POS_FEE_AUDIT_HREF,
        kind: "tool",
        cta: "POS maliyetini hesapla",
      },
      {
        title: "Kargo Desi Hesaplama",
        body: "En, boy ve yükseklikten desiyi bul; tahmini kargo maliyetini kayıt olmadan görürsün.",
        href: DESI_SHIPPING_AUDIT_HREF,
        kind: "tool",
        cta: "Desiyi hesapla",
      },
    ],
  },
  /**
   * `/e-ticaret` kamu vitrini. Canlı kanallar: Trendyol, Hepsiburada, Amazon TR, N11.
   * Rakip entegratör adı yazılmaz.
   */
  eTicaret: {
    heroDescription:
      "Trendyol, Hepsiburada, Amazon TR ve N11 stok ve siparişi tek panelde. Onayın olmadan hiçbir değişiklik yayına gitmez.",
    channelBadge: "Trendyol, Hepsiburada, Amazon TR, N11",
    scope: "Pazaryeri kapsamı: Trendyol, Hepsiburada, Amazon TR ve N11.",
    compareKicker: "AI + Hibe + Tek Panel",
    compareTitle: "Trendyol, Hepsiburada, Amazon TR ve N11 tek panelde",
    compareLead:
      "Klasik entegratörler stok ve sipariş aktarır. Satış metni, hibe taraması ve dört pazaryeri aynı panelde durur.",
    contrasts: [
      {
        title: "Stok ve sipariş",
        body: "Stok ve sipariş tek panelde; ürün metni ve hibe taraması aynı yerde.",
      },
      {
        title: "İşletmene uygun hibe çağrılarını kontrol et",
        body: "YetkinHibe, işletme profiline göre açık KOSGEB ve diğer destek çağrılarıyla ön uyumu ücretsiz tarar. Tam proje dosyası ayrı ve ücretlidir. Başvurunun sonucuna kurum karar verir.",
      },
      {
        title: "Dört büyük pazaryeri ve kendi siten, tek kuyrukta",
        body: "Trendyol, Hepsiburada, Amazon TR ve N11 stok ve siparişlerini tek kuyrukta, şeffaf abonelikle yönetirsin. Kendi siten aynı panelde durur.",
      },
    ],
    steps: [
      "Paket seç. Hesap aç veya mevcut hesabınla giriş yap.",
      "Panelde mağazanı ekle. Denemeye uygunsan kart doğrulama bedelini ve yenileme koşullarını gör.",
      "Trendyol, Hepsiburada, Amazon TR veya N11 bağlantını panelde tanımla.",
      "Ürünlerini eşleştir, stoğunu onayla. Müşteri soruları akıllı taslakla gelir.",
    ],
    choosePlanCta: "Planları incele",
    registerCta: "Hesap aç ve devam et",
    memberCta: "Seçili planla panele geç",
    loginCta: "Giriş yap ve devam et",
    profitAuditHref: PROFIT_AUDIT_HREF,
    profitAuditLabel: PROFIT_AUDIT_LINK_LABEL,
    profitAuditSave:
      "Ürünlerini ve siparişlerini tek panelde yönetmek için e-ticaret lisanslarını karşılaştır.",
  },
  hibe: {
    dossierSectionId: HIBE_DOSSIER_SECTION_ID,
    dossierVitrineHref: `/hibe#${HIBE_DOSSIER_SECTION_ID}`,
    dossierPanelHref: "/panel/hibe?sekme=proje",
    agencySectionId: HIBE_AGENCY_SECTION_ID,
    agencyVitrineHref: `/hibe#${HIBE_AGENCY_SECTION_ID}`,
    agencyPanelHref: HIBE_AGENCY_PANEL_HREF,
    registerCta: "Proje dosyası için hesap aç",
    loginCta: "Giriş yap ve proje sekmesine geç",
    memberCta: "Panelde proje sekmesini aç",
    agencyRegisterCta: "Ajans paketi için hesap aç",
    agencyLoginCta: "Giriş yap ve ajans masasına geç",
    agencyMemberCta: "Panelde ajans masasını aç",
  },
  error: {
    eyebrow: YETKIN_BRAND,
    title: "Bir şeyler ters gitti",
    description: "Sayfa yüklenemedi. Tekrar dene veya ana sayfaya dön.",
    retry: "Tekrar dene",
    panelRetry: "Yeniden Dene",
    panelBack: "Panele Dön",
    homeCta: "Ana sayfa",
    supportCta: "Destek",
    supportHref: "/iletisim",
    codeLabel: "Kod:",
    rooms: {
      academy: "Akademi odası yüklenemedi. Tekrar dene veya listeye dön.",
      career: "Kariyer sayfası yüklenemedi. Tekrar dene veya Kariyer'e dön.",
      freelancer: "Freelancer odası yüklenemedi. Tekrar dene veya Freelancer İlan Panosu'na dön.",
      dashboard: "Çalışma alanı yüklenemedi. Tekrar dene veya çalışma alanına dön.",
      fiyatlandirma: "Fiyatlar yüklenemedi. Yeniden dene veya panele dön.",
      kasa: "Ödeme sayfası yüklenemedi. Yeniden dene veya panele dön.",
      cuzdan: "Cüzdan yüklenemedi. Yeniden dene veya panele dön.",
      tezgah: "Tezgâh yüklenemedi. Yeniden dene veya panele dön.",
      junior: "Junior odası yüklenemedi. Yeniden dene veya panele dön.",
      eticaret: "E-Ticaret kokpiti yüklenemedi. Yeniden dene veya panele dön.",
      magazam: "Mağaza sayfası yüklenemedi. Yeniden dene veya panele dön.",
    },
  },
  gone: {
    eyebrow: "Kapalı",
    headline: "Bu sayfa şu an kullanılmıyor.",
    description: "Bu bölüm şu an kapalı. E-Ticaret, YetkinHibe veya Kariyer’den devam edebilirsin.",
    homeCta: "Ana sayfa",
    academyCta: "YetkinHibe",
    careerCta: "Kariyer",
    freelancerCta: "Freelancer",
  },
  notFound: {
    eyebrow: "404",
    title: "Sayfa bulunamadı",
    description: `Bu adres ${YETKIN_BRAND}’de yok. Ana sayfaya dön.`,
    homeCta: "Ana sayfa",
  },
} as const;
