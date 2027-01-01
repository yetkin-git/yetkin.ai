/**
 * Tezgâh vitrini. İstemci ve sunucu aynı sözlüğü okur.
 * Kota sayısı ve dönüşüm köprüsü burada durur; cüzdan burada yoktur.
 */

import {
  GRANT_AUDIENCES,
  GRANT_INVESTMENT_FOCI,
  GRANT_NACE_GROUPS,
  GRANT_PROVINCES,
  GRANT_RD_LEVELS,
} from "@/lib/yetkinhibe/grant-brief-axes";
import { DUKKAN_LEVELS, DUKKAN_SECTORS, DUKKAN_TONES, DUKKAN_TOOL_LABEL } from "@/lib/tezgah/dukkan/copy";
import { MOBIL_TOOL_LABEL } from "@/lib/tezgah/mobil/copy";
import { ECOMMERCE_MARKETS } from "@/lib/tezgah/ecommerce/copy";
import { PAZARYERI_MARKETS } from "@/lib/tezgah/pazaryeri/copy";
import {
  SAAS_PLATFORMS,
  SAAS_WIDGETS,
  STUDIO_GALLERY_COUNTS,
  STUDIO_SCENES,
} from "@/lib/tezgah/pro/options";
import { REKLAM_AIMS, REKLAM_FILE_STEM } from "@/lib/tezgah/reklam/copy";
import { TEZGAH_NEXT_TOOL_IDS } from "@/lib/kernel/auth/tezgah-tool-next";

const YES_NO = [
  { value: "evet", label: "Evet" },
  { value: "hayir", label: "Hayır" },
] as const;

export const TEZGAH_PATH = "/tezgah" as const;

/**
 * Misafir günlük tavanı (Faz 3 / S-01).
 *
 * Misafir kovası cihaz çerezi + çıkış IP karmasıdır (`guestQuotaSubjectKey`).
 * Aynı CGNAT adresindeki farklı tarayıcılar aynı 3 hakkı paylaşmaz. Aylık havuza
 * geçmek bu kovayı tek kişiye 30 kredi verirdi; misafir hattı **günlük** kalır.
 * Üyelik hattı aylık kredi havuzudur (`TEZGAH_FREE_MONTHLY_CREDITS`).
 */
export const TEZGAH_GUEST_DAILY_LIMIT = 3;

/**
 * Üye ücretsiz kredi havuzu (Faz 3 / S-01) — aylık 30 kredi.
 *
 * Eskiden günde 3 hak vardı. Günlük tavan kullanım **yoğunluğunu** cezalandırıyordu:
 * pazartesi 20 teklif yazmak isteyen serbest çalışan cuma boş oturuyordu. Aylık havuz
 * aynı toplamı esnek dağıtır. Dönem anahtarı `YYYY-MM`'dir (`tezgahQuotaPeriodKey`).
 */
export const TEZGAH_FREE_MONTHLY_CREDITS = 30;

/**
 * Tezgâh Pro 30 günlük erişim paketi — 500 üretim hakkı (Faz 3 / S-01).
 *
 * Paket takvim ayına değil, satın alma anından itibaren 30 güne bağlıdır.
 * Otomatik yenileme yoktur. Ücretsiz ay içi kullanım bu 500 haktan düşülmez.
 */
export const TEZGAH_PRO_MONTHLY_CREDITS = 500;

/**
 * Aylık devir oranı (Faz 3 / S-01). Kullanılmayan kredinin yarısı sonraki aya taşınır.
 * Devir tek aylıktır (zincirleme birikmez) ve taban havuzun yarısıyla sınırlıdır.
 */
export const TEZGAH_ROLLOVER_BPS = 5_000;

/** Devir tavanı — taban havuzun yarısı. `%50` devir + `%50` tavan aynı sayıdır. */
export const TEZGAH_ROLLOVER_CAP_BPS = 5_000;

/** Web Site Analizi ömür boyu ücretsiz tavanı. Günlük yenilenmez. */
export const TEZGAH_TETKIK_LIFETIME_LIMIT = 1;

/** Tetkik sayaç satırı tarih anahtarı — İstanbul gününe bağlı değildir. */
export const TEZGAH_TETKIK_DATE_KEY = "lifetime" as const;

export const TEZGAH_POOL_KEYS = ["tetkik", "lite", "free_template"] as const;

export type TezgahPoolKey = (typeof TEZGAH_POOL_KEYS)[number];

/** Kota düşmeyen istemci Pro Studio araçları. */
export type TezgahLocalPool = "local";

export type TezgahToolPool = TezgahPoolKey | TezgahLocalPool;

export const TEZGAH_GUEST_QUOTA_MESSAGE =
  "Bugünkü 3 ücretsiz hakkın doldu. Yarın (İstanbul gece yarısı) yenilenir.";

export const TEZGAH_MEMBER_QUOTA_MESSAGE =
  "Bu ayki ücretsiz üretim hakkın doldu. Yeni haklar ayın 1'inde (İstanbul saatiyle) tanımlanır; kalan hakkın yarısı o gün devreder.";

export const TEZGAH_MEMBER_PAID_MESSAGE =
  "Aylık ücretsiz üretim hakkın doldu. 30 günlük erişim paketi · 500 kredi (otomatik yenileme yok) veya tekil üretim kredisiyle devam et.";

export const TEZGAH_CATALOG_CLOSED_MESSAGE =
  "Ücretli üretim şu an satışa kapalı. Ücretsiz üretim hakkın ayın 1'inde (İstanbul saatiyle) yenilenir.";

/**
 * Pro hattı tükendiğinde ücretsiz hat mesajı basılmaz.
 * Paket 30 gündür ve kendiliğinden yenilenmez.
 */
export const TEZGAH_PRO_QUOTA_MESSAGE =
  "30 günlük paketin üretim hakkı doldu. Paket kendiliğinden yenilenmez; acele işin varsa tekil üretim kredisi kullanabilirsin.";

/**
 * Web Site Analizi çift kilit: hesap başına ömür boyu 1 ücretsiz analiz + alan adı
 * başına 1 kez ücretsiz analiz. Çıkış yolu yalnız tekil üretim kredisidir; Tezgâh Pro
 * paketi analizde ek hak vermez, bu yüzden hiçbir kapanış metni "Pro pakete geç" demez.
 */
export const TEZGAH_TETKIK_GUEST_QUOTA_MESSAGE =
  "Ücretsiz Web Site Analizi hakkın (hesap başına ömür boyu 1) kullanıldı. Giriş yapıp tekil üretim kredisiyle yeni analiz alabilirsin.";

export const TEZGAH_TETKIK_MEMBER_QUOTA_MESSAGE =
  "Ücretsiz Web Site Analizi hakkın (hesap başına ömür boyu 1) kullanıldı.";

/** Kredi satışı açıkken üye kapanış metni. "Aylık" havuz dili taşımaz. */
export const TEZGAH_TETKIK_MEMBER_PAID_MESSAGE =
  "Ücretsiz Web Site Analizi hakkın (hesap başına ömür boyu 1) kullanıldı. Yeni analiz için tekil üretim kredisiyle devam edebilirsin.";

export const TEZGAH_TETKIK_DOMAIN_CLAIMED_MESSAGE =
  "Bu alan adı için ücretsiz analiz hakkı daha önce kullanıldı (alan adı başına 1 kez). Yeni analiz için hesabınla tekil üretim kredisiyle devam edebilirsin.";

/** `/tetkik` kamu hattı kredi kullanmaz; hak bittiyse analiz Tezgâh’ta tekil krediyle sürer. */
export const TEZGAH_TETKIK_PUBLIC_CREDIT_MESSAGE =
  "Ücretsiz Web Site Analizi hakkın bitti. Tekil üretim kredisiyle analize Tezgâh’ta devam edebilirsin.";

/**
 * Şablon araçları (Web Site Oluşturucu `dukkan`, Mobil Vitrin `mobil`) ticari kuralı:
 * - Filigranlı canlı önizleme (`delivery: "preview"`) tüm dükkan seviyelerinde ve Mobil Vitrin'de ücretsizdir.
 * - Basit HTML/ZIP ve Mobil indirme: sunucuda hak/kredi kapısından geçer.
 * - Standart ve Kurumsal HTML/ZIP: satın alma (Tezgâh Pro penceresi veya tekil kredi) doğrulaması ister.
 */
export const TEZGAH_TEMPLATE_QUOTA_LINE = "Önizleme ücretsiz · indirme 1 hak/kredi" as const;

export const TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE =
  "Standart ve Kurumsal HTML/ZIP indirmesi satın almayla açılır: 30 günlük Tezgâh Pro erişimi veya tekil üretim kredisi gerekir. Filigranlı önizleme ücretsizdir. Basit seviyede önizleme ücretsizdir.";

export const TEZGAH_TEMPLATE_DOWNLOAD_NOTE =
  "Önizleme tam siteyi gösterir; temiz HTML, ZIP ve rehber paketi indirmek üretim hakkı ister.";

export const TEZGAH_CREDIT_PACK_SIZE = 10;

export const TEZGAH_FAIL_MESSAGE =
  "Üretim tamamlanamadı. Hakkın duruyor; biraz sonra yeniden dene.";

export const TEZGAH_UNLIMITED_QUOTA_LINE = "Sınırsız — hak düşmez" as const;

/** Super Admin / ürün muafiyeti — `remaining/limit = 1` yer tutucusunu basmaz. */
export const TEZGAH_ADMIN_QUOTA_LINE = "Sınırsız — yönetici erişimi" as const;

export const TEZGAH_TOOL_IDS = TEZGAH_NEXT_TOOL_IDS;

export type TezgahToolId = (typeof TEZGAH_TOOL_IDS)[number];

export const TEZGAH_TOOL_POOL: Record<TezgahToolId, TezgahToolPool> = {
  tetkik: "tetkik",
  proposal: "lite",
  reklam: "lite",
  pazaryeri: "lite",
  grant: "lite",
  ecommerce: "lite",
  dukkan: "free_template",
  mobil: "free_template",
  "studio-photo": "lite",
  "technical-drawing": "local",
  "saas-builder": "local",
};

export function tezgahPoolForTool(toolId: TezgahToolId): TezgahToolPool {
  return TEZGAH_TOOL_POOL[toolId];
}

export function isTezgahQuotaExemptPool(pool: TezgahToolPool): boolean {
  return pool === "free_template" || pool === "local";
}

export function isTezgahPoolKey(value: string): value is TezgahPoolKey {
  return (TEZGAH_POOL_KEYS as readonly string[]).includes(value);
}

/**
 * `/tezgah` sekme şeridi.
 *
 * B2: "E-Ticaret Ürün Kartı" kartı ana sayfadan geliyor ve **kayıtsız** çalışmalı.
 * Eskiden `/panel/e-ticaret?sekme=havuz`'a (oturum duvarı) yönlendiriliyordu.
 * Araç ucu (`/api/tezgah/generate`, `tool: "ecommerce"`) zaten `auth = "public"`;
 * bu yüzden kart masaya geri alındı. Yalnız hibe dosyası kendi odasında kalır
 * (`tezgahRelocatedOsHref`).
 */
export const TEZGAH_DESK_TOOL_IDS = [
  "ecommerce",
  "proposal",
  "tetkik",
  "dukkan",
  "mobil",
  "reklam",
  "pazaryeri",
  "studio-photo",
  "technical-drawing",
  "saas-builder",
] as const satisfies readonly TezgahToolId[];
export type TezgahDeskToolId = (typeof TEZGAH_DESK_TOOL_IDS)[number];

/** Ana sayfa amiral gemisi ile aynı: Web Site Analizi. */
export const TEZGAH_DESK_DEFAULT: TezgahDeskToolId = "tetkik";

export function isTezgahDeskTool(id: string): id is TezgahDeskToolId {
  return (TEZGAH_DESK_TOOL_IDS as readonly string[]).includes(id);
}

/** Tarayıcı-içi uzman tezgâhlar. `studio-photo` sunucu `generateImage` hattındadır. */
export const PRO_STUDIO_TOOL_IDS = ["technical-drawing", "saas-builder"] as const;

export type ProStudioToolId = (typeof PRO_STUDIO_TOOL_IDS)[number];

export function isProStudioTool(id: string): id is ProStudioToolId {
  return (PRO_STUDIO_TOOL_IDS as readonly string[]).includes(id);
}

export type TezgahFieldKind = "text" | "textarea" | "select";

export type TezgahField = {
  name: string;
  label: string;
  placeholder: string;
  kind: TezgahFieldKind;
  optional?: boolean;
  options?: readonly { value: string; label: string }[];
};

export type TezgahTool = {
  id: TezgahToolId;
  label: string;
  blurb: string;
  fileStem: string;
  fields: readonly TezgahField[];
  cta: { href: "/panel/e-ticaret" | "/tezgah" | "/panel/hibe"; label: string } | null;
};

export const ECOMMERCE_CATEGORY_CHIPS = [
  "Anne & Bebek",
  "Ev & Yaşam",
  "Giyim",
  "Elektronik",
  "Kozmetik",
  "Gıda",
  "Aksesuar",
] as const;

export const TEZGAH_TOOLS: readonly TezgahTool[] = [
  {
    id: "ecommerce",
    label: "E-Ticaret Ürün Kartı",
    blurb: "Trendyol, Hepsiburada, Amazon ve N11 uyumlu başlık, madde işaretli açıklama, arama kelimeleri ve soru yanıtı.",
    fileStem: "urun-karti",
    fields: [
      {
        name: "productName",
        label: "Ürün adı",
        placeholder: "Pamuklu bebek battaniyesi",
        kind: "text",
      },
      {
        name: "market",
        label: "Hedef satış kanalı",
        placeholder: "Kanal seç...",
        kind: "select",
        options: ECOMMERCE_MARKETS.map((market) => ({ value: market.id, label: market.label })),
      },
      {
        name: "brand",
        label: "Marka (opsiyonel)",
        placeholder: "SoftHome",
        kind: "text",
        optional: true,
      },
      {
        name: "category",
        label: "Kategori (bilmiyorsan boş bırak — biz buluruz)",
        placeholder: "Kategoriyi yaz (veya boş bırak)...",
        kind: "text",
        optional: true,
      },
      {
        name: "targetAudience",
        label: "Hedef kitle / kullanım alanı (opsiyonel — ör. 0-3 yaş bebek, günlük kullanım)",
        placeholder: "0-3 yaş bebek, günlük ev kullanımı",
        kind: "text",
        optional: true,
      },
      {
        name: "features",
        label: "Temel özellikler",
        placeholder: "Ürünün temel özelliklerini buraya yaz...",
        kind: "textarea",
      },
    ],
    cta: null,
  },
  {
    id: "proposal",
    label: "Müşteri Teklif Yazıcı",
    blurb: "İş ilanından kapsam, teslimat adımları ve güven veren teklif metni.",
    fileStem: "teklif",
    fields: [
      {
        name: "jobPost",
        label: "Müşteri ilanı veya ihtiyacı",
        placeholder: "Kapsamı, teslimi ve varsa bütçeyi yazın...",
        kind: "textarea",
      },
      {
        name: "expertise",
        label: "Senin uzmanlığın",
        placeholder: "Örn. KOBİ e-ticaret altyapısı ve ERP entegrasyonu",
        kind: "text",
      },
      {
        name: "deliveryMode",
        label: "Belge türü",
        placeholder: "Belge türü seç...",
        kind: "select",
        options: [
          { value: "standard", label: "Hizmet & Proje Teklifi (Standart)" },
          { value: "b2b", label: "Sözleşme Eki & Teknik Şartname (B2B)" },
          { value: "summary", label: "Hızlı Fiyat / Kapsam Özeti (Tek Sayfa)" },
        ],
      },
      {
        name: "senderCompany",
        label: "Teklif veren firma / unvan (opsiyonel)",
        placeholder: "Örn. Yetkin Dijital Çözümler Ltd. Şti.",
        kind: "text",
        optional: true,
      },
      {
        name: "clientCompany",
        label: "Müşteri firma / kurum (opsiyonel)",
        placeholder: "Örn. Anadolu Metal A.Ş.",
        kind: "text",
        optional: true,
      },
      {
        name: "budgetOrTimeline",
        label: "Bütçe aralığı ve teslim süresi (opsiyonel — ör. 45.000 TL + KDV, 3 hafta)",
        placeholder: "45.000 TL + KDV, 3 hafta",
        kind: "text",
        optional: true,
      },
    ],
    cta: null,
  },
  {
    id: "grant",
    label: "Hibe Proje Dosyası",
    blurb: "İl, NACE ve yatırım odağına göre açık çağrılar listelenir. Yazdırılabilir proje taslağı çıkar.",
    fileStem: "proje-dosyasi",
    fields: [
      {
        name: "businessName",
        label: "İşletme adı",
        placeholder: "İşletme adını yaz...",
        kind: "text",
      },
      {
        name: "freelancerName",
        label: "Yetkili / girişimci adı",
        placeholder: "Adını yaz...",
        kind: "text",
      },
      {
        name: "provinceCode",
        label: "İl",
        placeholder: "İl seç...",
        kind: "select",
        options: GRANT_PROVINCES.map((row) => ({ value: row.code, label: row.name })),
      },
      {
        name: "audience",
        label: "İşletme türü",
        placeholder: "Tür seç...",
        kind: "select",
        options: GRANT_AUDIENCES.map((row) => ({ value: row.id, label: row.label })),
      },
      {
        name: "naceGroup",
        label: "NACE grubu",
        placeholder: "Sektör seç...",
        kind: "select",
        options: GRANT_NACE_GROUPS.map((row) => ({ value: row.id, label: row.label })),
      },
      {
        name: "investmentFocus",
        label: "Yatırım odağı",
        placeholder: "Odak seç...",
        kind: "select",
        options: GRANT_INVESTMENT_FOCI.map((row) => ({ value: row.id, label: row.label })),
      },
      {
        name: "employeeCount",
        label: "Çalışan sayısı",
        placeholder: "Çalışan sayısını yaz...",
        kind: "text",
      },
      {
        name: "companyAgeYears",
        label: "Şirket yaşı (yıl)",
        placeholder: "Şirket yaşını yaz...",
        kind: "text",
      },
      {
        name: "rdMaturityLevel",
        label: "Ar-Ge olgunluğu",
        placeholder: "Düzey seç...",
        kind: "select",
        options: GRANT_RD_LEVELS.map((row) => ({ value: row.id, label: row.label })),
      },
      {
        name: "exportActive",
        label: "İhracat",
        placeholder: "Seç...",
        kind: "select",
        options: YES_NO,
      },
      {
        name: "patent",
        label: "Patent veya faydalı model",
        placeholder: "Seç...",
        kind: "select",
        options: YES_NO,
      },
      {
        name: "project",
        label: "Proje",
        placeholder: "İş fikrini buraya yaz...",
        kind: "textarea",
      },
      {
        name: "scheduleWindows",
        label: "Ay aralığı (isteğe bağlı)",
        placeholder: "hazirlik 1-2\nuygulama 3-6",
        kind: "textarea",
        optional: true,
      },
      {
        name: "investmentAmounts",
        label: "Kalem tutarı, tam lira (isteğe bağlı)",
        placeholder: "PERSONEL 1000\nALET_TECHIZAT 1000",
        kind: "textarea",
        optional: true,
      },
    ],
    cta: {
      href: "/panel/hibe",
      label: "YetkinHibe proje dosyasını aç",
    },
  },
  {
    id: "tetkik",
    label: "Web Site Analizi",
    blurb:
      "Sitenin SEO uyumunu, ikna gücünü ve dönüşüm performansını analiz eder; eksikleri hazır çözümlerle sunar.",
    fileStem: "site-tetkik",
    fields: [
      {
        name: "url",
        label: "Site adresi",
        placeholder: "https://ornek-dukkan.com",
        kind: "text",
      },
    ],
    cta: null,
  },
  {
    id: "dukkan",
    label: DUKKAN_TOOL_LABEL,
    blurb:
      "Tek tıkla kurumsal veya vitrin web sitesi kurar. Seviyeni seç (Basit, Standart, Kurumsal). Basit önizleme ücretsizdir; HTML/ZIP indirmek hak veya kredi harcar. Standart ve Kurumsal da filigranlı önizlenir; temiz indirme satın almayla açılır.",
    fileStem: "web-site",
    fields: [
      {
        name: "businessName",
        label: "İşletme adı",
        placeholder: "İşletme adın",
        kind: "text",
      },
      {
        name: "sector",
        label: "Sektör",
        placeholder: "Sektör seç",
        kind: "select",
        options: DUKKAN_SECTORS.map((sector) => ({ value: sector.id, label: sector.label })),
      },
      {
        name: "level",
        label: "Site Seviyesi",
        placeholder: "Seviye seç",
        kind: "select",
        options: DUKKAN_LEVELS.map((level) => ({ value: level.id, label: `${level.label} — ${level.summary}` })),
      },
      {
        name: "place",
        label: "Şehir / ilçe",
        placeholder: "İlçe, Şehir",
        kind: "text",
      },
      {
        name: "whatsapp",
        label: "WhatsApp",
        placeholder: "05XX XXX XX XX",
        kind: "text",
      },
      {
        name: "services",
        label: "Hizmetler",
        placeholder: "Hizmet adı 1\nHizmet adı 2\nHizmet adı 3",
        kind: "textarea",
      },
      {
        name: "packages",
        label: "Vitrin paketleri (isteğe bağlı · Standart ve Kurumsal)",
        placeholder: "Paket adı | Kapsam | Fiyat veya Teklif\nÖzel Paket | Detaylı kapsam | Teklif al",
        kind: "textarea",
        optional: true,
      },
      {
        name: "hours",
        label: "Çalışma saatleri (isteğe bağlı)",
        placeholder: "Hafta içi 09:00–18:00",
        kind: "text",
        optional: true,
      },
      {
        name: "faq",
        label: "Kısa SSS (isteğe bağlı · Standart ve Kurumsal)",
        placeholder: "Soru | Kısa cevap\nRandevu veya teslimat nasıl işler? | WhatsApp üzerinden hızlıca planlanır.",
        kind: "textarea",
        optional: true,
      },
      {
        name: "reviews",
        label: "Müşteri yorumları (isteğe bağlı · Standart ve Kurumsal)",
        placeholder: "Müşteri adı | Kısa yorum\nİsim S. | Hızlı iletişim ve özenli hizmet.",
        kind: "textarea",
        optional: true,
      },
      {
        name: "heroImage",
        label: "Vitrin Görseli / Logo (İsteğe Bağlı)",
        placeholder: "https://... veya cihazdan görsel yükle",
        kind: "text",
        optional: true,
      },
      {
        name: "location",
        label: "Açık Adres veya Google Haritalar Linki (İsteğe Bağlı)",
        placeholder: "Bağdat Cad. No: 42, Kadıköy veya https://maps.app.goo.gl/...",
        kind: "text",
        optional: true,
      },
      {
        name: "email",
        label: "E-posta adresi (isteğe bağlı)",
        placeholder: "info@isletmen.com",
        kind: "text",
        optional: true,
      },
      {
        name: "tone",
        label: "Ton",
        placeholder: "Ton seç",
        kind: "select",
        options: DUKKAN_TONES.map((tone) => ({ value: tone.id, label: tone.label })),
      },
    ],
    cta: { href: "/panel/e-ticaret", label: "E-Ticaret Mağazası Aç" },
  },
  {
    id: "mobil",
    label: MOBIL_TOOL_LABEL,
    blurb:
      "İşletme bilgilerinden telefonda ana ekrana eklenebilir vitrin üretir. Tek tıkla WhatsApp ve arama aksiyonu ile alt navigasyon çubuğu hazır gelir; teknik PWA paketi (manifest.json, HTML ve ZIP) indirme adımındadır. Telefon önizlemesi ücretsizdir; indirmek hak veya kredi harcar.",
    fileStem: "mobil-vitrin",
    fields: [
      {
        name: "businessName",
        label: "İşletme adı",
        placeholder: "Karaoğlu Fırın",
        kind: "text",
      },
      {
        name: "sector",
        label: "Sektör",
        placeholder: "Sektör seç",
        kind: "select",
        options: DUKKAN_SECTORS.map((sector) => ({ value: sector.id, label: sector.label })),
      },
      {
        name: "place",
        label: "Şehir / ilçe",
        placeholder: "Kadıköy, İstanbul",
        kind: "text",
      },
      {
        name: "whatsapp",
        label: "WhatsApp",
        placeholder: "0532 000 00 00",
        kind: "text",
      },
      {
        name: "services",
        label: "Hizmetler",
        placeholder: "Taze ekmek\nPoğaça\nSimit",
        kind: "textarea",
      },
      {
        name: "hours",
        label: "Çalışma saatleri (isteğe bağlı)",
        placeholder: "Hafta içi 08:00–20:00",
        kind: "text",
        optional: true,
      },
      {
        name: "tone",
        label: "Ton",
        placeholder: "Ton seç",
        kind: "select",
        options: DUKKAN_TONES.map((tone) => ({ value: tone.id, label: tone.label })),
      },
    ],
    cta: null,
  },
  {
    id: "reklam",
    label: "Reklam Metni Paketi",
    blurb: "Üç metin seçeneği, Google/Meta CSV ve bütçe dağılımı. Metin karakter sınırına sığar.",
    fileStem: REKLAM_FILE_STEM,
    fields: [
      {
        name: "businessName",
        label: "İşletme adı",
        placeholder: "Karaoğlu Fırın",
        kind: "text",
      },
      {
        name: "sector",
        label: "Sektör",
        placeholder: "Sektör seç",
        kind: "select",
        options: DUKKAN_SECTORS.map((sector) => ({ value: sector.id, label: sector.label })),
      },
      {
        name: "place",
        label: "Hedef şehir / bölge",
        placeholder: "Kadıköy, İstanbul",
        kind: "text",
      },
      {
        name: "aim",
        label: "Kampanya amacı",
        placeholder: "Amaç seç",
        kind: "select",
        options: REKLAM_AIMS.map((aim) => ({ value: aim.id, label: aim.label })),
      },
      {
        name: "offer",
        label: "Öne çıkan teklif",
        placeholder: "İkinci poğaça bedava",
        kind: "textarea",
      },
      {
        name: "budgetTl",
        label: "Aylık bütçe (TL, isteğe bağlı)",
        placeholder: "1000",
        kind: "text",
        optional: true,
      },
    ],
    cta: null,
  },
  {
    id: "pazaryeri",
    label: "Pazaryeri Ürün Listesi",
    blurb:
      "En çok 25 ürün. Satır kutularıyla ekle (Ad, Marka, Fiyat, Stok); arka planda mevcut ürün satırı formatına çevrilir. CSV, Word ve PDF iner.",
    fileStem: "pazaryeri-katalog",
    fields: [
      {
        name: "market",
        label: "Pazaryeri",
        placeholder: "Pazaryeri seç",
        kind: "select",
        options: PAZARYERI_MARKETS.map((market) => ({ value: market.id, label: market.label })),
      },
      {
        name: "products",
        label: "Ürün satırları",
        placeholder:
          "Pamuklu battaniye | SoftHome | 1499 | 25\nKategori: Anne ve bebek\nRenk: Ekru",
        kind: "textarea",
      },
    ],
    cta: null,
  },
  {
    id: "studio-photo",
    label: "Görsel & Ürün Stüdyosu",
    blurb: "Pazaryeri standardına gerçek ürün görseli, SEO alt metni ve stüdyo paketi (.png / .zip).",
    fileStem: "gorsel-studyo",
    fields: [
      {
        name: "productName",
        label: "Ürün adı",
        placeholder: "Pamuklu bebek battaniyesi",
        kind: "text",
      },
      {
        name: "features",
        label: "Temel özellikler",
        placeholder: "100×100 cm, yıkanabilir, ekru",
        kind: "textarea",
      },
      {
        name: "scene",
        label: "Görsel nerede yayınlanacak?",
        placeholder: "Trendyol, Amazon veya Instagram",
        kind: "select",
        options: STUDIO_SCENES.map((scene) => ({ value: scene.value, label: scene.label })),
      },
      {
        name: "galleryCount",
        label: "Çekim planı kare sayısı (1 ana görsel + plan)",
        placeholder: "Adet seç",
        kind: "select",
        options: STUDIO_GALLERY_COUNTS,
      },
    ],
    cta: null,
  },
  {
    id: "technical-drawing",
    label: "Ölçülü Ürün Şeması",
    blurb: "İmalatçıya verilecek ölçülü şema. İndirmede SVG, DXF ve PDF çıkar.",
    fileStem: "olcu-semasi",
    fields: [
      {
        name: "productName",
        label: "Ürün adı",
        placeholder: "Meşe raf",
        kind: "text",
      },
      {
        name: "widthMm",
        label: "Genişlik (mm)",
        placeholder: "120",
        kind: "text",
      },
      {
        name: "heightMm",
        label: "Yükseklik (mm)",
        placeholder: "80",
        kind: "text",
      },
      {
        name: "depthMm",
        label: "Derinlik (mm)",
        placeholder: "40",
        kind: "text",
      },
      {
        name: "material",
        label: "Malzeme & kalınlık (isteğe bağlı)",
        placeholder: "Kayın kontraplak 18 mm",
        kind: "text",
        optional: true,
      },
      {
        name: "tolerance",
        label: "Genel tolerans (isteğe bağlı)",
        placeholder: "±0.5 mm",
        kind: "text",
        optional: true,
      },
      {
        name: "steps",
        label: "Montaj / işlem adımları (isteğe bağlı)",
        placeholder: "Ayağı yuvaya oturt\nVidayı sık",
        kind: "textarea",
        optional: true,
      },
    ],
    cta: null,
  },
  {
    id: "saas-builder",
    label: "Web Widget'ı (Site Eklentisi)",
    blurb:
      "Kargo, kâr, fiyat, sipariş, randevu, sayaç ve SSS için sekiz hazır araç. Ne istediğini yaz, önizle ve indir.",
    fileStem: "mini-saas",
    fields: [
      {
        name: "platform",
        label: "Siten hangi sistemde?",
        placeholder: "Sitenin sistemini seç",
        kind: "select",
        options: SAAS_PLATFORMS,
      },
      {
        name: "feature",
        label: "İstediğin özellik / bileşen",
        placeholder: "Örn. kargo desi, kâr marjı, randevu formu, SSS asistanı…",
        kind: "textarea",
      },
      {
        name: "widget",
        label: "Hazır araç",
        placeholder: "Araç seç (boş bırakırsan yazdığından seçilir)",
        kind: "select",
        options: SAAS_WIDGETS,
      },
      {
        name: "title",
        label: "Başlık",
        placeholder: "Kargo desi hesabı",
        kind: "text",
      },
      {
        name: "detail",
        label: "Açıklama veya bitiş / adres",
        placeholder: "Sayaç için 2026-12-31, API için https://ornek.com/stok.json",
        kind: "textarea",
      },
    ],
    cta: null,
  },
] as const;

export function tezgahToolById(id: string): TezgahTool | null {
  return TEZGAH_TOOLS.find((tool) => tool.id === id) ?? null;
}

/** Vitrin ve sekme adresi. Yalnız katalog kimliği. */
export function tezgahToolHref(id: TezgahToolId): string {
  return `${TEZGAH_PATH}?tool=${id}`;
}

/** Çalışma odası görev kimliği. Kısa veya yabancı değer düşer. */
export function readDeskTaskId(raw: string | null | undefined): string {
  const task = (raw ?? "").trim();
  return /^[A-Za-z0-9_-]{8,80}$/.test(task) ? task : "";
}

/** Sekme adresi. Geçerli görev kimliği varsa teslimat köprüsü eklenir. */
export function tezgahDeskHref(id: TezgahToolId, deskTaskId: string): string {
  const href = tezgahToolHref(id);
  const task = readDeskTaskId(deskTaskId);
  if (!task) {
    return href;
  }
  return `${href}&desk=${encodeURIComponent(task)}`;
}

/**
 * Google dönüş yolu. Auth `next` sorguyu düşürür; çapa allowlist’te kalır.
 * Örnek: `/tezgah#tetkik`.
 */
export function tezgahToolAnchorPath(id: TezgahToolId): string {
  return `${TEZGAH_PATH}#${id}`;
}

/** Boş veya yabancı değer `null`. `hibe` hibe dosyası kimliğidir. */
export function parseTezgahToolParam(raw: string | null | undefined): TezgahToolId | null {
  const value = (raw ?? "").trim();
  if (!value) {
    return null;
  }
  if (value === "hibe") {
    return "grant";
  }
  for (const id of TEZGAH_TOOL_IDS) {
    if (id === value) {
      return id;
    }
  }
  return null;
}

/**
 * Eski tezgâh sekmeleri. Hibe dosyası proje sekmesine gider.
 *
 * B2: **e-ticaret ürün kartı artık taşınmaz** — masada, kayıtsız çalışır. Eski
 * `/tezgah?tool=ecommerce` bağlantısı `/panel/e-ticaret?sekme=havuz`'a (oturum
 * duvarı) düşüyordu; "kayıt gerekmez" vaadinin ortasında duvar.
 */
export function tezgahRelocatedOsHref(
  raw: string | null | undefined,
): "/panel/hibe?sekme=proje" | null {
  const parsed = parseTezgahToolParam(raw);
  if (parsed === "grant") {
    return "/panel/hibe?sekme=proje";
  }
  return null;
}

/** Sekme şeridindeki araç. Taşınmış veya boş sorgu Web Site Analizi'nde kalır. */
export function resolveTezgahDeskTool(raw: string | null | undefined): TezgahDeskToolId {
  const parsed = parseTezgahToolParam(raw);
  if (parsed && isTezgahDeskTool(parsed)) {
    return parsed;
  }
  return TEZGAH_DESK_DEFAULT;
}

export function readTezgahPrefill(
  toolId: TezgahToolId,
  params: { get(name: string): string | null },
): Record<string, string> {
  const tool = tezgahToolById(toolId);
  if (!tool) {
    return {};
  }
  const next: Record<string, string> = {};
  for (const field of tool.fields) {
    const raw = params.get(field.name);
    if (raw == null) {
      continue;
    }
    const value = raw.trim().slice(0, 2000);
    if (!value) {
      continue;
    }
    if (field.kind === "select") {
      if ((field.options ?? []).some((option) => option.value === value)) {
        next[field.name] = value;
      }
      continue;
    }
    if (value.length >= 1) {
      next[field.name] = value;
    }
  }
  return next;
}

/**
 * Faz 3 / S-01 — kredi dili.
 *
 * Misafir hattı günlük kalır (`"Bugünkü ücretsiz hakkın: 2 / 3"`).
 * Üye hattı "üretim hakkı" der. "Kredi" sözü yalnız satın alma ekranındadır.
 */
export function tezgahQuotaLine(remaining: number, limit: number): string {
  return `Kalan üretim hakkı: ${remaining} / ${limit}`;
}

/**
 * Pro rozeti. 30 günlük paket dilidir; "aylık abonelik" demez.
 */
export function tezgahProQuotaLine(remaining: number, limit: number): string {
  return `30 günlük paket · kalan üretim hakkı ${remaining} / ${limit}`;
}

/** Misafir hattı satırı. Günlük tavan gerçekten günlüktür; aylık denmez. */
export function tezgahGuestQuotaLine(remaining: number, limit: number): string {
  return `Bugünkü ücretsiz hakkın: ${remaining} / ${limit}`;
}

/**
 * Aktif sekmenin rozet metni. Kota dışı araçlarda sayaç gösterilmez.
 * `guest` verilmezse üye/dolaşım satırı basılır (eski çağrılar için güvenli varsayılan).
 */
export function tezgahPoolQuotaLine(
  pool: TezgahToolPool,
  remaining: number,
  limit: number,
  guest = false,
): string {
  if (pool === "free_template") {
    // Şablon araçlarında önizleme ücretsizdir; "Sınırsız" denmez, indirme hak/kredi harcar.
    return TEZGAH_TEMPLATE_QUOTA_LINE;
  }
  if (isTezgahQuotaExemptPool(pool)) {
    return TEZGAH_UNLIMITED_QUOTA_LINE;
  }
  if (pool === "tetkik") {
    if (remaining <= 0) {
      return "0 / 1 — tekil kredi gerekli";
    }
    return `Kalan ücretsiz analiz hakkın: ${remaining} / ${limit}`;
  }
  return guest ? tezgahGuestQuotaLine(remaining, limit) : tezgahQuotaLine(remaining, limit);
}

/**
 * Havuz satırı + hat bilgisi. `lane` verildiğinde Pro hattı kendi dilini basar;
 * yönetici / sınırsız ve tekil kredi 1/1 yer tutucusunu basmaz.
 * `lane` yoksa (eski çağrılar) üye kredi satırı korunur.
 */
export function tezgahPoolQuotaLineForLane(
  pool: TezgahToolPool,
  remaining: number,
  limit: number,
  lane?: string,
  guest = false,
  unlimited = false,
): string {
  if (pool === "free_template") {
    return TEZGAH_TEMPLATE_QUOTA_LINE;
  }
  if (isTezgahQuotaExemptPool(pool)) {
    return TEZGAH_UNLIMITED_QUOTA_LINE;
  }
  if (lane === "admin" || unlimited) {
    return lane === "admin" ? TEZGAH_ADMIN_QUOTA_LINE : TEZGAH_UNLIMITED_QUOTA_LINE;
  }
  if (lane === "credit") {
    return `Tekil kredi · kalan ${remaining}`;
  }
  if (lane === "pro") {
    if (pool === "tetkik") {
      return `Ömür boyu analiz hakkı · kalan ${remaining}`;
    }
    return tezgahProQuotaLine(remaining, limit);
  }
  return tezgahPoolQuotaLine(pool, remaining, limit, guest);
}

export function tezgahToolQuotaLine(
  toolId: TezgahToolId,
  remaining: number,
  limit: number,
  guest = false,
): string {
  return tezgahPoolQuotaLine(tezgahPoolForTool(toolId), remaining, limit, guest);
}

/** Araç satırı + hat. Pro hattı ücretsiz sayaç dilini basmaz (B-02). */
export function tezgahToolQuotaLineForLane(
  toolId: TezgahToolId,
  remaining: number,
  limit: number,
  lane?: string,
  guest = false,
  unlimited = false,
): string {
  return tezgahPoolQuotaLineForLane(
    tezgahPoolForTool(toolId),
    remaining,
    limit,
    lane,
    guest,
    unlimited,
  );
}

export const TEZGAH_SEAL_LABEL = "YetkinCV ile Doğrula →" as const;

const TEZGAH_SEAL_HREF = "/career#yetkincv" as const;

const TEZGAH_SEAL_PATHS: Record<TezgahToolId, typeof TEZGAH_SEAL_HREF> = {
  ecommerce: TEZGAH_SEAL_HREF,
  proposal: TEZGAH_SEAL_HREF,
  grant: TEZGAH_SEAL_HREF,
  tetkik: TEZGAH_SEAL_HREF,
  dukkan: TEZGAH_SEAL_HREF,
  mobil: TEZGAH_SEAL_HREF,
  reklam: TEZGAH_SEAL_HREF,
  pazaryeri: TEZGAH_SEAL_HREF,
  "studio-photo": TEZGAH_SEAL_HREF,
  "technical-drawing": TEZGAH_SEAL_HREF,
  "saas-builder": TEZGAH_SEAL_HREF,
};

/** Çıktının YetkinCV mühür masası. Akademi sınav yolu kapalıdır. */
export function tezgahSealPath(tool: TezgahToolId, outputId?: string | null): string {
  const base = TEZGAH_SEAL_PATHS[tool];
  const id = outputId?.trim() ?? "";
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) {
    return base;
  }
  return `/career?fromOutput=${encodeURIComponent(id)}#yetkincv`;
}
