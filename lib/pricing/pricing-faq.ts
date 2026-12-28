import {
  TRIAL_CANCEL_LINE,
  TRIAL_PERIOD_DAYS,
  TRIAL_VERIFY_AMOUNT_LABEL,
} from "@/lib/pricing/trial-copy";

const VERIFY_SHORT_LABEL = TRIAL_VERIFY_AMOUNT_LABEL.replace(",00", "");

export const PRICING_PURCHASE_FAQ = [
  {
    question: "30 gün ücretsiz deneme nasıl başlar?",
    answer: `Hesap açmak denemeyi başlatmaz. Panelde planını seçer, VKN/TCKN girer ve ${VERIFY_SHORT_LABEL} kart doğrulamasını onaylarsın; ilk ${TRIAL_PERIOD_DAYS} gün aylık ücret alınmaz. Deneme bitince onayladığın aylık yenileme başlar.`,
  },
  {
    question: "VKN veya TCKN neden isteniyor?",
    answer: "Deneme vergi kimliği başına bir kez açılır. VKN veya TCKN, aynı işletmeyle mükerrer deneme açılmasını engeller.",
  },
  {
    question: "İstediğim zaman iptal edebilir miyim?",
    answer: `${TRIAL_CANCEL_LINE} İptal mevcut dönem sonunda işler; erişim dönem sonuna kadar sürer.`,
  },
  {
    question: "İade ve cayma koşulu nedir?",
    answer: `${VERIFY_SHORT_LABEL} kart doğrulama bedeli doğrulama işleminin karşılığıdır; iade taahhüdü yoktur. Dijital erişim açıldıktan sonra cayma hakkı istisna kapsamında değerlendirilir; kullanılan üretim kredileri iade kapsamı dışında kalır.`,
  },
  {
    question: "Faturayı nasıl alırsın?",
    answer: "Fatura kayıtlı e-posta adresine iletilir. Bu iletim otomatik e-Arşiv paneli veya anında GİB gönderimi anlamına gelmez; ilan edilen fiyatlara KDV dahildir.",
  },
  {
    question: "Deneme sürerken ücretli döneme geçersem kalan günler yanar mı?",
    answer: "Kalan deneme günleri korunur. Erken dönem satın alımında yeni dönem, deneme bitiminin üzerine eklenir.",
  },
] as const;
