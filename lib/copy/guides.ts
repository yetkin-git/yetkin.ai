/**
 * Kamuya açık rehber makaleleri. /rehber dizini durur; bunlar alt sayfadır.
 * Her biri aktif ürün yüzeyine gider. Kabul, tutar ve sıra uydurulmaz.
 * Hibe rehberleri kayıt duvarına değil, kamu ön tarama sayfasına gider.
 */

export const GUIDE_HUB_PATH = "/rehber" as const;

/** Rehber / sözlük sonu — aktif ürün hunisi. Kapalı Akademi kursu satılmaz. */
export const GUIDE_TEZGAH_CTA_LABEL =
  "Bu işlemleri saniyeler içinde yapmak için Tezgâhını ücretsiz dene" as const;
export const GUIDE_TEZGAH_CTA_HREF = "/tezgah" as const;

export type PublicGuide = {
  slug: string;
  title: string;
  description: string;
  h1: string;
  lead: string;
  sections: readonly { heading: string; paragraphs: readonly string[] }[];
  steps: readonly string[];
  faqs: readonly { question: string; answer: string }[];
  toolHref: string;
  toolLabel: string;
  examHref: string;
  examLabel: string;
};

export const PUBLIC_GUIDES: readonly PublicGuide[] = [
  {
    slug: "trendyol-urun-aciklamasi",
    title: "Trendyol ürün açıklaması optimizasyonu",
    description:
      "Trendyol ürün açıklamasında başlık, ölçü ve iade cümlesi. Metni Tezgâh yazar; sıra ve komisyon pazaryerinindir.",
    h1: "Trendyol ürün açıklamasını ölçülebilir yaz",
    lead: "Arama, ürünün adını ve ayırt edici ölçüsünü ilk satırda arar. Süs cümlesi tıklamayı büyütmez.",
    sections: [
      {
        heading: "İlk yüz karakter",
        paragraphs: [
          "Başlıkta marka, ürün tipi ve bir ölçü kalsın. Renk ve beden varyantı başlığı şişirmesin.",
          "Açıklamanın ilk cümlesi alıcının sorusunu cevaplasın: bu ürün kim için, hangi ölçüyle, ne işe yarar.",
        ],
      },
      {
        heading: "Yasak vaat",
        paragraphs: [
          "“En ucuz”, “kesin orijinal” ve stokta olmayan süreyi yazma. Bunlar hem güveni hem hesabı bozar.",
        ],
      },
    ],
    steps: [
      "Ürünün ölçüsünü, malzemesini ve kime hitap ettiğini üç satır yaz.",
      "Tezgâh pazaryeri aracında Trendyol metnini üret.",
      "Başlığı 60 karakter civarında kırp, ilk cümleyi kendin oku.",
      "Metni Tezgâh’ta yeniden üretip kendi sesinle düzelt.",
    ],
    faqs: [
      {
        question: "Tezgâh Trendyol sırasını yükseltir mi?",
        answer: "Metni Tezgâh üretir; yayın Trendyol'un kuralıdır.",
      },
      {
        question: "Rakip açıklamayı kopyalayabilir miyim?",
        answer: "Kendi ürününün ölçüsüyle yazarsın. Kopya metin telif ve hesap riski taşır.",
      },
    ],
    toolHref: "/tezgah?tool=pazaryeri",
    toolLabel: "Ürün açıklamasını Tezgâh’ta yaz",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "kosgeb-is-plani",
    title: "KOSGEB iş planı hazırlama rehberi",
    description:
      "KOSGEB iş planında problem, müşteri ve adam-ay. Taslağı Tezgâh üretir; kabul ve tutar kurumun kararıdır.",
    h1: "KOSGEB iş planını abartısız kur",
    lead: "Kurum, problemin kimde durduğuna ve işin nasıl ölçüleceğine bakar.",
    sections: [
      {
        heading: "Üç blok",
        paragraphs: [
          "Problem, müşteri ve senin yapacağın iş. Her blok iki cümleyi geçmesin.",
          "Personel kalemini adam-ay ile yazarsın. Destek tutarını listeden okuyup kendi cümlene alırsın.",
        ],
      },
    ],
    steps: [
      "İş fikrini on iki satırda yaz: kim, hangi sorun, sen ne üreteceksin.",
      "Hibe aracında liste eşleşmesini gör.",
      "Taslağı kendi evrakınla karşılaştır. Uymayan cümleyi sil.",
      "Taslağı Tezgâh hibe aracında yeniden üret.",
    ],
    faqs: [
      {
        question: "Uygunluk yüzdesi kabul anlamına gelir mi?",
        answer: "Eşleşme liste şartına bakar. Karar KOSGEB'indir.",
      },
      {
        question: "Tutar yazmalı mıyım?",
        answer: "Çağrıda gördüğün üst sınırı anlarsın. Bütçe o sınırın içinde kalır.",
      },
      {
        question: "Rehberi bitirmek başvuruyu yapar mı?",
        answer: "Başvuru kurumun kendi sistemindedir.",
      },
    ],
    toolHref: "/hibe",
    toolLabel: "Hibe ön taramasını aç",
    examHref: "/hibe",
    examLabel: "Hibe ön taramasında devam et",
  },
  {
    slug: "kobi-whatsapp-chatbot",
    title: "KOBİ’ler için WhatsApp chatbot kurulumu",
    description:
      "WhatsApp karşılama, randevu ve yanlış anlama. Akışı önce yaz, sonra kodsuz araca taşı. Tezgâh metni üretir.",
    h1: "KOBİ WhatsApp botunu altı cümleyle kur",
    lead: "Botun iki kararı kurulumu belirler: ne sorulacak, ne zaman insana devredilecek.",
    sections: [
      {
        heading: "Devretme çizgisi",
        paragraphs: [
          "Fiyat, şikâyet ve özel ölçü insana düşer. Bot bu üç konuda insanı çağırır.",
          "Karşılama cümlesi işletmenin adını ve bir sonraki adımı söylesin.",
        ],
      },
    ],
    steps: [
      "En sık üç müşteri cümlesini yaz.",
      "Her cümleye bot cevabı ve devretme kuralı ekle.",
      "Tezgâh’ta karşılama metnini üret, kendi sesinle düzelt.",
      "Aynı akışı Tezgâh’ta metne döküp kendi sesinle düzelt.",
    ],
    faqs: [
      {
        question: "Tezgâh WhatsApp hesabımı bağlar mı?",
        answer: "Metin ve akış üretir. Bağlantı senin WhatsApp işletme hesabındadır.",
      },
      {
        question: "Bot fiyat söyleyebilir mi?",
        answer: "Söylemesin. Fiyat değişir. Bot insan devretsin.",
      },
    ],
    toolHref: "/tezgah",
    toolLabel: "Karşılama metnini yaz",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "freelancer-teklif",
    title: "Freelancer teklif hazırlama rehberi",
    description:
      "Kapsam, süre ve teslim biçimi net teklif. Para platformdan geçmez; teklif metnini Tezgâh yazar, sen gönderirsin.",
    h1: "Freelancer teklifini kapsamla sınırla",
    lead: "İyi teklif fiyatı şişirmez. Ne yapılacağını, ne yapılmayacağını ve teslimin hangi dosya olduğunu yazar.",
    sections: [
      {
        heading: "Üç sınır",
        paragraphs: [
          "İşin kapsamı, dışı ve teslim günü. Revizyon sayısı yoksa bir yaz.",
          "Tahsilatı kendi sözleşmenle yap. Bu sayfa emanet veya iş ilanı açmaz.",
        ],
      },
    ],
    steps: [
      "Müşterinin cümlesini olduğu gibi alta yaz.",
      "Teklif aracında kapsam, süre ve teslimi üret.",
      "Fiyatı sen koyarsın. Araç tutarı senden alır.",
      "Metni Tezgâh’ta yeniden üretip müşteriye gönder.",
    ],
    faqs: [
      {
        question: "Teklif platformda mı tutulur?",
        answer: "Metni sen müşteriye gönderirsin. Freelancer iş odası kapalıdır.",
      },
      {
        question: "Bu rehber iş garantisi verir mi?",
        answer: "Teklif metni üretir. İş bulmayı vaat etmez.",
      },
      {
        question: "Fiyatı araç mı yazar?",
        answer: "Kapsamı yazar. Tutarı sen belirlersin.",
      },
    ],
    toolHref: "/tezgah?tool=proposal",
    toolLabel: "Teklif metnini üret",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "hepsiburada-urun-karti",
    title: "Hepsiburada ürün kartı rehberi",
    description:
      "Hepsiburada kartında başlık, özellik ve iade cümlesi. Metin Tezgâh’tan gelir; yayın pazaryeri panelindedir.",
    h1: "Hepsiburada kartında özelliği öne al",
    lead: "Alıcı başlıkta ürünü tanımazsa açıklamayı açmaz. Özellik, sloganın önündedir.",
    sections: [
      {
        heading: "Kart iskeleti",
        paragraphs: [
          "Başlık, üç özellik, kullanım ve iade. Dört blok yeter.",
          "Aynı metni Trendyol'a yapıştırmadan önce karakter sınırını yeniden ölç.",
        ],
      },
    ],
    steps: [
      "Özellikleri üretici etiketinden al.",
      "Pazaryeri aracında Hepsiburada metnini üret.",
      "Yayından önce ölçü ve renk varyantını ayır.",
    ],
    faqs: [
      {
        question: "Tek metin iki pazaryerine yeter mi?",
        answer: "Taslak yeter. Her panelin karakter sınırı ayrı; yayından önce kısaltman gerekir.",
      },
      {
        question: "Stok cümlesi yazılır mı?",
        answer: "Stok sık değişir; kart ürünün özelliklerini taşır.",
      },
    ],
    toolHref: "/tezgah?tool=pazaryeri",
    toolLabel: "Kart metnini yaz",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "instagram-reklam-metni",
    title: "Instagram reklam metni rehberi",
    description:
      "Instagram reklamında üç saniyelik kanca, tek vaat ve tek çağrı. Metni Tezgâh yazar; bütçeyi sen koyarsın.",
    h1: "Instagram reklamında tek vaat bırak",
    lead: "İki vaat birden yazılırsa ikisi de okunmaz. Kanca, ürünün tek farkını söyler.",
    sections: [
      {
        heading: "Kanca ve çağrı",
        paragraphs: [
          "İlk satır soru ya da ölçü olsun. İkinci satır tek düğme: yaz, ara veya siteye git.",
          "Sosyal kanıtta elindeki gerçek sayıyı kullanırsın.",
        ],
      },
    ],
    steps: [
      "Ürünün tek farkını bir cümleye indir.",
      "Reklam aracında üç kanca üret.",
      "Birini seç, diğerlerini sil.",
    ],
    faqs: [
      {
        question: "Tezgâh reklamı yayınlar mı?",
        answer: "Metin üretir. Yayın ve bütçe senin reklam hesabındadır.",
      },
      {
        question: "Beğeni sayısı yazılır mı?",
        answer: "Beğeni sayısı metnin dışında kalır.",
      },
    ],
    toolHref: "/tezgah?tool=reklam",
    toolLabel: "Reklam kancasını üret",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "google-reklam-metni",
    title: "Google reklam metni rehberi",
    description:
      "Arama reklamında başlık, açıklama ve tek çağrı. Karakter sınırını sen sayarsın. Tezgâh taslak verir.",
    h1: "Google arama reklamında başlığı ölç",
    lead: "Arama niyeti ürün adıdır. Başlık, aranan kelimeyi ve bir ölçüyü taşır; ünlem taşımaz.",
    sections: [
      {
        heading: "Üç satır",
        paragraphs: [
          "Başlık, açıklama, çağrı. Her birini yayın panelinin sayacında tekrar ölç.",
          "Rakip markanın adını başlığa yazma.",
        ],
      },
    ],
    steps: [
      "Müşterinin aradığı üç kelimeyi yaz.",
      "Reklam aracında arama metnini üret.",
      "Panel sayacına sığmayan kelimeyi kes.",
    ],
    faqs: [
      {
        question: "Tıklama fiyatını araç bilir mi?",
        answer: "Bütçe ve tıklama fiyatı reklam hesabındadır.",
      },
      {
        question: "Birden fazla vaat olur mu?",
        answer: "Olmasın. Tek çağrı yeter.",
      },
    ],
    toolHref: "/tezgah?tool=reklam",
    toolLabel: "Arama metnini üret",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "e-ticaret-seo",
    title: "E-ticaret SEO rehberi",
    description:
      "Ürün sayfasında başlık, meta açıklama ve tek H1. Web Site Analizi skoru kodda hesaplanır; sıra vaadi yoktur.",
    h1: "E-ticaret sayfasında başlığı ve H1'i ayır",
    lead: "Başlık arama sonucudur. H1 sayfanın adıdır. İkisi aynı şişkin cümle olursa ikisi de zayıflar.",
    sections: [
      {
        heading: "Üç kontrol",
        paragraphs: [
          "Başlık 10–60 karakter, meta açıklama 50–160, sayfada tek H1.",
          "Görselin alt metni ürünün adını taşısın. “resim” yazmasın.",
        ],
      },
    ],
    steps: [
      "Canlı ürün adresini Web Site Analizi aracına yaz.",
      "Düşen maddeleri tek tek kapat.",
      "Yeni metni pazaryeri veya dükkân aracıyla üret.",
    ],
    faqs: [
      {
        question: "100 puan ilk sıra mıdır?",
        answer: "Skor sayfanın iskeletidir. Arama sırası ayrıca vaat edilmez.",
      },
      {
        question: "JavaScript ile çizilen fiyat ölçülür mü?",
        answer: "Analiz ilk HTML'i okur. Sonradan çizilen vitrin skora girmez.",
      },
    ],
    toolHref: "/tetkik",
    toolLabel: "Sayfayı analiz et",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "web-sitesi-tetkik",
    title: "Web Site Analizi rehberi",
    description:
      "Ana sayfanın SEO ve satış performansını kayıt olmadan al. Skor kodda; yönetici özeti Hydrogen ile üretilir.",
    h1: "Web sitenin açık sayfasını analiz et",
    lead: "Merak edilen soru “sitem kaç puan?”. Cevap, herkese açık ilk HTML'den kodla hesaplanır; çözümler karnede gelir.",
    sections: [
      {
        heading: "Ne ölçülür",
        paragraphs: [
          "Başlık, açıklama, H1, mobil çerçeve, Türkçe dil, https, telefon veya WhatsApp, form, çağrı, görsel altı, ilk bayt ve sayfa boyu.",
          "Yönetici paneli, özel ağ ve şifreli adres reddedilir.",
        ],
      },
    ],
    steps: [
      "https adresini /tetkik sayfasına yaz.",
      "Skoru ve düşen maddeleri oku.",
      "Paylaşılabilir bağlantıyı ekibine gönder.",
      "Eksiği Tezgâh’ta kendin kapat veya uzman dizinine bak.",
    ],
    faqs: [
      {
        question: "Kayıt gerekir mi?",
        answer: "Adres yeter. Rapor bir hash ile saklanır.",
      },
      {
        question: "Puan uydurulur mu?",
        answer: "Skor, sitenin okunduğu anda oluşur.",
      },
      {
        question: "Uzman bu puanı yükseltir mi?",
        answer: "Dizin eşleştirme yapar. Sonuç vaadi yoktur. Para platformdan geçmez.",
      },
    ],
    toolHref: "/tetkik",
    toolLabel: "Analizi başlat",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "prompt-yazma",
    title: "Prompt yazma rehberi",
    description:
      "Role, bağlam, biçim ve kaynak sınırı. Tezgâh aynı iskeleti günlük işe taşır.",
    h1: "Yapay zekâya dört parçalı talimat ver",
    lead: "İyi bir talimat dört parça taşır: rol, bağlam, biçim ve kaynak sınırı.",
    sections: [
      {
        heading: "Dört parça",
        paragraphs: [
          "Kim konuşuyor, hangi belgeye bakıyor, çıktı hangi biçimde, kaynağın sınırı ne.",
          "Müşteri adı ve telefonu talimata eklemeden önce maskele.",
        ],
      },
    ],
    steps: [
      "İşi tek cümle yaz.",
      "Dört parçayı alta ekle.",
      "Tezgâh’ta aynı iskeletle bir çıktı al.",
      "Aynı iskeleti Tezgâh’ta bir kez daha dene.",
    ],
    faqs: [
      {
        question: "Uzun talimat daha mı iyi?",
        answer: "Eksik parça zarar verir. Fazla süs de zarar verir.",
      },
      {
        question: "Müşteri listesini yapıştırır mıyım?",
        answer: "Ad ve telefonu maskeleyerek yapıştır.",
      },
    ],
    toolHref: "/tezgah",
    toolLabel: "Talimatı tezgâhta dene",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "excel-yapay-zeka",
    title: "Excel'de yapay zekâ rehberi",
    description:
      "Dağınık tabloyu temizle, yönetim özetine indir, sayıyı kaynakla kilitle. Üretimi Tezgâh’ta dene.",
    h1: "Excel tablosunu önce temizle, sonra özetle",
    lead: "Kirli sütun, güzel özet üretmez. Önce başlık satırı ve tek tip hücre, sonra üç maddelik yönetim özeti.",
    sections: [
      {
        heading: "Kilit",
        paragraphs: [
          "Yapay zekâ toplamı şüpheliyse TOPLA ve kaynak evrakla sayıyı kilitle.",
          "Müşteri telefonunu tabloyu yüklemeden maskele.",
        ],
      },
    ],
    steps: [
      "Başlık satırını tek satıra indir.",
      "Tezgâh’ta üç maddelik yönetim özeti üret.",
      "Bir sayıyı kaynakla doğrula.",
      "Maskelenmiş kendi dosyanla aynı adımı tekrarla.",
    ],
    faqs: [
      {
        question: "Kayıt gerekir mi?",
        answer: "Tezgâh misafir kotasıyla denenebilir.",
      },
      {
        question: "Özet resmi belge midir?",
        answer: "İşinde kullanacağın taslaktır. Resmi belge senin evrakındır.",
      },
      {
        question: "Tablo müşteri verisi taşıyorsa?",
        answer: "Maskele, sonra yükle.",
      },
    ],
    toolHref: "/tezgah",
    toolLabel: "Özeti tezgâhta dene",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "hibe-proje-dosyasi",
    title: "Hibe proje dosyası rehberi",
    description:
      "Problem, iş paketi ve adam-ay ile proje dosyası taslağı. Liste eşleşir. Kabul kurumun kararıdır.",
    h1: "Hibe dosyasını iş paketine böl",
    lead: "Tek paragraf fikir bir başlangıçtır; iş paketleri, kim yapacak ve nasıl ölçülecek ayrı durur.",
    sections: [
      {
        heading: "Dürüst sınır",
        paragraphs: [
          "Araç, listedeki açık çağrıyı eşler. Kapanmış çağrı taslakta kapalı kalır.",
          "Destek tutarını senin cümlen büyütmez.",
        ],
      },
    ],
    steps: [
      "Fikri on iki satır yaz.",
      "İl ve sektörü seç, eşleşmeyi gör.",
      "Taslağı kurumun şablonuna sen taşı.",
    ],
    faqs: [
      {
        question: "Dosya başvurunun yerine geçer mi?",
        answer: "Taslaktır. Başvuru kurumun sistemindedir.",
      },
      {
        question: "LLM maliyeti var mı?",
        answer: "Eşleşme listededir. Anlatım üretimi ayrı tezgâh aracıdır ve deftere yazılır.",
      },
      {
        question: "Uzman tutmak zorunda mıyım?",
        answer: "Dosyayı kendin üretebilir veya dizindeki rozetli kişiye kendi sözleşmenle bakabilirsin.",
      },
    ],
    toolHref: "/hibe",
    toolLabel: "Hibe ön taramasını aç",
    examHref: "/hibe",
    examLabel: "Hibe ön taramasında devam et",
  },
  {
    slug: "dijital-dukkan",
    title: "Dijital dükkân sayfası rehberi",
    description:
      "Tek sayfalık dükkân: ad, hizmet, WhatsApp. Şablon Tezgâh’tan iner. Tahsilat bu sayfada yoktur.",
    h1: "Tek sayfalık dijital dükkân kur",
    lead: "Ziyaretçi üç şeyi arar: kimsin, ne iş yaparsın, nasıl yazar. Gerisi kaydırılmadan okunmaz.",
    sections: [
      {
        heading: "Kapı",
        paragraphs: [
          "WhatsApp ya da telefon yoksa sayfa vitrin olur, kapı olmaz.",
          "Fiyat, senin etiketindeki tutardır.",
        ],
      },
    ],
    steps: [
      "Hizmeti dört maddede yaz.",
      "Dükkân aracında sayfayı üret.",
      "Html dosyasını kendi alan adına koy.",
      "Yayından sonra /tetkik ile skoru ölç.",
    ],
    faqs: [
      {
        question: "Sayfa ödeme alır mı?",
        answer: "İletişim kapısıdır. Tahsilat senin kendi yönteminledir.",
      },
      {
        question: "Hazır sektör metni benim midir?",
        answer: "Taslak senin hizmetinle yeniden yazılır. Olduğu gibi bırakma.",
      },
    ],
    toolHref: "/tezgah?tool=dukkan",
    toolLabel: "Dükkân sayfasını üret",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "musteri-hizmetleri-botu",
    title: "Müşteri hizmetleri botu rehberi",
    description:
      "Sık sorulan üç soru, devretme kuralı ve yasak vaat. Bot metnini yaz, hesabı sonra bağla.",
    h1: "Müşteri hizmetleri botuna sınır çiz",
    lead: "Bot her şeyi bilmez. Bildiği üç soru ve bilmediğinde söyleyeceği cümle yeter.",
    sections: [
      {
        heading: "Yasak",
        paragraphs: [
          "Kargo süresi, stok ve özel indirim botun ağzından çıkmasın. Bunlar gün içinde değişir.",
          "Kızgın müşteri ikinci cümlede insana devredilsin.",
        ],
      },
    ],
    steps: [
      "Son yirmi konuşmadan üç soruyu seç.",
      "Her soruya kısa cevap ve devretme cümlesi yaz.",
      "Tezgâh’ta karşılama metnini düzelt.",
      "Aynı metni Tezgâh’ta yeniden üretip düzelt.",
    ],
    faqs: [
      {
        question: "Bot iade onaylar mı?",
        answer: "Onaylamasın. İade kuralın insan okusun.",
      },
      {
        question: "Gece cevap verir mi?",
        answer: "Yazdığın karşılama evet. Karar vermesi hayır.",
      },
    ],
    toolHref: "/tezgah",
    toolLabel: "Bot metnini yaz",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
  {
    slug: "sosyal-medya-icerik-plani",
    title: "Sosyal medya içerik planı rehberi",
    description:
      "Haftalık üç içerik: kanca, tek stil, yayından önce kontrol. Takvim Tezgâh taslağıdır; yayın senin hesabındadır.",
    h1: "Haftalık içerik planını üçe indir",
    lead: "Yedi fikirden üçü yayınlanır. Gerisi ertelenir. Plan üç yayın ve dört ertelemeden oluşur.",
    sections: [
      {
        heading: "Tek stil",
        paragraphs: [
          "Aynı yazı tipi, aynı kadraj, aynı kapanış cümlesi. Hafta içinde stil değiştirme.",
          "Müşteri yüzünü izinsiz kullanma.",
        ],
      },
    ],
    steps: [
      "Haftanın tek mesajını yaz.",
      "Üç kanca üret, birini seç.",
      "Yayından önce ölçü ve fiyat var mı diye bak.",
      "Seçtiğin kancayı Tezgâh’ta yeniden üret.",
    ],
    faqs: [
      {
        question: "Plan hesabıma kendiliğinden gider mi?",
        answer: "Metin sende kalır. Yayın senin panelindedir.",
      },
      {
        question: "Her gün paylaşmak şart mı?",
        answer: "Üç sağlam içerik, yedi zayıf içerikten iyidir.",
      },
    ],
    toolHref: "/tezgah?tool=reklam",
    toolLabel: "Haftalık kancayı üret",
    examHref: "/tezgah",
    examLabel: "Tezgâh’ta devam et",
  },
] as const;

export function guidePath(slug: string): string {
  return `${GUIDE_HUB_PATH}/${slug}`;
}

export function publicGuide(slug: string): PublicGuide | null {
  return PUBLIC_GUIDES.find((guide) => guide.slug === slug) ?? null;
}

/**
 * Rehber sonu "İlgili ürün" köprüsü — yazının konusunun ana ürün sayfası.
 * `toolHref`'ten ayrıdır: o Tezgâh aracına, bu ürün hunisine (fiyat/kapasite
 * sayfasına) tek adım atar. Eşleme yoksa genel huni `/fiyatlandirma`'dır.
 */
const GUIDE_RELATED_PRODUCT: Readonly<Record<string, { href: string; label: string }>> = {
  "trendyol-urun-aciklamasi": { href: "/e-ticaret", label: "E-ticaret lisansını incele" },
  "hepsiburada-urun-karti": { href: "/e-ticaret", label: "E-ticaret lisansını incele" },
  "e-ticaret-seo": { href: "/e-ticaret", label: "E-ticaret lisansını incele" },
  "kosgeb-is-plani": { href: "/hibe", label: "Hibe dosyası paketini incele" },
  "hibe-proje-dosyasi": { href: "/hibe", label: "Hibe dosyası paketini incele" },
  "web-sitesi-tetkik": { href: "/tetkik", label: "Web Site Analizi’ni ücretsiz dene" },
  "dijital-dukkan": { href: "/fiyatlandirma", label: "Yayın paketlerini incele" },
  "kobi-whatsapp-chatbot": { href: "/tezgah", label: "Chatbot metnini Tezgâh’ta üret" },
  "freelancer-teklif": { href: "/tezgah", label: "Teklif metnini Tezgâh’ta üret" },
  "instagram-reklam-metni": { href: "/tezgah", label: "Reklam metnini Tezgâh’ta üret" },
  "google-reklam-metni": { href: "/tezgah", label: "Reklam metnini Tezgâh’ta üret" },
  "prompt-yazma": { href: "/tezgah", label: "Tezgâh üretim araçlarını aç" },
  "excel-yapay-zeka": { href: "/tezgah", label: "Özet üretimini Tezgâh’ta dene" },
  "musteri-hizmetleri-botu": { href: "/tezgah", label: "Bot metnini Tezgâh’ta üret" },
  "sosyal-medya-icerik-plani": { href: "/tezgah", label: "İçerik kancasını Tezgâh’ta üret" },
};

export function guideRelatedProduct(slug: string): { href: string; label: string } {
  return (
    GUIDE_RELATED_PRODUCT[slug] ?? {
      href: "/fiyatlandirma",
      label: "Paketleri ve fiyatları karşılaştır",
    }
  );
}
