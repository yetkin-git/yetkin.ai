import type { Metadata } from "next";
import { YETKIN_BRAND } from "@/lib/copy/brand";
import { FREE_QUOTA_PUBLIC_LINE } from "@/lib/copy/free-quota";
import { PUBLIC_GRANT_PROGRAM_LIST } from "@/lib/copy/grant-programs";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";

/** Google / OG mutlak URL kökü — sitemap ile aynı canlı domain. */
export const CANONICAL_SITE_ORIGIN = "https://yetkin.ai" as const;

/**
 * Junior alt alanı kanonik kökü (V2 Halka 6 Paket B). `yetkin.ai/junior*`
 * sayfaları `junior.yetkin.ai`'ye 308 taşınır; Junior meta/JSON-LD mutlak
 * URL'leri bu köke bağlanır. `noindex` politikası değişmez.
 */
export const JUNIOR_CANONICAL_ORIGIN = "https://junior.yetkin.ai" as const;

/** Bağıl yol `origin` köküne bağlanır; mutlak girdi olduğu gibi döner. */
export function canonicalUrlOnOrigin(origin: string, path: string): string {
  if (path.startsWith("https://") || path.startsWith("http://")) {
    return path;
  }
  return new URL(path, `${origin}/`).href;
}

/** JSON-LD ve OG için kanonik mutlak URL. Bağıl yol `https://yetkin.ai` köküne bağlanır. */
export function canonicalUrl(path: string): string {
  return canonicalUrlOnOrigin(CANONICAL_SITE_ORIGIN, path);
}

/** Çocuk segment title'ına eklenen kök şablon. Markayı title string'ine ikinci kez yazma. */
export const TITLE_TEMPLATE = `%s · ${YETKIN_BRAND}` as const;

/** Junior ders sayfası soneki. Gövde `{Ders Başlığı} - 6. Sınıf {Branş}` kalır. */
export const JUNIOR_SEO_BRAND = `${YETKIN_BRAND} Junior` as const;
export const JUNIOR_TITLE_TEMPLATE = `%s | ${JUNIOR_SEO_BRAND}` as const;

/**
 * 6. sınıf ders başlığı.
 * Çıktı: `{Ders Başlığı} - 6. Sınıf {Branş} | yetkin.ai Junior`
 */
export function juniorLessonSeoTitle(lessonTitle: string, subject: string): string {
  return `${lessonTitle.trim()} - 6. Sınıf ${subject.trim()} | ${JUNIOR_SEO_BRAND}`;
}

export const JUNIOR_SEO_KEYWORDS = [
  "6. sınıf online ders",
  "6. sınıf matematik",
  "6. sınıf fen bilimleri",
  "6. sınıf türkçe",
  "6. sınıf ingilizce",
  "6. sınıf sosyal bilgiler",
  "yetkin.ai junior",
] as const;

export const OG_LOCALE = "tr_TR" as const;

export const AUTH_ROBOTS = { index: false, follow: true } as const;

/** Twitter `summary_large_image` plakası — `app/opengraph-image.tsx` üretir. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;
export const DEFAULT_OG_IMAGE = "/opengraph-image" as const;
export const DEFAULT_OG_IMAGE_ALT = `${PUBLIC_SEN.home.title} · ${YETKIN_BRAND}` as const;

/**
 * `next/og` üretim rotası (`/opengraph-image`, `/vize/[id]/opengraph-image`).
 * Boyutu ölçülen dosya değil, `ImageResponse` sözleşmesidir: her zaman 1200×630 PNG.
 * Kart paylaşımında `og:image:width/height` bu rotalarda güvenle yazılır; statik JPG/WebP
 * kapaklarda ölçü uydurulmaz (dosya boyutu değişebilir).
 */
export function isGeneratedOgImagePath(path: string): boolean {
  return path === DEFAULT_OG_IMAGE || /\/opengraph-image\/?$/u.test(path);
}

/**
 * Kamu kopyasının editöryal alt sınırı. Site haritası bunu taban alır;
 * canlı `lastmod` `readSitemapLastModified` içindedir (istek saati değil).
 *
 * `new Date()` ile her istekte tazelenen `lastmod` Google'a «her URL her saniye
 * değişiyor» der ve alan tamamen yok sayılır. Bu sabit, içerik dosyası
 * değişim günü daha yeniyse aşılır; daha eski bir dosya saati bunu geri çekmez.
 *
 * ISO 8601, UTC. Saat yazılmaz; gün hassasiyeti yeterlidir.
 */
export const SITE_CONTENT_REVISED_AT = new Date("2026-12-23T00:00:00.000Z");

/**
 * Aşama 1 SEO — kamuya açık ana sayfaların özgün title / description kopyası.
 * H1 sen-voice ile aynı olmak zorunda değildir; meta tekil ve zengin kalır.
 */
export const PAGE_SEO = {
  guide: {
    // Makale değil: beş aktif modülün uçtan uca kurulum akışı (Görsel İş Akış Merkezi).
    title: "İş Akışı ve Kurulum Merkezi — adım adım şema",
    description:
      "E-ticaret, hibe, Tezgâh, YetkinCV ve Kurumsal ilan kurulumunu adım adım gör: süre, somut girdi → çıktı, kritik ipucu ve doğrudan ilgili ekrana giden buton.",
    path: "/rehber",
    image: DEFAULT_OG_IMAGE,
    keywords: [
      "e-ticaret kurulum rehberi",
      "kosgeb hibe başvuru adımları",
      "akıllı iş araçları",
      "yetkincv yetenek rozeti",
    ],
  },
  home: {
    title: PUBLIC_SEN.home.title,
    // Hero revizyonu: meta açıklaması e-ticaret kârlılık hattını öne alır (≤155 karakter).
    description:
      "Trendyol, Hepsiburada, Amazon TR ve N11 sipariş ve stoğunu tek panelde yönet; komisyon, kargo ve indirim sonrası gerçek kârını gör.",
    path: "/",
    image: DEFAULT_OG_IMAGE,
  },
  career: {
    title: "YetkinCV — kariyer, doğrulanmış rozet, ilanlar",
    description:
      "YetkinCV vaka testi doğrulanabilir puan üretir; rozet Kariyer Kartında görünür. Doğrulama bağı herkese açıktır; açık ilanlar da buradadır.",
    path: "/career",
    image: "/career/opengraph-image",
  },
  tezgah: {
    title: "Tezgâh — ürün kartı, teklif ve proje dosyası",
    description:
      `${FREE_QUOTA_PUBLIC_LINE}. Ürün kartı, teklif ve hibe dosyası bu haktan çıkar.`,
    path: "/tezgah",
    image: DEFAULT_OG_IMAGE,
    keywords: [
      "tezgah",
      "akıllı iş araçları",
      "trendyol ürün açıklaması",
      "freelancer teklif yazısı",
      "hibe proje dosyası",
    ],
  },
  publicTalent: {
    title: "Kariyer Kartı — YetkinCV doğrulamalı rozet",
    description:
      "Kariyer Kartı, YetkinCV testinden doğan doğrulanabilir yetkinlik kanıtıdır. Puan, doğrulama bağı ve proje kanıtı oturum istemeden görünür.",
    path: "/vize",
    image: DEFAULT_OG_IMAGE,
  },
  // PayTR B2C (E7): 410 dönen /freelancer odasının SEO girdisi yoktur.
  // SEO Tedavi (P0): kapalı Akademi girdileri (`academy`, `academyAdvanced`,
  // `academyVerify`) KALDIRILDI. `/academy` diskte yok ve kenar 410 basıyor;
  // meta basan sayfa olmadığı için bu girdiler yalnız testte yaşıyordu.
  contact: {
    // SEO-03: başlık 30 → 57 karakter. "İletişim" niyeti korunur, kapsam zenginleşir.
    title: "İletişim — destek, kurumsal başvuru ve KVKK",
    description:
      "Destek talebine ve kurumsal başvuruya genelde 1 iş günü içinde dönüş yapılır. E-posta, WhatsApp ve hesap içi bildirim aynı kanaldır.",
    path: "/iletisim",
    image: DEFAULT_OG_IMAGE,
  },
  pricing: {
    title: "Fiyatlar — E-Ticaret, Tezgâh, hibe ve kariyer paketleri",
    description:
      "Ücretsiz başla, yalnız kullandığın ürünü öde. Rehberler ve YetkinCV sınavı ücretsiz; Tezgâh Pro, hibe dosyası ve e-ticaret lisansı ücretli.",
    path: "/fiyatlandirma",
    image: "/fiyatlandirma/opengraph-image",
  },
  // E-Ticaret kamu vitrini (satış sayfası). Kokpit `/panel/e-ticaret` altındadır ve robots'ta kapalıdır.
  hibe: {
    title: "YetkinHibe — KOBİ hibe uygunluğu, proje dosyası",
    description:
      `${PUBLIC_GRANT_PROGRAM_LIST} çağrılarını firma profiline göre eşleştir. Ücretsiz uygunluk kontrolü ve tam proje dosyası.`,
    path: "/hibe",
    image: "/hibe/opengraph-image",
    keywords: [
      "kosgeb hibe başvuru adımları",
      "tübitak kobi desteği",
      "hibe uygunluk",
      "proje dosyası",
    ],
  },
  eTicaret: {
    title: "E-Ticaret — sipariş, stok ve kâr yönetimi",
    // SERP açıklaması ≤155. Dört canlı kanal: Trendyol, Hepsiburada, Amazon TR, N11.
    description:
      "Trendyol, Hepsiburada, Amazon TR ve N11 stok ve siparişi tek panelde. Tezgâh ürün metnini yazar; YetkinHibe desteği tarar.",
    path: "/e-ticaret",
    image: "/e-ticaret/opengraph-image",
    keywords: [
      "e-ticaret yönetimi",
      "trendyol stok senkronu",
      "hepsiburada entegrasyon",
      "amazon tr entegrasyon",
      "n11 stok senkronu",
      "çok kanallı e-ticaret",
    ],
  },
  kurumsal: {
    title: "Kurumsal İK Eleme — ilan ve YetkinCV testi",
    // SEO-03: 177 → 152 karakter. SERP ~155 sınırına çekildi; anlam korundu.
    description:
      "İlanı aç, kriterleri ağırlıklandır, testi sistem uygulasın. Kısa liste dakikalar içinde hazır; CV metni kamuya yayınlanmaz.",
    path: "/kurumsal",
    image: DEFAULT_OG_IMAGE,
  },
  uzmanlar: {
    title: "YetkinCV Onaylı Yetenek Vitrini",
    description:
      "Sınavı geçen yeteneklerin doğrulanmış profilleri. İletişim doğrudan kart sahibiyle; oturum istenmez.",
    path: "/career/vitrin",
    image: DEFAULT_OG_IMAGE,
  },
  sozluk: {
    title: "Akıllı iş araçları ve dijital ticaret sözlüğü",
    description:
      "KOSGEB, tezgâh, YetkinCV ve e-ticaret terimleri. 30 terimin Türkçe tanımı ve Tezgâh uygulama örnekleri.",
    path: "/sozluk",
    image: DEFAULT_OG_IMAGE,
  },
  tetkik: {
    title: "Web Site Analizi — SEO ve satış performansı",
    description:
      "Site adresini yaz; SEO uyumunu, ikna gücünü ve dönüşüm performansını gör. Eksikler hazır çözümlerle gelir.",
    path: "/tetkik",
    image: DEFAULT_OG_IMAGE,
  },
  pazaryeriKar: {
    title: "Pazaryeri kâr hesaplama, kayıt gerekmez",
    description:
      "Trendyol, Hepsiburada, Amazon TR ve N11 için komisyon kesintisini, tahmini net kârını ve zarar etmeden satabileceğin en düşük fiyatı kayıt olmadan hesapla.",
    path: "/pazaryeri-kar-hesaplama",
    image: DEFAULT_OG_IMAGE,
    keywords: [
      "pazaryeri kâr hesaplama",
      "trendyol komisyon hesaplama",
      "hepsiburada kâr marjı",
      "amazon tr ürün kârı",
      "n11 komisyon hesabı",
    ],
  },
  sanalPosKomisyon: {
    title: "Sanal POS komisyon hesaplama, kayıt gerekmez",
    description:
      "PayTR, iyzico ve Param için yüzde komisyon, sabit ücret ve taksitle net tahsilatı ve efektif maliyeti kayıt olmadan hesapla.",
    path: "/sanal-pos-komisyon-hesaplama",
    image: DEFAULT_OG_IMAGE,
    keywords: [
      "sanal pos komisyon hesaplama",
      "paytr komisyon",
      "iyzico komisyon hesabı",
      "pos net tahsilat",
    ],
  },
  kargoDesi: {
    title: "Kargo desi hesaplama, kayıt gerekmez",
    description:
      "En, boy ve yükseklikten desiyi bul; sektör baremine göre tahmini kargo maliyetini kayıt olmadan hesapla.",
    path: "/kargo-desi-hesaplama",
    image: DEFAULT_OG_IMAGE,
    keywords: [
      "kargo desi hesaplama",
      "desi nasıl hesaplanır",
      "kargo ücreti hesaplama",
      "hacimsel ağırlık",
    ],
  },
  about: {
    title: "Hakkımızda — iş yükünü azaltan AI araçları",
    description:
      "KOBİ’lerin günlük iş yükünü azaltmak ve iş süreçlerini hızlandırmak için kurulduk; teklif, pazaryeri, hibe ve aday değerlendirmesi tek çatıda.",
    path: "/hakkimizda",
    image: DEFAULT_OG_IMAGE,
  },
  legal: {
    // SEO-03: 28 → 58 karakter. H1 (`LEGAL_PAGE_TITLE`) sade kalır; meta başlık
    // kapsamı (KVKK, mesafeli satış, kullanım şartları) zenginleşir.
    title: "Yasal metinler — KVKK, mesafeli satış, kullanım",
    description:
      "KVKK aydınlatma, çerez politikası, mesafeli satış, ön bilgilendirme, iade koşulları ve platform kullanım şartları.",
    path: "/legal",
    image: DEFAULT_OG_IMAGE,
  },
  junior: {
    title: `6. Sınıf Online Dersler | ${JUNIOR_SEO_BRAND}`,
    description:
      "6. sınıf Matematik, Fen, Türkçe, İngilizce ve Sosyal Bilgiler dersleri. Her kartın ilk konusu ücretsiz; kilitli konular yıllık paketle açılır.",
    path: "/junior",
    // Dikey plaka: `app/junior/opengraph-image.tsx` (1200×630 PNG). Kök plaka yetişkin
    // Akademi vaadini taşır; veliye giden bağlantı Junior başlığıyla açılmalıdır.
    image: "/junior/opengraph-image",
    keywords: JUNIOR_SEO_KEYWORDS,
  },
  login: {
    title: AUTH_SEN.login.title,
    description: AUTH_SEN.login.description,
    path: "/login",
  },
  register: {
    title: AUTH_SEN.register.title,
    description: AUTH_SEN.register.description,
    path: "/register",
  },
} as const;

/** `/rehber` SSS. Schema.org FAQ ile aynı dizidir. Konsol yolu burada yoktur. */
export const GUIDE_FAQ = [
  {
    question: "Rehberi okumak için kayıt gerekir mi?",
    answer:
      "Rehber herkese açıktır. Tezgâh’ta denemek için misafir kotası yeter.",
  },
  {
    question: "Rehberi bitirmek belge veya kurs satar mı?",
    answer:
      "Rehber uygulama adımlarını anlatır. Aynı işi saniyeler içinde üretmek için Tezgâh’ı ücretsiz dene.",
  },
  {
    question: "Bu sayfa ödeme veya yönetici ekranı mıdır?",
    answer:
      "Rehber herkese açıktır. Ödeme kasada, operasyon paneli oturum ve yetki kilidinin arkasındadır.",
  },
] as const;

type PageSeoInput = {
  title: string;
  description: string;
  path: string;
  robots?: Metadata["robots"];
  /** Bağıl kamu yolu — `metadataBase` ile mutlak `og:image` olur. */
  image?: string;
  /** Virgülle birleşen `<meta name="keywords">` — yalnız amiral antrede dolar. */
  keywords?: readonly string[];
  /**
   * Kanonik/OG mutlak URL kökü. Verilmezse `CANONICAL_SITE_ORIGIN`;
   * Junior sayfaları `JUNIOR_CANONICAL_ORIGIN` geçer. Verildiğinde `image`
   * köke bağlı mutlak yazılır.
   */
  origin?: string;
};

/** İndekslenen ürün odaları. Kapalı kayıt (`/academy`, `/freelancer`) yazılmaz. */
export const PRODUCT_ROOM_PATHS = ["/career"] as const;

/**
 * Sitemap ve robots Allow — yalnız oturumsuz 200 dönen kamu yolları.
 * Kök `/` marka iniş sayfasıdır ve indekslenir. `/academy` kapalıdır; site haritasında durmaz.
 * `/career` herkese açık kariyer vizesi sayfasıdır; site haritasındadır.
 * `/tezgah` herkese açık AI çalışma tezgâhıdır; site haritasındadır.
 * `/junior` izinli iki hesap dışına kapalıdır; site haritasına yazılmaz.
 * Kamuya açık vize yüzeyi `/vize`’dir.
 */
export const SITEMAP_STATIC_PATHS = [
  // Kök marka iniş sayfası — 308 kilidi kalktı, `robots: index:true`.
  PAGE_SEO.home.path,
  PAGE_SEO.guide.path,
  PAGE_SEO.career.path,
  PAGE_SEO.tezgah.path,
  PAGE_SEO.pricing.path,
  PAGE_SEO.eTicaret.path,
  PAGE_SEO.hibe.path,
  PAGE_SEO.kurumsal.path,
  PAGE_SEO.publicTalent.path,
  PAGE_SEO.sozluk.path,
  PAGE_SEO.tetkik.path,
  PAGE_SEO.pazaryeriKar.path,
  PAGE_SEO.sanalPosKomisyon.path,
  PAGE_SEO.kargoDesi.path,
  // SEO Tedavi (Faz 2): `/hakkimizda` ve `/iletisim` önce yalnız yasal footer
  // listesinden (`LEGAL_FOOTER_LINKS`) sızıyordu. Footer'dan bir satır çıkarsa
  // iki kamu sayfası site haritasından sessizce düşerdi. Artık açık kayıt.
  PAGE_SEO.about.path,
  PAGE_SEO.contact.path,
] as const;

/**
 * Kenar tek hop (`AUTH_PATH_ALIASES`): `/genel-bakis` `/dashboard` sayfasına 307,
 * `/kariyer` `/career` sayfasına kalıcı 308 iner; ikinci hop yoktur.
 * Hedefi robots'ta kapalı olan oturum alias'ları burada kalır; crawl edilmez.
 * `/genel-bakis` ve `/kariyer` listede yoktur: ilki `/dashboard` noindex mührüne,
 * ikincisi `/career` kamu sayfasına inen yönlendirmeyi Google görebilmelidir.
 * Tek hop ile 200 kamu sayfasına inen alias’lar (`/verify`, `/p`, yasal kısa adlar) listede yoktur: Google 301’i görüp kanoniğe birleştirir.
 * `/ogren` ölü yüzeydir: donmuş oda sicilinde (`FROZEN_SHELL_PAGE_ALIASES`) kenar 410 basar; robots listesine girmez.
 */
export const ROBOTS_DISALLOW_AUTH_REDIRECTS = [
  "/profile",
  "/passport",
  "/giris",
  "/kayit",
  "/auth/",
  "/sifremi-unuttum",
  "/sifre-yenile",
] as const;

/**
 * Oturum / sığınak / kilitli oda — sitemap’te yok; crawl edilmez.
 * `/dashboard` burada bilinçli yoktur: robots engeli meta/header `noindex` mührünün
 * okunmasını keser. Sayfa taranabilir kalır; indeksleme meta ve `X-Robots-Tag` ile kapanır.
 * `/academy` ve `/freelancer` burada bilinçli yoktur: ikisi de kenarda 410 basar.
 * Robots ile kapatılan URL taranamadığı için Google bu 410'u ve
 * `/academy/dogrula/[hash]` → `/vize/[hash]` 301'ini göremez; silme/konsolidasyon
 * sinyalinin görünür kalması gerekir.
 */
export const ROBOTS_DISALLOW_PATHS = [
  "/admin",
  "/junior",
  "/junior/checkout",
  "/login",
  "/register",
  "/cuzdan",
  "/kasa",
  "/profil",
  "/pasaport",
  // E-Ticaret kokpiti oturum duvarının arkasında; kamu vitrini `/e-ticaret` kapalı değildir.
  "/magazam",
  "/panel/e-ticaret",
  "/panel/hibe",
  // Kurumsal İK kokpiti oturum duvarının arkasında; kamu vitrini `/kurumsal` kapalı değildir.
  "/kurumsal/ilanlar",
  "/api/",
  ...ROBOTS_DISALLOW_AUTH_REDIRECTS,
] as const;

/** Google önek kuralı: kural yolun kendisini ve altını kapatır. `*` tek segmenttir. */
export function isRobotsDisallowedPath(pathname: string): boolean {
  const path =
    pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return ROBOTS_DISALLOW_PATHS.some((rule) => {
    if (rule.includes("*")) {
      const body = rule
        .split("*")
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join("[^/]+");
      return new RegExp(`^${body}(?:/|$)`).test(path);
    }
    if (rule.endsWith("/")) {
      return path === rule.slice(0, -1) || path.startsWith(rule);
    }
    return path === rule || path.startsWith(`${rule}/`);
  });
}

/**
 * SEO Tedavi (P0) — kurs SEO override bloğu (`OFFICE_AI_SEO`, `OFFICE_AI_ILERI_SEO`,
 * `ECOMMERCE_AI_SEO`, `SOCIAL_MEDIA_AI_SEO`, `CHATBOT_NOCODE_SEO`,
 * `PROMPT_PRACTICE_SEO`, `academyCourseSeoOverride`, `OFFICE_AI_LESSON_TEASERS`,
 * `ECOMMERCE_AI_PUBLIC_PATH`) KALDIRILDI. Üretim ithalatçısı yoktu: `/academy/[slug]`
 * sayfası arşivde, `courseJsonLd` ise hiçbir yerde basılmıyordu. Kapalı bir halkayı
 * doğrulayan testler de silindi. Canlı Akademi kanıt yüzeyi (`/vize`, `lib/academy/load.ts`)
 * bu sabitleri hiç okumuyordu.
 */

/** robots.txt Allow — Akademi kapalıdır (410). Kurs yolu allow listesi boştur. */
export const ROBOTS_ALLOW_COURSE_PATHS = [] as const;

export type SitemapChangeFrequency =
  | "always"
  | "hourly"
  | "daily"
  | "weekly"
  | "monthly"
  | "yearly"
  | "never";

/**
 * Aşama 2 sitemap önceliği: kök 1.0, ürün odaları 0.9, vitrin 0.8, yasal 0.5.
 *
 * SEO Tedavi (P0): `/academy` ve `/academy/*` yüksek öncelik kuralları KALDIRILDI.
 * Site haritasında `/academy` hiç yok (`SITEMAP_STATIC_PATHS` taşımaz) ve kenar 410
 * basıyor; politikada 0.8 tutmak ölü bir yüzeyi canlı saymaktı.
 *
 * SEO-05: `/fiyatlandirma` 0.7 (default) → **0.9**. Ticari değeri en yüksek sayfa
 * `/tezgah` ve `/career` ile aynı banda alındı; `/career/vitrin` (0.8) ve `/tetkik` (0.8)
 * keşif yüzeyleridir, satış sayfası değildir. `/legal/*` 0.5 → **0.3**: 11 yasal
 * sayfa site haritasını şişiriyor ve arama niyeti taşımıyor.
 */
export function sitemapRoutePolicy(path: string): {
  changeFrequency: SitemapChangeFrequency;
  priority: number;
} {
  if (path === "/") {
    return { changeFrequency: "weekly", priority: 1 };
  }
  if (
    path === "/career" ||
    path === PAGE_SEO.tezgah.path ||
    // SEO-05: satış sayfası ürün odalarıyla aynı bantta.
    path === PAGE_SEO.pricing.path ||
    // E-Ticaret vitrini de satış sayfasıdır; aynı bant.
    path === PAGE_SEO.eTicaret.path ||
    path === PAGE_SEO.hibe.path
  ) {
    return { changeFrequency: "weekly", priority: 0.9 };
  }
  if (path === PAGE_SEO.guide.path || path.startsWith("/rehber/")) {
    return { changeFrequency: "monthly", priority: 0.9 };
  }
  if (
    path === "/career/vitrin" ||
    path === "/sozluk" ||
    path === "/tetkik" ||
    path === PAGE_SEO.pazaryeriKar.path ||
    path === PAGE_SEO.sanalPosKomisyon.path ||
    path === PAGE_SEO.kargoDesi.path
  ) {
    return { changeFrequency: "weekly", priority: 0.8 };
  }
  if (path.startsWith("/sozluk/")) {
    return { changeFrequency: "monthly", priority: 0.6 };
  }
  // P1-03: `/junior/ders/*` ölü politikası kaldırıldı — Junior robots'ta kapalıdır ve site haritasında yoktur.
  // SEO-05: yasal metinler keşif değil uyum yüzeyidir. Band 0.5 → 0.3.
  if (path.startsWith("/legal")) {
    return { changeFrequency: "monthly", priority: 0.3 };
  }
  if (path === "/iletisim" || path === "/hakkimizda") {
    return { changeFrequency: "monthly", priority: 0.5 };
  }
  // Kamu vitrinleri (`/magaza/[slug]`) sitemap'e Faz 2'de eklendi; düşük öncelik
  // çünkü içerik sahibi satıcıya bağlı ve sık değişir.
  if (path.startsWith("/magaza/")) {
    return { changeFrequency: "weekly", priority: 0.4 };
  }
  return { changeFrequency: "weekly", priority: 0.7 };
}

/**
 * Kişisel noindex sayfa. Canonical ve Open Graph URL üretilmez:
 * var olmayan bir liste adresi veya paylaşılan vitrin adresi kanonik sayılmaz,
 * token da URL'ye yazılmaz.
 */
export function unindexedPageMetadata({
  title,
  description,
}: {
  title: string;
  description: string;
}): Metadata {
  return {
    title,
    description,
    robots: { index: false, follow: false },
  };
}

/** Kamuya açık sayfa metadata'sı: canonical + Open Graph (tr_TR) + Twitter Card. */
export function pageMetadata({
  title,
  description,
  path,
  robots,
  image,
  keywords,
  origin,
}: PageSeoInput): Metadata {
  const absolute = origin ? canonicalUrlOnOrigin(origin, path) : canonicalUrl(path);
  const resolvedImage =
    origin && image?.startsWith("/") ? `${origin}${image}` : image;
  const images = resolvedImage ? [{ url: resolvedImage, alt: title }] : undefined;
  const brandedSuffixes = [` | ${JUNIOR_SEO_BRAND}`, ` | ${YETKIN_BRAND}`] as const;
  const resolvedTitle: Metadata["title"] = brandedSuffixes.some((suffix) => title.endsWith(suffix))
    ? { absolute: title }
    : title;
  // `next/og` rotası 1200×630 sabittir; ölçü yalnız orada yazılır. Statik kapağa
  // yanlış genişlik/yükseklik basmak WhatsApp/LinkedIn kartını kırpar.
  const generatedImage = resolvedImage ? isGeneratedOgImagePath(resolvedImage) : false;
  return {
    title: resolvedTitle,
    description,
    ...(keywords && keywords.length > 0 ? { keywords: [...keywords] } : {}),
    alternates: { canonical: absolute },
    openGraph: {
      type: "website",
      locale: OG_LOCALE,
      url: absolute,
      siteName: YETKIN_BRAND,
      title,
      description,
      ...(images
        ? {
            images: [
              {
                url: resolvedImage!,
                alt: title,
                ...(generatedImage
                  ? { width: OG_IMAGE_SIZE.width, height: OG_IMAGE_SIZE.height }
                  : {}),
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(resolvedImage ? { images: [resolvedImage] } : {}),
    },
    ...(robots ? { robots } : {}),
  };
}
