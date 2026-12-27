import { FREE_QUOTA_PUBLIC_LINE } from "@/lib/copy/free-quota";
import { TEZGAH_PRO_MONTHLY_CREDITS } from "@/lib/tezgah/catalog";

/**
 * SEM / Google Ads Kalite Puanı — hedef anahtar kelime SSOT.
 * Görünür H1–H3, meta/OG ve FAQ bu listedeki tam dizgileri taşır.
 * Üçüncü taraf piksel buradan basılmaz (KVKK çerez metni).
 */

/**
 * Kök layout / Ads kalite puanı — aktif ticari ürün niyetleri.
 */
export const SEM_LANDING_KEYWORDS = [
  "akıllı iş araçları",
  "kobi iş paneli",
  "e-ticaret yönetim paneli",
  "kosgeb hibe bulucu",
  "teklif ve ürün metni",
  "aday değerlendirme testi",
] as const;

/** SERP ve katalog kartı tavanı — aynı iddia, kısa. Mühürlü `course-registry` bu dizgeyi taşır. */
export const OFFICE_AI_SEAL_PROOF_SHORT =
  "Sertifika: 8 ders + 10 soru / 70." as const;

export type SemLandingKeyword = (typeof SEM_LANDING_KEYWORDS)[number];

export type LandingFaqItem = {
  question: string;
  answer: string;
};

const FAQ = {
  visa: {
    question: "YetkinCV Onaylı Yetenek Rozeti nedir?",
    answer:
      "YetkinCV vaka testi doğrulanmış rozeti üretir; Kariyer Kartı bu rozeti ve kanıtları herkese açık doğrulama sayfasında (/vize) gösterir.",
  },
} as const satisfies Record<string, LandingFaqItem>;

/** Kök iniş SSS — dört çözüm alanı. */
export const HOME_LANDING_FAQ: readonly LandingFaqItem[] = [
  {
    question: "Tezgâh ile ne üretebilirim?",
    answer:
      `${FREE_QUOTA_PUBLIC_LINE}. Teklif, ürün kartı, e-posta ve rapor bu haktan çıkar. Tezgâh Pro 30 günde ${TEZGAH_PRO_MONTHLY_CREDITS} üretime çıkar.`,
  },
  {
    question: "E-ticaret yönetimi neyi tek ekranda toplar?",
    answer:
      "Pazaryeri siparişleri, stok ve kârlılık aynı hesapta izlenir. Mağaza ürünü ve kanal entegrasyonu lisansla açılır; tutar fiyatlandırma sayfasındadır.",
  },
  {
    question: "Hibe ve teşvik bulucu nasıl çalışır?",
    answer:
      "Firma profilini gir, açık KOSGEB, TÜBİTAK ve diğer destek çağrılarıyla ön uyumunu ücretsiz tara. Tam proje dosyası ayrı ve ücretlidir. Başvurunun sonucuna kurum karar verir.",
  },
  {
    question: "YetkinCV ve İK eleme işverene ne gösterir?",
    answer:
      "Aday testi çevrim içi çözer. Paylaşılabilir skor ve beceri kırılımı oluşur; CV metni kamu sayfasında görünmez.",
  },
];

const YETKINCV_FAQ = {
  score: {
    question: "YetkinCV puanı nasıl oluşur?",
    answer:
      "CV özetini yapıştırır, seçtiğin uzmanlıkta uygulamalı vaka testini çözersin. Puan 0–100 otomatik hesaplanır.",
  },
  verify: {
    question: "İşveren YetkinCV puanını nasıl doğrular?",
    answer:
      "Paylaştığın Kariyer Kartı bağını (/vize) açar. Kayıt varsa skor ve beceri kırılımı görünür.",
  },
  practice: {
    question: "YetkinCV puanını nasıl yükseltirim?",
    answer:
      "30/60/90 planı pratik vakayı Tezgâh, e-ticaret paneli ve YetkinHibe üzerine yazar.",
  },
} as const satisfies Record<
  string,
  LandingFaqItem
>;

export const CAREER_LANDING_FAQ: readonly LandingFaqItem[]
= [
  YETKINCV_FAQ.score,
  YETKINCV_FAQ.verify,
  YETKINCV_FAQ.practice,
];

export const VIZE_LANDING_FAQ: readonly LandingFaqItem[]
= [FAQ.visa, YETKINCV_FAQ.verify];
