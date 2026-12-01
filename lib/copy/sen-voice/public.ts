import { YETKIN_BRAND } from "@/lib/copy/brand";

/**
 * Ana sayfa tezgâh araç kimlikleri — sayı iddiasının tek kaynağı.
 *
 * Tespit §1.2c: başlık "Sekiz araç" diyordu, sayfa yedi kart basıyordu, katalog
 * on araç tanımlıyordu. Sayı artık diziden türetilir; kart eklenirse buraya da
 * kimlik eklenir ve başlık kendiliğinden uyar (`tests/ui/home-bench-surface`).
 */
const HOME_BENCH_TOOL_IDS = [
  "ecommerce",
  "proposal",
  "tetkik",
  "dukkan",
  "pazaryeri",
  "reklam",
  "grant",
] as const;

const BENCH_COUNT = HOME_BENCH_TOOL_IDS.length;

/**
 * Sayı **koddan** türetilir: `bench` dizisinin uzunluğu. Elle yazılan sayı
 * "sekiz başlık / yedi kart" uyuşmazlığı üretiyordu (Tespit §1.2c).
 * Başlıkta rakam değil Türkçe sayı sözcüğü kullanılır.
 */
const TR_BENCH_COUNT_WORDS = ["Sıfır", "Bir", "İki", "Üç", "Dört", "Beş", "Altı", "Yedi", "Sekiz", "Dokuz", "On"] as const;
const BENCH_COUNT_WORD = TR_BENCH_COUNT_WORDS[BENCH_COUNT] ?? String(BENCH_COUNT);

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
    // P1-08: KOBİ ve e-ticaret satıcısı kitlesine netleştirildi (başlık + şerit ≤60 karakter kuralı korunur).
    title: "KOBİ ve e-ticaret için akıllı iş araçları",
    description:
      "KOBİ'ler ve e-ticaret satıcıları için: teklif ve ürün metnini dakikalar içinde hazırla, pazaryeri stoklarını tek panelden yönet, hibe fırsatlarını gör.",
    /** Kapalı Akademi yüzeyi hâlâ bu anahtarı okur; ana sayfa kullanmaz. */
    academyCta: "YetkinHibe İşletim Sistemi",
    /** Kök iniş — zincir / tezgâh bağlantısı. */
    tezgahCta: "Tezgâhı Aç",
    /** Kök iniş — birincil eylem: kayıtsız tezgâh. */
    primaryCta: "Ücretsiz Hemen Dene (Kayıt Gerekmez)",
    /** Kök iniş — ikincil eylem: fiyatlandırma. */
    secondaryCta: "Paketleri İncele",
    freeLessonCta: "Ücretsiz Dersi İzle",
    loginCta: "Giriş Yap",
    registerCta: "Kayıt Ol",
    cockpitCta: "Panele geç",
    trustEyebrow: `Neden ${YETKIN_BRAND}?`,
    trustTitle: "Güven taahhüdü",
    trust: [
      "Taslaklar hızla hazırlanır, yayına senin onayınla çıkar",
      "Kart numaran bizde saklanmaz; ödemeler PayTR güvencesiyle işlenir.",
      "Yenileme için ödeme sağlayıcısı belirteci saklanır.",
      "Puanı test sonucu belirler, her belge bağlantıyla doğrulanır",
    ],
    benchKicker: "Tezgâh araçları",
    benchTitle: `${BENCH_COUNT_WORD} iş aracı, bugün kullanıma hazır`,
    bench: [
      {
        id: "ecommerce",
        title: "E-Ticaret Ürün Kartı",
        // B2: kart artık kayıtsız tezgâhta açılır; eski metin panel vaadi veriyordu.
        body: "Kayıt gerekmeden başlık, madde işaretli açıklama ve soru yanıtını tek kartta üretirsin.",
        href: "/tezgah?tool=ecommerce",
      },
      {
        id: "proposal",
        title: "Müşteri Teklif Yazıcı",
        body: "İhtiyaç metninden kapsam ve teslim adımlarını teklif taslağına dökersin.",
        href: "/tezgah?tool=proposal",
      },
      {
        id: "tetkik",
        title: "Web Site Analizi",
        body: "Sitenin SEO, ikna ve dönüşüm karnesini çıkar; eksikleri çözümüyle gör.",
        href: "/tezgah?tool=tetkik",
      },
      {
        id: "dukkan",
        title: "Sektörel Dijital Dükkan",
        body: "Sektöre göre tek sayfalık site kurar, önizler ve html olarak indirirsin.",
        href: "/tezgah?tool=dukkan",
      },
      {
        id: "pazaryeri",
        title: "Pazaryeri Katalog Fabrikası",
        body: "Ürün bloklarından tablo ve csv katalog çıkarırsın.",
        href: "/tezgah?tool=pazaryeri",
      },
      {
        id: "reklam",
        title: "Otonom Reklam Paketi",
        body: "Üç kanca, arama metni ve görsel brifini tek pakette alırsın.",
        href: "/tezgah?tool=reklam",
      },
      {
        id: "grant",
        title: "Hibe Proje Dosyası",
        body: "İl ve yatırım odağından yazdırılabilir proje taslağı kurarsın.",
        // CRO: oturumsuz ziyaretçiyi korumalı `/hibe` duvarına değil, ana sayfadaki
        // ücretsiz uygunluk testine (`#home-grant`) indir. Kayıt, dosya aşamasında istenir.
        href: "#home-grant",
      },
    ],
    chainKicker: "Nasıl başlarsın",
    chainTitle: "Dört adımda işe koyul",
    chain: [
      {
        step: "1",
        title: "Ücretsiz Tezgâh",
        body: "Kayıt olmadan teklif, ürün kartı veya rapor taslağını dakikalar içinde çıkar.",
        href: "/tezgah",
      },
      {
        step: "2",
        title: "Hibe & teşvik",
        body: "Firma profiline göre uygun destekleri gör; proje özetini dosyaya dök.",
        // CRO: ücretsiz uygunluk testi — `/hibe` korumalıdır, önce skor gösterilir.
        href: "#home-grant",
      },
      {
        step: "3",
        title: "Yetkinliğini kanıtla",
        body: "Uygulamalı testle skorunu al; paylaşılabilir Kariyer Kartına işle.",
        href: "/career",
        cta: "Kariyer Merkezine Git",
      },
      {
        step: "4",
        title: "E-ticareti yönet",
        body: "Sipariş, stok ve kârlılığı tek ekranda takip et.",
        // CRO: `/e-ticaret` kamu vitrinidir; kayıt istemez. Kokpit `/panel/e-ticaret`
        // korumalıdır ve kayıt/giriş yoluyla açılır (`buildCitizenRegisterHref`).
        href: "/e-ticaret",
      },
    ],
    tracksKicker: "Çözümler",
    tracksTitle: "İhtiyacına göre bir alan seç",
    tracks: [
      {
        title: "Tezgâh",
        body: "Teklif, sözleşme, e-posta ve raporlarını dakikalar içinde hazırla.",
        href: "/tezgah",
        cta: "Tezgâhı Aç",
      },
      {
        title: "E-Ticaret Yönetimi",
        body: "Trendyol, Hepsiburada, Amazon TR ve N11 stok, sipariş ve kârlılığını tek ekranda topla.",
        href: "/e-ticaret",
        cta: "E-Ticareti İncele",
      },
      {
        title: "Hibe & Teşvik Bulucu",
        body: "İşletmene uygun KOSGEB, TÜBİTAK ve devlet desteklerini anında gör.",
        // CRO: korumalı `/hibe` yerine ücretsiz uygunluk testi.
        href: "#home-grant",
        cta: "Ücretsiz Uygunluk Testi",
      },
      {
        title: "YetkinCV & İK Eleme",
        body: "Adayların gerçek becerisini uygulamalı testlerle ölç, doğru ekibi kur.",
        href: "/career",
        cta: "Kariyer Merkezine Git",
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
    resourcesTitle: "Kaynaklar ve ücretsiz araçlar",
    resourcesLead: "Kayıt istemeyen keşif yüzeyleri. Hepsi ücretsiz, hepsi tek tıkla açılır.",
    resources: [
      {
        title: "Sözlük",
        body: "Dijital ticaret ve iş araçlarının 30 terimi, her biri Tezgâh uygulama örneğiyle.",
        href: "/sozluk",
        cta: "Sözlüğü aç",
      },
      {
        title: "Web Site Analizi",
        body: "Sitenin SEO, ikna ve dönüşüm karnesini ölç; eksikleri hazır çözümlerle gör.",
        href: "/tetkik",
        cta: "Analizi aç",
      },
      {
        title: "Rehber",
        body: "Adım adım uygulama rehberleri: ürün açıklaması, içerik planı, teklif akışı.",
        href: "/rehber",
        cta: "Rehbere git",
      },
      {
        title: "Yetenek Vitrini",
        body: "Sınavı geçen yeteneklerin doğrulanmış profilleri.",
        href: "/career/vitrin",
        cta: "Vitrini aç",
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
    compareTitle: `Neden Klasik Entegratörler Yerine ${YETKIN_BRAND}?`,
    compareLead:
      "Klasik entegratörler stok ve sipariş aktarır. Satış metni, hibe taraması ve dört pazaryeri aynı panelde durur.",
    contrasts: [
      {
        title: "Yalnız stok eşitleme, satışa hazır içerik üret",
        body: "Klasik entegratörler yalnız ürün sayısını aktarır. AI Tezgâh, pazaryeri vitrinine uyumlu ürün başlığı ve açıklamasını saniyeler içinde yazar.",
      },
      {
        title: "Abonelik maliyetini devlet hibesiyle karşıla",
        body: "YetkinHibe, mağazanın faaliyet alanına göre KOSGEB ve Ticaret Bakanlığı e-ihracat ile dijitalleşme desteklerini otomatik tarar. Uygunluk kararı kurumundur.",
      },
      {
        title: "Dört büyük pazaryeri ve kendi siten, tek kuyrukta",
        body: "Trendyol, Hepsiburada, Amazon TR ve N11 stok ve siparişlerini tek kuyrukta, şeffaf abonelikle yönetirsin. Kendi siten aynı panelde durur.",
      },
    ],
    steps: [
      "Ücretsiz hesabını aç, denemeyi başlat.",
      "Trendyol, Hepsiburada, Amazon TR veya N11 bağlantını panelde tanımla.",
      "Ürünlerini eşleştir, stoğunu onayla. Müşteri soruları akıllı taslakla gelir.",
    ],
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
      academy: "Akademi odası yüklenemedi. Tekrar dene veya kataloga dön.",
      career: "Kariyer sayfası yüklenemedi. Tekrar dene veya Kariyer'e dön.",
      freelancer: "Freelancer odası yüklenemedi. Tekrar dene veya Freelancer İlan Panosu'na dön.",
      dashboard: "Anasayfa yüklenemedi. Tekrar dene veya anasayfaya dön.",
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
