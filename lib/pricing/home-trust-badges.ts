import { COMMERCE_CHANNELS, type CommerceChannelName } from "@/lib/commerce/marketplace-types";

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
    label: "Kredi kartı gerekmeden ücretsiz deneme",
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
    label: "Yerli altyapı",
    hint: "TRY, KDV ve Türkiye pazaryeri diliyle çalışan iş araçları.",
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
