import { YETKIN_BRAND } from "@/lib/copy/brand";
import { MEMBER_QUOTA_EMPTY_LINE } from "@/lib/copy/free-quota";
import { ANASAYFA_NAV_LABEL } from "@/lib/copy/platform-discovery";

/** Rail SEN aksı — Dashboard kokpiti. Müze sen-voice kopyalanmaz. */

const WELCOME_TITLE = "Hoş Geldin";
const OVERVIEW_TITLE = ANASAYFA_NAV_LABEL;

/** Rol / sistem sabitleri (`SUPER_ADMIN`, `ADMIN`, `USER`) isim sayılmaz. */
const ROLE_CODE_TOKEN = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$|^[A-Z]{2,}$/;

function greetingGivenName(displayName: string | null | undefined): string | null {
  const trimmed = displayName?.trim();
  if (!trimmed) {
    return null;
  }
  const [first] = trimmed.split(/\s+/);
  if (!first || first.includes("@")) {
    return null;
  }
  // UPPER_SNAKE_CASE veya tamamen büyük harfli rol kodları karşılama ismine girmez.
  if (ROLE_CODE_TOKEN.test(first)) {
    return null;
  }
  return first;
}

/** Oturum varsa karşılama; isim varsa kişiselleşir. Misafirde genel bakış. */
export function dashboardWelcomeTitle(input: {
  signedIn: boolean;
  displayName?: string | null;
}): string {
  if (!input.signedIn) {
    return OVERVIEW_TITLE;
  }
  const given = greetingGivenName(input.displayName);
  return given ? `${WELCOME_TITLE}, ${given}` : WELCOME_TITLE;
}

export const DASHBOARD_SEN = {
  eyebrow: ANASAYFA_NAV_LABEL,
  title: WELCOME_TITLE,
  overviewTitle: OVERVIEW_TITLE,
  welcomeTitle: dashboardWelcomeTitle,
  description:
    "E-Ticaret, Tezgâh, hibe ve kariyer adımların tek güvenli çalışma alanında.",
  /** Karşılama başlığının yanında — açık odaları tek bakışta toplar. */
  welcomeLead: "E-Ticaret, YetkinHibe, Tezgâh, kariyer ve kurumsal İK adımların tek ekranda.",
  featured:
    "E-ticaret mağazanı panelden yönetirsin. Hibe dosyanı YetkinHibe’de, 30 günlük kariyer planını Kariyer’de açarsın.",
  /** Oturumsuz çalışma alanı — kişisel nabız yok. */
  publicPanel: {
    eyebrow: "Çalışma alanı",
    title: OVERVIEW_TITLE,
    lead: `${YETKIN_BRAND} E-Ticaret, Tezgâh, YetkinHibe ve YetkinCV adımlarını tek çalışma alanında toplar. Giriş yapmadan bu genel özeti görürsün; giriş yapınca kişisel özetin açılır.`,
    featuresTitle: "Öne çıkanlar",
    features: [
      {
        title: "E-Ticaret",
        body: "Trendyol, Hepsiburada, Amazon TR ve N11 sipariş ve stoğunu tek panelden yönetirsin.",
        href: "/e-ticaret",
        cta: "E-Ticaret’i aç",
      },
      {
        title: "Tezgâh",
        body: "Ürün açıklaması, Web Site Analizi ve satış metni araçlarını açık kotayla denersin.",
        href: "/tezgah",
        cta: "Tezgâhı aç",
      },
      {
        title: "YetkinHibe",
        body: "Firma profiline göre uygun hibe çağrılarını ücretsiz ön taramayla görürsün; tam proje dosyası ayrıdır.",
        href: "/hibe",
        cta: "Hibeyi aç",
      },
      {
        title: "YetkinCV",
        body: "Uygulamalı testle doğrulanmış puan, rozet ve paylaşılabilir Kariyer Kartı alırsın.",
        href: "/career",
        cta: "Kariyeri aç",
      },
    ],
    summaryTitle: "Sistem özeti",
    summary: [
      "E-Ticaret planları pazaryeri sipariş ve stok paneline bağlanır.",
      "Tezgâh araçları açık kotayla denenir; üretim kredisi ayrıdır.",
      "YetkinHibe ön uyum taraması ücretsizdir; tam proje dosyası ayrı ve ücretlidir.",
      "YetkinCV puanı uygulamalı testten gelir.",
      "Cüzdan, profil ve kişisel panel giriş ister.",
    ],
    loginCta: "Giriş yap",
    registerCta: "Kayıt ol",
  },
  /** Kişiselleştirilmiş Sıradaki Eylem — nabız sinyallerine göre. */
  nextBestAction: {
    eyebrow: "Sıradaki adımın",
    fallback: {
      cta: "Hibeyi aç",
    },
    /** B-03: yeni kullanıcının ilk değer anı. Kilitli odaya değil, üretime indirir. */
    firstValue: {
      body: "Henüz Tezgâh’ta çıktı üretmedin. Tek bir ihtiyaç yaz, 30 saniyede taslağını al — ücretsiz.",
      cta: "İlk çıktını üret",
    },
    freelancerWork: {
      body: "Açık örnek işin var. Tezgâhta devam et.",
      cta: "İşe dön",
    },
    freelancerOpen: {
      body: "Açık ilanın bekleyen teklif topluyor. Freelancer tezgâhını aç.",
      cta: "Teklifleri gör",
    },
    careerVisa: {
      body: "Doğrulanmış rozetin hazır. Kariyer sayfasında açıp yolunu gör.",
      cta: "Kariyer sayfasında gör",
    },
  },
  /** Girişli Genel Bakış — 2×2 komuta kartı. Misafir paneli bu sözlüğü okumaz. */
  command: {
    tezgahTitle: "Tezgâh",
    tezgahQuotaFree: "Bu ayki kredi",
    tezgahQuotaCredit: "Kalan üretim kredisi",
    tezgahQuotaPro: "Tezgâh Pro",
    tezgahQuotaUnlimited: "30 günlük paket · 500 hak",
    tezgahToolsReady: (count: number) => `${count} araç hazır`,
    tezgahCta: "Tezgâhı Aç",
    commerceTitle: "E-Ticaret",
    commerceEyebrow: "Yetkin Commerce",
    commerceCount: "Mağaza",
    commerceActive: "Açık vitrin",
    commerceNone: "Henüz mağaza açılmadı",
    commerceDraft: "Vitrin taslak",
    commerceManageCta: "Kokpiti Aç",
    commerceOpenCta: "Yeni Mağaza Aç",
    careerTitle: "Kariyer & Cüzdan",
    careerWallet: "Bakiye",
    careerPlanReady: "Doğrulanmış rozetin hazır. 30 günlük plan Kariyer'de açılır.",
    careerPlanEmpty: "Doğrulanmış rozet yok. 30 günlük plan Kariyer'de kurulur.",
    careerCta: "Kariyeri Aç",
    kurumsalTitle: "Kurumsal",
    kurumsalEyebrow: "B2B İK",
    kurumsalStat: "İlan hakkı",
    kurumsalInactive: "Paket kapalı",
    kurumsalQuotaValue: (quota: number, used: number, remaining: number) =>
      `${quota} ilan hakkından ${used} kullanıldı · ${remaining} kaldı`,
    kurumsalDetail: "İlan aç, YetkinCV ile ele, kısa listeyi dışa aktar.",
    kurumsalCta: "Kurumsal’ı Aç",
    unknown: "—",
  },
  pulse: {
    academyTitle: "Tezgâh",
    academyHrefLabel: "Tezgâhı aç",
    academyPurchase: "Satın alma",
    academyCertificate: "Sertifika",
    unavailable: "Henüz yüklenemedi",
    academyEmpty: MEMBER_QUOTA_EMPTY_LINE,
    academyEmptyCta: "Tezgâhı aç",
    careerTitle: "Kariyer",
    careerHrefLabel: "Kariyer odası",
    careerVisa: "Rozet",
    careerPortfolio: "Portföy",
    careerEmpty: "İlk etkinliğini yap, rozetini kazan!",
    careerEmptyCta: "Kariyerini aç",
    portfolioEmpty: "İlk işini ekle, portföyün burada görünsün.",
    freelancerTitle: "Freelancer",
    freelancerHrefLabel: "Freelancer odası",
    freelancerLiveHint: "Arka plan",
    freelancerOpen: "Açık ilan",
    freelancerActive: "Aktif iş",
    freelancerEscrow: (_amount: string) => "Ödeme modülü kapalı",
    freelancerEscrowInactive: "İlan ve teklif modülü pasiftir.",
  },
  walletStrip: {
    eyebrow: "Cüzdan bakiyesi",
    title: "Ana Bakiye",
    live: "Canlı bakiye",
    unbound: "Bakiye henüz yüklenmedi",
    body: "Cüzdan bakiyen platform içi dijital üretim kredisidir (ön ödemeli kullanım hakkı). Tezgâh üretimleri ve tek seferlik dosyalar bu bakiyeyle ödenir.",
    openCta: "Cüzdanı aç",
    escrowLabel: "Pasif kilit",
    escrowHint: "Freelancer kabulü bu bakiyeyi kullanmaz.",
    escrowEmpty: "Aktif kilit yok",
    escrowCta: "Cüzdanı aç",
  },
} as const;
