import { COMMERCE_CHANNELS, type CommerceChannelName } from "@/lib/commerce/marketplace-types";
import { TRIAL_CANCEL_LINE, TRIAL_PERIOD_DAYS, TRIAL_VERIFY_LINE } from "@/lib/pricing/trial-copy";

/**
 * Ana sayfa güven şeridi — sosyal kanıt eşiği altında boşluk bırakmaz (D5).
 * Sayaçlar `HOME_PROOF_MIN_COUNT` altındayken bu rozetler basılır;
 * sayaçlar yayımlanınca sosyal kanıt şeridi de eklenir.
 * Sahte müşteri yorumu basılmaz; ödeme ve deneme gerçekleridir.
 */

export type HomeTrustBadge = {
  id: "paytr" | "free-trial" | "invoice" | "local";
  label: string;
  hint: string;
};

export const HOME_TRUST_BADGES: readonly HomeTrustBadge[] = [
  {
    id: "paytr",
    label: "PayTR 3D Secure güvencesi",
    hint: "Kartın platformda saklanmaz; ödeme PayTR üzerinden işlenir.",
  },
  {
    id: "free-trial",
    label: "Tezgâh ve açık araçlar kartsız denenir",
    hint: "Tezgâh misafir kotası ve ücretsiz araçlar kayıt veya kart istemez.",
  },
  {
    id: "invoice",
    // Yasal metinle hizalı (legal-launch B.6): otomatik e-Arşiv / anında GİB vaadi yok.
    label: "Kurumsal e-Arşiv fatura",
    hint: "Ödeme sonrası faturan e-postana iletilir.",
  },
  {
    id: "local",
    label: "KDV dahil TL hesabı",
    hint: "Satış fiyatını KDV dahil gir; komisyon ve kargo net kârından düşülür.",
  },
] as const;

const COMMERCE_CHANNEL_LABEL: Record<CommerceChannelName, string> = {
  TRENDYOL: "Trendyol",
  HEPSIBURADA: "Hepsiburada",
  AMAZON: "Amazon TR",
  N11: "N11",
};

export type HomeChannelBadge = {
  id: string;
  label: string;
};

/**
 * Desteklenen pazaryeri kanalı rozetleri — `COMMERCE_CHANNELS`'tan türetilir;
 * kanal eklenip çıkarıldıkça sayı ve liste koddan gelir, kopyaya yazılmaz.
 */
export const HOME_CHANNEL_BADGES: readonly HomeChannelBadge[] = COMMERCE_CHANNELS.map(
  (channel) => ({
    id: `channel-${channel.toLowerCase()}`,
    label: COMMERCE_CHANNEL_LABEL[channel],
  }),
);

/**
 * Faz 1 Tedavi — sayaç eşiği altında kalan boşluğu dolduran **doğrulanabilir
 * ürün gerçekleri**. Uydurma kullanıcı/referans sayısı yoktur; her satır koddan
 * türeyen bir olguya dayanır (kanal listesi, kamu araç rotaları, ödeme ve yasal
 * gerçekler). Sayaçlar eşiği aşınca dinamik kanıt şeridi bunların yerini alır.
 */

export type HomeProofFallbackLine = {
  id: "trial" | "founder" | "cancel" | "contact";
  label: string;
  hint: string;
};

export const HOME_PROOF_FALLBACK_LINES: readonly HomeProofFallbackLine[] = [
  {
    id: "trial",
    label: `İlk ${TRIAL_PERIOD_DAYS} gün ücretsiz`,
    hint: TRIAL_VERIFY_LINE,
  },
  {
    id: "founder",
    label: "Anahtar teslim kurulum",
    hint: "Bilgilerini gönder; mağaza bağlantını ve ilk ayarlarını biz yapıp hazır teslim edelim.",
  },
  {
    id: "cancel",
    label: "Tek tıkla iptal",
    hint: TRIAL_CANCEL_LINE,
  },
  {
    id: "contact",
    label: "Ekiple doğrudan iletişim",
    hint: "E-posta veya WhatsApp üzerinden ekibe yazarsın.",
  },
] as const;
