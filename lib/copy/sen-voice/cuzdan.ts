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
    `Cüzdanındaki ${amount} karta iade edilecek. 1–3 iş günü içinde yansır. Onaylıyor musun?`,
  refundConfirmCancel: "Vazgeç",
  refundConfirmAccept: "Evet, İade Et",
  refundConfirmClose: "Pencereyi kapat",
  refundPending: "İade iletiliyor…",
  refundTiming: "İade 1–3 iş günü içinde kartına yansır.",
  refundDone: (amount: string) =>
    `İade talebin ödeme sağlayıcısına iletildi. Tutar ${amount} 1–3 iş günü içinde kartına yansır.`,
  refundPartial: (amount: string) =>
    `İade talebin ödeme sağlayıcısına iletildi. Tutar ${amount} 1–3 iş günü içinde kartına yansır. Kalan tutar incelemede.`,
  refundRequested: "İade talebin incelemeye alındı. İşlem bitince haber verilir.",
  refundFinanceHold: (amount: string) =>
    `${amount} tutarındaki iade talebin finans ekibine iletildi. İnceleme bitip bakiye sıfırlanınca 'Hesabımı Kapat' adımı açılır.`,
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
  billingHrefLabel: "Fatura Künyesini Düzenle",
  ordersTitle: "Son Siparişlerim",
  ordersEmpty: "Henüz kart veya ödeme siparişin yok.",
  ordersUnavailable: "Sipariş listesi şu an okunamadı.",
  orderBadgeCompleted: "Tamamlandı",
  orderBadgePending: "Bekliyor",
  orderBadgeRefunded: "İade",
  kasaTitle: "Güvenli ödeme",
  kasaLead:
    "Kart bilgisi PayTR’nin güvenli ödeme penceresinde girilir. Bu sayfa oturum çerezi istemez; kısa ömürlü ödeme bağlantısı yeter.",
  kasaInvalid:
    "Bu ödeme bağlantısı geçersiz veya süresi doldu. Uygulamaya dönüp yeniden dene.",
  kasaInvalidRecovery:
    "Ödeme bağlantısı kısa ömürlüdür. Paket sayfasına dönüp yeni bağlantı aç; oturumun kapalıysa önce giriş yap.",
  kasaInvalidCta: "Fiyatlandırmaya dön",
  kasaInvalidCommerceCta: "E-ticaret paketlerine git",
  kasaInvalidLoginCta: "Giriş yap",
  kasaReturnMetaDescription: "Ödeme sonucu. Bakiye ve paket, banka onayından sonra hesabına yansır.",
  // P0-01: "onaylandı" yalnız sunucuda doğrulanmış ödeme emrinde gösterilir.
  kasaReturnVerified: "Ödemen onaylandı. Çalışma masana yönlendiriliyorsun.",
  // P0-01: banka onayı beklenirken başarı iddia edilmez.
  kasaReturnPending: "Ödemen işleniyor",
  kasaReturnPendingBody:
    "Banka onayı geldiğinde bakiyene ve paketine otomatik olarak yansır. Bu sayfayı kapatabilirsin; durumu çalışma masandan takip edebilirsin.",
  kasaReturnCta: "Çalışma masasına dön",
  kasaReturnFail: "Kart işlemi tamamlanmadı. Çalışma masasına dönüp yeniden deneyebilirsin.",
  kasaReturnFailCta: "Çalışma masasına dön",
} as const;
