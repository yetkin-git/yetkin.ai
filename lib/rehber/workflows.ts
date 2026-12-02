/**
 * /rehber — Görsel İş Akış ve Kurulum Merkezi verisi.
 *
 * Makale gövdesi burada durmaz. Her modül için uçtan uca kurulum adımları:
 * adım numarası, tahmini süre, somut girdi → çıktı, kritik ipucu, örnek önizleme
 * ve (oturumlu kullanıcıda) aksiyon butonu.
 * Tutar, kota ve süre uydurulmaz; canlı sabitler kendi evinden (`lib/tezgah/catalog`,
 * `lib/commerce/subscription-lifecycle`) okunur. Bu dosya yalnız akış iskeletidir.
 *
 * Oturumsuz ziyaretçiye adım içinde `/register` duvarı basılmaz: korumalı adımda
 * `samplePreview` gösterilir; açık araçta "kayıt gerekmez" bağı vardır. Tek ana
 * davet kartı modülün en altında durur (`invite`).
 */

import type { Route } from "next";
import {
  TRIAL_HONESTY_LINE,
  TRIAL_INPUT_LINE,
  TRIAL_VERIFY_AMOUNT_LABEL as TRIAL_VERIFY_AMOUNT_LABEL_SSOT,
} from "@/lib/pricing/trial-copy";
import { formatMinorCompact } from "@/lib/kernel/money/format";
import { buildCitizenRegisterHref } from "@/lib/kernel/auth/redirects";
import { isProtectedCitizenPath } from "@/lib/kernel/security/edge-guard";
import { TEZGAH_GUEST_DAILY_LIMIT } from "@/lib/tezgah/catalog";
import { KURUMSAL_JOBS_PER_LICENSE } from "@/lib/sales/kurumsal-screening-purpose";

/** Akış şeridinde basılan modül kimliği. Rota değildir; canlı sinyal anahtarıdır. */
export type WorkflowModuleId = "ecommerce" | "hibe" | "tezgah" | "career" | "kurumsal";

export type WorkflowStep = {
  /** 1'den başlayan adım numarası — şeritte rozet olarak basılır. */
  order: number;
  title: string;
  /** "≈ 2 dk" biçiminde okunur süre. Uydurma dakika değil, kurulum temposu. */
  duration: string;
  /** Somut girdi → çıktı. Tek cümle; pazarlama cümlesi değil. */
  input: string;
  output: string;
  /** Ön koşul veya kritik ipucu. Boş bırakılmaz: her adımın bir tuzağı vardır. */
  tip: string;
  /**
   * Üye olmadan görülebilen örnek ekran çıktısı (1–2 satır).
   * Oturumsuz ziyaretçide korumalı adımın yerine basılır.
   */
  samplePreview: string;
  /** Ürün hedefi. Ham korumalı adres basılmaz; `workflowStepHref` çevirir. */
  href: Route;
  cta: string;
  /** Buton ikincil mi (outline) yoksa birincil mi basılsın. */
  emphasis?: "primary" | "outline";
};

/** Modülün en altındaki tek ana davet — satış spam'i değil, sıcak özet. */
export type WorkflowInvite = {
  headline: string;
  cta: string;
};

export type WorkflowModule = {
  id: WorkflowModuleId;
  /** Modül adı — sekme etiketi. */
  label: string;
  /** Kısa açıklama; akış başlığının altında durur. */
  blurb: string;
  /** Modülün kanonik giriş adresi. */
  href: Route;
  /** Modülün sunduğu sonuç — akış bittiğinde elde kalan. */
  outcome: string;
  /** Oturumsuz ziyaretçi için tek ana CTA. */
  invite: WorkflowInvite;
  steps: readonly WorkflowStep[];
};

/**
 * Sembolik kart doğrulama bedeli — tek SSOT `lib/pricing/trial-copy.ts`.
 * Bu dosya tutar hesaplamaz, yalnız SSOT etiketini yeniden dışa açar.
 */
export const TRIAL_VERIFY_AMOUNT_LABEL = TRIAL_VERIFY_AMOUNT_LABEL_SSOT;

/**
 * Deneme sonrası yenileme etiketi katalogdan okunur; satır yoksa `null`.
 * Bu dosya tutar uydurmaz.
 */
export function trialRenewalAmountLabel(catalogAmountMinor: number | null): string | null {
  if (catalogAmountMinor == null || !Number.isInteger(catalogAmountMinor) || catalogAmountMinor <= 0) {
    return null;
  }
  return formatMinorCompact(catalogAmountMinor, "TRY");
}

/** Uçtan uca akış şeması — Üret → Sat → Finanse et → Kanıtla → Ekibini Kur. */
export const WORKFLOW_CHAIN: readonly WorkflowModuleId[] = [
  "tezgah",
  "ecommerce",
  "hibe",
  "career",
  "kurumsal",
] as const;

/**
 * Kayıt istemeden denenebilen açık araçlar.
 * Adım kartında "Ücretsiz Dene (Kayıt Gerekmez)" bağı yalnız bunlar için basılır.
 */
const OPEN_GUEST_TRY_PATHS = new Set(["/tezgah", "/tetkik"]);

export function isOpenGuestTryPath(href: string): boolean {
  return OPEN_GUEST_TRY_PATHS.has(href);
}

/**
 * Beş aktif ticari modül. Kapalı Akademi kursu burada yoktur.
 * Adımlar ürünün gerçek ekranlarına gider; hiçbir buton ölü adrese basmaz.
 */
export const WORKFLOW_MODULES: readonly WorkflowModule[] = [
  {
    id: "ecommerce",
    label: "E-Ticaret",
    blurb:
      "Trendyol, Hepsiburada, Amazon, N11 ve kendi web siten: ürün, stok, sipariş ve kâr tek panelde.",
    href: "/panel/e-ticaret",
    outcome:
      "Ürün fiyatı kayıtlı, kanal seçili mağazaya bağlı, sipariş ile kargo aynı listede, dönem kârı panelde.",
    invite: {
      headline:
        "Bu kadar basit. Ortalama 15 dakikada mağazanı bağlarsın — hesabını ücretsiz aç, 30 gün boyunca tam paneli dene.",
      cta: "Ücretsiz Hesabını Aç ve 30 Gün Dene",
    },
    steps: [
      {
        order: 1,
        title: "30 gün ücretsiz denemeyi başlat",
        duration: "≈ 3 dk",
        input: TRIAL_INPUT_LINE,
        output:
          "Tüm pazaryeri panelin 30 gün boyunca tam yetkiyle açılır. Memnun kalmazsan tek tıkla iptal edersin; iptal etmezsen 30 gün sonunda aylık aboneliğin devam eder. Aynı sayfada Ürün & Stok Havuzu'na hedef satış fiyatıyla ürün yazarsın.",
        tip: TRIAL_HONESTY_LINE,
        samplePreview:
          "Üye olduğunda karşına çıkacak ekran: lisans şeridinde «30 Gün Ücretsiz Başlat» ve deneme açıkken «30 gün ücretsiz deneme aktif · kalan 30 gün». Ürün satırında Düzenle bağlantısı vardır.",
        href: "/panel/e-ticaret?sekme=havuz",
        cta: "Denemeyi başlat",
      },
      {
        order: 2,
        title: "Kanalı bağla",
        duration: "≈ 4 dk",
        input:
          "Trendyol, Hepsiburada, Amazon veya N11 satıcı panelinden Satıcı ID, API Key ve API Secret. Kendi web siten anahtar istemez.",
        output: "Seçili mağazada yeşil «Bağlı» rozeti. Bağlantı o mağazaya yazılır.",
        tip: "Her kanal kartında «API bilgilerini nereden alırım?» kutusu durur. Anahtar çoğu zaman bir kez gösterilir; kaybetmeden kopyalayın. Bilgiler şifrelenerek saklanır.",
        samplePreview:
          "Üye olduğunuzda karşınıza çıkacak ekran: Kanallar & Eşitleme sekmesinde kanal kartı, «Bağla» düğmesi ve «Ürünleri eşleştir» bağlantısı.",
        href: "/panel/e-ticaret?sekme=kanallar",
        cta: "Kanalları bağla",
      },
      {
        order: 3,
        title: "Siparişi gör, kargoya ver",
        duration: "≈ 4 dk",
        input: "Aynı mağazanın siparişi ve kargoya verirken takip kodu.",
        output:
          "Siparişler & Gelen Kutusu ile Kargo Masası aynı mağazanın siparişini listeler. Takip kodu kayda alınır; pazaryeri bildirimi ayrıca gider.",
        tip: "Kargo Masası'nda «Teslim edildi» ve «İptal et» durumları vardır. Takip kodu en az 4 karakterdir. Ürün eşleştirme mağaza kanal sayfasındadır.",
        samplePreview:
          "Üye olduğunuzda karşınıza çıkacak ekran: Sipariş geldi, Hazırlandı ve Kargoya verildi sütunları ile takip kodu alanı.",
        href: "/panel/e-ticaret?sekme=siparis",
        cta: "Siparişleri aç",
      },
      {
        order: 4,
        title: "Kârını gör",
        duration: "≈ 4 dk",
        input: "Varyant maliyeti veya toplu maliyet dosyası.",
        output: "Dönem kâr özeti ciro, komisyon, kargo ve net kârı gösterir. Özet panel açılınca yüklenir.",
        tip: "Fiyatı olmayan varyant kâr hesabına girmez. Uyarı, ürün düzenleme sayfasına gider. «Bugünü yenile» özeti yeniden okur.",
        samplePreview:
          "Üye olduğunuzda karşınıza çıkacak ekran: Kâr & Büyüme sekmesinde Dönem Kâr Özeti kartı ve «Bugünü yenile» düğmesi.",
        href: "/panel/e-ticaret?sekme=buyume",
        cta: "Kârı aç",
      },
    ],
  },
  {
    id: "hibe",
    label: "YetkinHibe",
    blurb: "İşletmenizi tanıtın; size uyan KOSGEB / TÜBİTAK çağrısını ve proje taslağını görün.",
    href: "/panel/hibe",
    outcome: "Sektörünüze uyan açık destek çağrıları ve kuruma taşıyabileceğiniz proje dosyası taslağı.",
    invite: {
      headline:
        "Uygun çağrıyı bulup dosyayı hazırlamak ortalama 26 dakikanızı alır. Hesabınızı ücretsiz açın; işletme profilinizi kaydedip eşleşmeye başlayın.",
      cta: "Ücretsiz Hesabını Aç ve Hibeyi Keşfet",
    },
    steps: [
      {
        order: 1,
        title: "İşletmenizi ve sektörünüzü tanıtın",
        duration: "≈ 4 dk",
        input: "Faaliyet alanınız (listeden, vergi levhanızdaki 2 haneli grup), işletme türünüz, iliniz ve çalışan sayınız.",
        output: "Eşleştirmeye hazır, net bir işletme profili.",
        tip: "Faaliyet alanını listeden seçin. Vergi levhanızdaki 2 haneli grupla aynı olsun. Serbest NACE kodu yazılmaz.",
        samplePreview:
          "Üye olduğunuzda karşınıza çıkacak ekran: faaliyet alanı, il ve işletme türü dolu bir analiz formu.",
        href: "/panel/hibe",
        cta: "Profili oluştur",
      },
      {
        order: 2,
        title: "Size uyan destek çağrılarını görün",
        duration: "≈ 2 dk",
        input: "Kayıtlı işletme profiliniz.",
        output: "KOSGEB, TÜBİTAK ve diğer desteklerden size uyan çağrı listesi. Her satırda kurum, son başvuru tarihi ve ön uyum özeti.",
        tip: "Eşleşme katalog şartına bakar; kabul kararı kurumundur. Kapanmış çağrı açık gibi gösterilmez. Açık çağrıları «Sadece açık çağrılar» ile süzebilirsiniz.",
        samplePreview:
          "Üye olduğunuzda karşınıza çıkacak ekran: açık çağrı sayısı başlığı; her satırda kurum, son başvuru tarihi ve ön uyum etiketi. Eksik şartların adı yazılır.",
        href: "/panel/hibe?sekme=programlar",
        cta: "Çağrıları eşleştir",
      },
      {
        order: 3,
        title: "Proje dosyası taslağını üret",
        duration: "≈ 15 dk",
        input: "Seçtiğiniz çağrı, çözmek istediğiniz sorun ve iş paketi fikriniz.",
        output: "Başvuru taslağı, indir ve kopyala düğmeleri, 90 günlük hazırlık planındaki belge listesi.",
        tip: "Taslak, kurumun sistemine sizin taşıyacağınız metindir; başvurunun yerine geçmez. Destek tutarını cümleleriniz büyütmez. Ücretsiz hak dolunca tam dosyayı doğrudan oluşturabilirsiniz.",
        samplePreview:
          "Üye olduğunuzda karşınıza çıkacak ekran: bölüm bölüm başvuru taslağı, 90 günlük hazırlık planı ve «İndir / kopyala» düğmeleri.",
        href: "/panel/hibe?sekme=proje",
        cta: "Dosyayı oluştur",
      },
      {
        order: 4,
        title: "Başvurunu takip et",
        duration: "≈ 5 dk",
        input: "Seçtiğiniz çağrı, katalogdaki son tarih ve istenen belgeler.",
        output: "Başvuru satırı, katalogdan gelen son tarih ve eksik evrak listesi. Hatırlatma 7, 3 ve 1 gün kala gelir.",
        tip: "Son tarih çağrıdan gelir; değiştirebilirsiniz. Belge bağlantısını hemen eklemezseniz sonra eklersiniz. Bu kayıt kurum kararı değildir.",
        samplePreview:
          "Üye olduğunuzda karşınıza çıkacak ekran: Başvurularım sekmesinde faz şeridi, son tarih ve eksik evrak listesi.",
        href: "/panel/hibe?sekme=basvuru",
        cta: "Başvuruyu aç",
      },
    ],
  },
  {
    id: "tezgah",
    label: "Tezgâh",
    blurb: "Çoğu araç kayıt olmadan çalışır. Görsel Stüdyo ücretsiz hesap ister.",
    href: "/tezgah",
    outcome: "Ürün kartı, teklif, rapor ve ticari metin çıktısı; kotayı aşınca paket veya kredi ile devam.",
    invite: {
      headline: `Günde ${TEZGAH_GUEST_DAILY_LIMIT} üretim hakkınız hazır. Görsel Stüdyo için ücretsiz hesap gerekir.`,
      cta: "Tezgâhı Ücretsiz Aç",
    },
    steps: [
      {
        order: 1,
        title: "Ücretsiz günlük hakla dene",
        duration: "≈ 2 dk",
        input: "İş tanımı. İstersen «Örnekle doldur» ile hazır senaryoyu forma al.",
        output: `Günde ${TEZGAH_GUEST_DAILY_LIMIT} üretim hakkı. Görsel Stüdyo oturum ister; diğer araçlar kayıt gerekmez.`,
        tip: "Kota her gün İstanbul saatinde yenilenir. Ücretsiz hesaba geçince form taslağın ve ürettiğin çıktılar korunur.",
        samplePreview: `Misafir ekranda göreceğiniz: «Bugünkü ücretsiz hakkın: ${TEZGAH_GUEST_DAILY_LIMIT} / ${TEZGAH_GUEST_DAILY_LIMIT}» sayacı ve «Örnekle doldur» düğmesi.`,
        href: "/tezgah?tool=proposal",
        cta: "Tezgâhı aç",
      },
      {
        order: 2,
        title: "İhtiyaca göre paket seç",
        duration: "≈ 2 dk",
        input: "Aylık üretim hacminiz.",
        output: "30 günlük erişim paketi · 500 kredi (otomatik yenileme yok).",
        tip: "Her gün kullanıyorsanız 30 günlük paket; ara sıra kullanıyorsanız 10'lu üretim kredisi daha hesaplıdır. Kredi paketi fiyat sayfasında ayrı kart olarak durmaz; kota bitince Tezgâh içinde açılır. Tutarlar katalogdan okunur.",
        samplePreview:
          "Fiyat sayfasında göreceğiniz: Tezgâh Pro kartı 30 günlük erişim paketini ve 500 krediyi anlatır. 10'lu üretim kredisi bu sayfada ayrı kart değildir.",
        href: "/fiyatlandirma",
        cta: "Paketleri karşılaştır",
      },
      {
        order: 3,
        title: "Çıktıyı üret ve sonraki masaya aktar",
        duration: "≈ 3 dk / çıktı",
        input: "Marka sesiniz, ürün bilginiz ve hedef kitleniz. «Örnekle doldur» hazır senaryoyu yazar.",
        output: "Metin, analiz veya ticari içerik. Kopyala, indir ve ilgili modüle aktar.",
        tip: "Uydurma sayı ve vaat yazdırmayın. Üretilen tutarı ve süreyi kendi kaynağınızla doğrulayın.",
        samplePreview:
          "Tezgâhta göreceğiniz: solda girdi formu, «Örnekle doldur» ve sağda üretilmiş metin. Kopyala, indir ve sonraki modüle aktar düğmeleri durur.",
        href: "/tezgah?tool=pazaryeri",
        cta: "Üretime geç",
      },
    ],
  },
  {
    id: "career",
    label: "YetkinCV & Kariyer",
    blurb: "Ücretsiz yetkinlik testinden, işverene gösterebileceğiniz doğrulanabilir kanıt bağlantısına.",
    href: "/career",
    outcome: "Sunucuda hesaplanmış yetkinlik puanı, onaylı rozet ve işverene gönderilebilir doğrulama bağı.",
    invite: {
      headline:
        "Teste başlamak için ücretsiz giriş gerekir. Yaklaşık 10 dakikada puanınızı alın; 70 eşiğini geçerseniz rozet oluşur.",
      cta: "Giriş yap ve teste başla",
    },
    steps: [
      {
        order: 1,
        title: "Ücretsiz yetkinlik değerlendirmesini çöz",
        duration: "≈ 10 dk",
        input: "Seçtiğiniz uzmanlık alanı ve uygulamalı vaka testi.",
        output: "Sunucuda hesaplanmış 0–100 yetkinlik puanı.",
        tip: "Puan satın alma ile değil, test sonucuyla yazılır. Sınav için ücretsiz giriş gerekir. Aynı uzmanlıkta 30 günde 3 deneme hakkın vardır.",
        samplePreview:
          "Kariyer ekranında göreceğiniz: uzmanlık alanı seçimi, vaka soruları ve bitince 0–100 puan kartı.",
        href: "/career",
        cta: "Teste başla",
      },
      {
        order: 2,
        title: "YetkinCV onaylı yetenek rozetini kazan",
        duration: "≈ 1 dk · otomatik",
        input: "Başarılı değerlendirme sonucu.",
        output: "YetkinCV Onaylı Yetenek Rozeti ve beceri kırılımı.",
        tip: "Rozet elle basılmaz. Eşiğin altındaki sonuç rozet üretmez; yeniden deneyebilirsiniz.",
        samplePreview:
          "Başarılı testten sonra göreceğiniz: «YetkinCV Onaylı» rozeti, beceri kırılımı ve paylaşım alanı.",
        href: "/career",
        cta: "Rozet durumunu gör",
      },
      {
        order: 3,
        title: "Doğrulanabilir kamu kanıt linkini paylaş",
        duration: "≈ 1 dk",
        input: "Rozetli profiliniz.",
        output: "CV'ye ve iş başvurusuna eklenebilir `/vize/[id]` bağlantısı.",
        tip: "Bağ herkese açıktır; CV metniniz ve kimlik bilgileriniz görünmez. İşe yerleşme garantisi değildir.",
        samplePreview:
          "Üye olduğunuzda karşınıza çıkacak ekran: kopyalanabilir `/vize/…` adresi ve işverenin göreceği özet kart önizlemesi.",
        href: "/career#yetkincv",
        cta: "Kanıt bağını al",
        emphasis: "outline",
      },
    ],
  },
  {
    id: "kurumsal",
    label: "Kurumsal",
    blurb: "İlan paketini aç, yetkinlik ağırlıklarını kur, başvuran adayı puanla ve görüşmeye çağır.",
    href: "/kurumsal",
    outcome: "Ağırlıklı kısa liste, görüşme daveti ve doğrulanmış işveren rozeti.",
    invite: {
      headline: `Paket başına ${KURUMSAL_JOBS_PER_LICENSE} ilan hakkı. İlanı kur, bağlantıyı paylaş, 70 ve üzeri adaylarla görüş.`,
      cta: "Kurumsal ilan masasını aç",
    },
    steps: [
      {
        order: 1,
        title: "İlan paketini aç",
        duration: "≈ 3 dk",
        input: "Fatura künyesi ve Kurumsal İlan ve Aday Eleme Paketi ödemesi.",
        output: `Hesabında ${KURUMSAL_JOBS_PER_LICENSE} ilan hakkı açılır. Kapalı ilan bu haktan düşmez.`,
        tip: "Paket satışta değilse ön talep bırakırsın. Puan satın alınmaz; lisans yalnız ilan açma hakkı verir.",
        samplePreview:
          "Kurumsal ekranda göreceğin: paket fiyatı, kalan ilan hakkı ve «Paketi satın al» düğmesi.",
        href: "/kurumsal",
        cta: "Paketi aç",
      },
      {
        order: 2,
        title: "İlanı ve yetkinlik ağırlıklarını kur",
        duration: "≈ 8 dk",
        input: "Şirket adı, 10 haneli VKN, pozisyon, uzmanlık ve toplamı %100 olan 3–5 yetkinlik.",
        output: "Açık ilan ve paylaşılabilir başvuru adresi.",
        tip: "Uzmanlık, adayın çözeceği vaka testini belirler. Hibe ilanında hibe becerileri seçilir.",
        samplePreview:
          "İlan masasında göreceğin: uzmanlık listesi, yetkinlik ağırlıkları ve «İlanı aç» düğmesi.",
        href: "/kurumsal/ilanlar",
        cta: "İlanı kur",
      },
      {
        order: 3,
        title: "Başvuru bağlantısını paylaş",
        duration: "≈ 2 dk",
        input: "Açtığın ilanın başvuru adresi.",
        output: "Adayın /ilan adresinden teste girdiği kayıt.",
        tip: "Bağlantı ilan kartında «kopyala» ile durur. Aday e-postasını doğrulamadan sınava giremez.",
        samplePreview:
          "İlan satırında göreceğin: «Başvuru bağlantısını kopyala» ve açık ilan adresi.",
        href: "/kurumsal/ilanlar",
        cta: "Bağlantıyı kopyala",
      },
      {
        order: 4,
        title: "Adayları değerlendir ve görüşmeye çağır",
        duration: "≈ 10 dk",
        input: "Ağırlıklı puan ve kısa liste.",
        output: "Adayın kariyer panelinde görünen görüşme daveti.",
        tip: "İlan puanı, serbest YetkinCV puanından ayrı hesaplanır. Görüşmeye çağırdığın aday daveti /career ekranında görür.",
        samplePreview:
          "Aday tablosunda göreceğin: ağırlıklı puan, beceri puanları ve «Görüşmeye çağır» düğmesi.",
        href: "/kurumsal/ilanlar",
        cta: "Adayları aç",
      },
      {
        order: 5,
        title: "Doğrulanmış işveren rozetini tamamla",
        duration: "≈ 1 dk",
        input: "Kayıtlı VKN ve doğrulama talebi.",
        output: "Doğrulanmış İşveren rozeti. Doğrulanan ilan kamu dizininde aranabilir.",
        tip: "Talep kokpitten gider. Ekip sicili 1 iş günü içinde kontrol eder; rozet elle ilan kimliği yazmadan basılır.",
        samplePreview:
          "İlan satırında göreceğin: «Doğrulama talep et» ve sonrasında «Doğrulanmış İşveren» işareti.",
        href: "/kurumsal/ilanlar",
        cta: "Rozeti iste",
        emphasis: "outline",
      },
    ],
  },
] as const;

export function workflowModule(id: string): WorkflowModule | null {
  return WORKFLOW_MODULES.find((module) => module.id === id) ?? null;
}

/** Geçerli sekme anahtarı. Bilinmeyen değer ilk modüle düşer. */
export function parseWorkflowModuleId(value: string | null | undefined): WorkflowModuleId {
  const found = WORKFLOW_MODULES.find((module) => module.id === value);
  return found?.id ?? WORKFLOW_MODULES[0]!.id;
}

/**
 * Butona basılan gerçek adres.
 *
 * Korumalı hedef (`/panel/e-ticaret`, `/panel/hibe`, `/pasaport`, `/magazam`) oturumsuz ziyaretçiyi
 * çıplak `/login` duvarına düşürmez: `next` parametreli kayıt yoluna çevrilir ve
 * giriş sonrası kullanıcı doğrudan ilgili adıma iner (`lib/kernel/auth/redirects.ts`).
 *
 * Adım kartlarında oturumsuz ziyaretçiye bu adres basılmaz; yalnız modülün tek ana
 * davet kartı (`invite`) korumalı hedefte bu yolu kullanır.
 */
export function workflowStepHref(href: string): Route {
  if (!href.startsWith("/")) {
    // Akış butonu dış adrese çıkmaz: dış hedef güvenli kayıt yoluna düşer.
    return "/register" as Route;
  }
  return (isProtectedCitizenPath(href) ? buildCitizenRegisterHref(href) : href) as Route;
}

/**
 * Modül davet kartının hedefi.
 * Açık araçta doğrudan ürün yolu; korumalı hedefte `next` parametreli kayıt yolu.
 */
export function workflowInviteHref(module: WorkflowModule): Route {
  return workflowStepHref(module.href);
}

/**
 * "≈ 3 dk", "≈ 10 dk", "≈ 1 dk · otomatik", "≈ 3 dk / çıktı" → dakika.
 * Okunamayan süre 0 sayılır; toplam yalnız okunabilen adımlardan oluşur.
 */
export function stepMinutes(duration: string): number {
  const match = /(\d+)\s*dk/u.exec(duration);
  return match?.[1] ? Number.parseInt(match[1], 10) : 0;
}

/** Modülün uçtan uca toplam tahmini süresi (dakika). */
export function moduleTotalMinutes(module: WorkflowModule): number {
  return module.steps.reduce((total, step) => total + stepMinutes(step.duration), 0);
}

/** Şeritte basılan toplam süre özeti: "≈ 23 dk". */
export function moduleTotalLabel(module: WorkflowModule): string {
  const minutes = moduleTotalMinutes(module);
  if (minutes <= 0) {
    return "Süre okunamadı";
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const text = hours > 0 ? (rest > 0 ? `${hours} sa ${rest} dk` : `${hours} sa`) : `${rest} dk`;
  return `≈ ${text}`;
}

/** Canlı durum göstergesinin okuduğu adım işaretleri. */
export type WorkflowProgress = {
  /** Rozet basılan adım sıra numaraları. */
  completed: readonly number[];
  /** Oturum açmış kullanıcı için kısa durum cümlesi. Misafirde null. */
  note: string | null;
};
