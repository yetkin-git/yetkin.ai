import { LEGAL_WALLET_BALANCE_IS_CREDIT, LEGAL_WALLET_UNUSED_BALANCE_REFUND_RULE } from "@/lib/copy/legal-launch";

export const CUZDAN_SEN = {
  eyebrow: "Güvenli dijital cüzdan",
  title: "Cüzdan",
  // P0-04: cüzdan platform içi dijital üretim kredisidir (ön ödemeli kullanım hakkı); nakit değildir.
  description:
    "Cüzdan bakiyen platform içi dijital üretim kredisidir (ön ödemeli kullanım hakkı). Tezgâh üretimleri ve tek seferlik dosyalar bu bakiyeyle ödenir.",
  balanceLabel: "Ana Bakiye",
  balanceHintLive: "Canlı bakiye",
  // P1-05: oturumu açık kullanıcıya "Oturum yok" denmez; defter okunamadıysa bunu söyle.
  balanceHintGuest: "Bakiye şu an okunamadı",
  balanceGuestValue: "Bakiyen şu an yüklenemedi, lütfen sayfayı yenile",
  historyLabel: "Şeffaf İşlem Geçmişi",
  historyHintLive: (take: number) => `Son ${take} satır`,
  historyHintGuest: "Hareket listesi şu an okunamadı",
  historyGuestValue: "Yüklenemedi",
  currencyLabel: "Para Birimi (₺)",
  currencyValue: "Türk Lirası",
  currencyHint: "Tutarlar ₺ olarak gösterilir",
  topUpTitle: "Kart ile yükle",
  topUpAuth: "Kart yüklemesi oturum ister. Bakiye, banka bildirimi geldikten sonra görünür.",
  paymentsUnconfigured: "Ödeme henüz bağlanmadı",
  paymentsUnconfiguredBody:
    "Ödeme henüz bağlanmadı. Kart tahsilatı şu an kapalı. Bakiye, tahsilat onayından sonra yazılır. Hesabıma dön veya sonra yeniden dene.",
  paymentsUnconfiguredCta: "Hesabıma dön",
  topUpBand: (min: string, max: string) =>
    `Aralık: ${min} – ${max}. Kart ödemesi güvenli ödeme altyapısıyla alınır.`,
  // P0-04 / §6.1: bakiye nakit değildir. İade talebi hesap kapatma veya destek kanalında değerlendirilir.
  refundTitle: "Bakiye kuralı",
  refundBody: `${LEGAL_WALLET_BALANCE_IS_CREDIT} ${LEGAL_WALLET_UNUSED_BALANCE_REFUND_RULE}`,
  refundCta: "Bakiyemi İade Et",
  refundConfirmEyebrow: "Cüzdan",
  refundConfirmTitle: "Cüzdan Bakiyesi İadesi",
  refundConfirmBody: (amount: string) =>
    `Cüzdanınızdaki ${amount} tutarındaki kullanılmamış bakiye kartınıza iade edilecektir. İadeler PayTR altyapısıyla 1-3 iş günü içerisinde hesabına yansır. İşlemi onaylıyor musunuz?`,
  refundConfirmCancel: "Vazgeç",
  refundConfirmAccept: "Evet, İade Et",
  refundConfirmClose: "Pencereyi kapat",
  refundPending: "İade iletiliyor…",
  refundTiming: "İadeler PayTR altyapısıyla kartınıza 1-3 iş gününde aktarılır",
  refundDone: (amount: string) =>
    `İade işleminiz PayTR/Bankanıza iletilmiştir. Tutar (${amount}) 1-3 iş günü içerisinde kartınıza yansıyacaktır. Cüzdan bakiyeniz sıfırlanmıştır.`,
  refundPartial: (amount: string) =>
    `İade işleminiz PayTR/Bankanıza iletilmiştir. Tutar (${amount}) 1-3 iş günü içerisinde kartınıza yansıyacaktır. Kalan tutar incelemeye alındı. İşlem tamamlandığında tarafınıza bilgi verilecektir.`,
  refundRequested: "İade talebiniz incelemeye alındı. İşlem tamamlandığında tarafınıza bilgi verilecektir.",
  refundFinanceHold: (amount: string) =>
    `${amount} tutarındaki iade talebiniz finans ekibimize iletilmiştir. İnceleme tamamlanıp bakiye sıfırlandığında 'Hesabımı Kapat' adımı aktifleşecektir.`,
  refundFail: "Kart iadesi tamamlanamadı.",
  closedLoopTitle: "Cüzdan bakiyesi",
  closedLoopBody:
    "Cüzdan bakiyesi platform içi dijital üretim kredisidir. Yalnızca Tezgâh üretimleri, tek seferlik dosyalar ve platform içi hizmetlerde kullanılır. Bu odada havale yüzeyi yoktur.",
  sandboxHint:
    "Deneme ödemesi: bakiye ancak banka bildirimi geldikten sonra görünür. Önizleme bakiyeyi artırmaz.",
  auth: "Defter dökümü oturum ister. Hareketler tahsilat kaydından okunur.",
  // P1-05: "örnek düzen" (sahte liste) ibaresi kaldırıldı; defter okunamadığında yalnızca dürüst durum gösterilir.
  unboundBadge: "Hareket listesi yüklenemedi",
  unboundBody: "Bakiye ve hareketler şu an okunamıyor. Sayfayı yenileyerek yeniden dene.",
  kasaTitle: "Güvenli ödeme",
  kasaLead:
    "Kart bilgisi PayTR’nin güvenli ödeme penceresinde girilir. Bu sayfa oturum çerezi istemez; kısa ömürlü ödeme bağlantısı yeter.",
  kasaInvalid:
    "Bu ödeme bağlantısı geçersiz veya süresi doldu. Uygulamaya dönüp yeniden dene.",
  kasaInvalidCta: "Panele dön",
  kasaReturnMetaDescription: "Ödeme sonucu. Bakiye ve paket, banka onayından sonra hesabına yansır.",
  // P0-01: "onaylandı" yalnız sunucuda doğrulanmış ödeme emrinde gösterilir.
  kasaReturnVerified: "Ödemen onaylandı. Çalışma masanıza yönlendiriliyorsun.",
  // P0-01: banka onayı beklenirken başarı iddia edilmez.
  kasaReturnPending: "Ödemen işleniyor",
  kasaReturnPendingBody:
    "Banka onayı geldiğinde bakiyene ve paketine otomatik olarak yansır. Bu sayfayı kapatabilirsin; durumu çalışma masandan takip edebilirsin.",
  kasaReturnCta: "Çalışma masasına dön",
  kasaReturnFail: "Kart işlemi tamamlanmadı. Çalışma masasına dönüp yeniden deneyebilirsin.",
  kasaReturnFailCta: "Çalışma masasına dön",
} as const;
