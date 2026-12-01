/** Rail SEN aksı — uzmanlık portföyü. Müze sen-voice kopyalanmaz. Rota `/pasaport` durur. */
export const PASAPORT_SEN = {
  eyebrow: "Uzmanlık Portföyü",
  title: "Uzmanlık Portföyü",
  description:
    "Doğrulanmış rozetlerin burada listelenir. Yeni rozet buradan eklenmez; Teklif Kapısı Kariyer’de açılır.",
  auth: "Uzmanlık Portföyü oturum ister.",
  /** Sicil okunamadığında vatandaşa gürültüsüz mesaj — geliştirici rozeti yok. */
  loadSoft: "Sicil şu an okunamadı. Biraz sonra yenile.",
  stats: {
    totalLabel: "YetkinCV Onaylı Yetenek Rozeti",
    totalHintLive: "Toplam rozet",
    totalHintPending: "Bağlanınca sicil dolar",
    guest: "Oturum yok",
    latestLabel: "Son rozet",
    latestHintLive: "Son YetkinCV Onaylı Yetenek Rozeti",
    latestHintEmpty: "Henüz rozet yok",
    sourceLabel: "Kaynak",
    sourceHint: "YetkinCV ve kamu kanıtı",
    waiting: "Bekleniyor",
  },
  honestyTitle: "Doğrulanmış rozetler",
  honestyBody:
    "Bu sayfa yalnız listeler. YetkinCV puanı Kariyer (/career) sayfasında oluşur; kamu kanıtı /vize adresindedir. Yeni rozet buradan eklenmez.",
  list: {
    title: "YetkinCV Onaylı Yetenek Rozeti",
    eyebrow: "Doğrulanmış rozetler",
    intro: "YetkinCV puanı ve kamu kanıtı burada listelenir. Rozeti Kariyer basar; bu sayfa yalnız taşır.",
    empty: "Henüz rozetin yok. Kariyer (/career) sayfasında testi çöz; rozet burada görünür.",
    sealed: "Doğrulanmış Rozet",
    doorHint: "Teklif Kapısı",
    copyVisa: "Rozet anahtarını kopyala",
    hashLabel: "Belge doğrulama kodu",
    verifyCta: "Doğrula",
    openContractCta: "Teslim sözleşmesini aç",
    openCourseCta: "Eğitime git",
  },
  growth: {
    title: "Büyüme Beşlisi Geçiş Karnesi",
    eyebrow: "Teklif Kapısı",
    intro:
      "Beş yetkinlik. Kazanılan rozet ilgili uzmanlık belgesini açar; kazanılmamış sayfa kilitli kalır.",
    locked: "Henüz rozet yok / Kilitli",
    held: "Erişim Hakkı açık",
  },
  freelancerStrip: {
    title: "Sertifika rozeti",
    empty: "Henüz teslim rozeti yok. YetkinCV kanıtı Kariyer’de ve /vize adresinde görünür.",
  },
  careerCta: "Kariyer",
  academyCta: "YetkinCV'yi aç",
  freelancerCta: "Freelancer tezgâhı",
  certificatesCta: "Sertifikalarım",
  freelancerBoardCta: "Freelancer İlan Panosu",
  verifyCta: "Kamu kanıtı",
} as const;
