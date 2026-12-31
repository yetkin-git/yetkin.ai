import {
  TRIAL_CANCEL_LINE,
  TRIAL_INTRO_NOTE,
} from "@/lib/pricing/trial-copy";

export const PRICING_PURCHASE_FAQ = [
  {
    question: "İlk ay tanışma fiyatı nasıl başlar?",
    answer: `${TRIAL_INTRO_NOTE} Hesap açmak tek başına ödeme başlatmaz. Panelde planını seçer, VKN/TCKN girer ve ödeme ekranında gördüğün ilk ay tutarıyla sonraki ay liste fiyatını açıkça onaylarsın.`,
  },
  {
    question: "VKN veya TCKN neden isteniyor?",
    answer: "İlk ay tanışma fiyatı vergi kimliği başına bir kez açılır. VKN veya TCKN, aynı işletmeyle mükerrer indirim açılmasını engeller.",
  },
  {
    question: "İstediğim zaman iptal edebilir miyim?",
    answer: `${TRIAL_CANCEL_LINE} İptal mevcut dönem sonunda işler; erişim dönem sonuna kadar sürer.`,
  },
  {
    question: "İade ve cayma koşulu nedir?",
    answer: "İlk ay tanışma tutarı dijital lisansın ilk ay hizmet bedelidir. Dijital erişim açıldıktan sonra cayma hakkı istisna kapsamında değerlendirilir; kullanılan üretim kredileri iade kapsamı dışında kalır.",
  },
  {
    question: "Faturayı nasıl alırsın?",
    answer: "Fatura kayıtlı e-posta adresine iletilir. Bu iletim otomatik e-Arşiv paneli veya anında GİB gönderimi anlamına gelmez; ilan edilen fiyatlara KDV dahildir.",
  },
  {
    question: "İlk ay sürerken ücretli döneme geçersem kalan günler yanar mı?",
    answer: "Kalan günler korunur. Erken dönem satın alımında yeni dönem, ilk ay bitiminin üzerine eklenir.",
  },
] as const;
