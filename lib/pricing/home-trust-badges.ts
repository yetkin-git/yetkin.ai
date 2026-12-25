import { COMMERCE_CHANNELS, type CommerceChannelName } from "@/lib/commerce/marketplace-types";
import { PAGE_SEO } from "@/lib/copy/seo";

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

/**
 * Faz 1 Tedavi — sayaç eşiği altında kalan boşluğu dolduran **doğrulanabilir
 * ürün gerçekleri**. Uydurma kullanıcı/referans sayısı yoktur; her satır koddan
 * türeyen bir olguya dayanır (kanal listesi, kamu araç rotaları, ödeme ve yasal
 * gerçekler). Sayaçlar eşiği aşınca dinamik kanıt şeridi bunların yerini alır.
 */

/** Kayıtsız açık araç rotaları — `PAGE_SEO` kamu sayfalarından türetilir. */
const FREE_AUDIT_TOOL_PATHS = [
  PAGE_SEO.tetkik.path,
  PAGE_SEO.pazaryeriKar.path,
  PAGE_SEO.sanalPosKomisyon.path,
  PAGE_SEO.kargoDesi.path,
] as const;

export type HomeProofFallbackLine = {
  id: "channels" | "free-tools" | "payments" | "local";
  label: string;
  hint: string;
};

export const HOME_PROOF_FALLBACK_LINES: readonly HomeProofFallbackLine[] = [
  {
    id: "channels",
    label: `${HOME_CHANNEL_BADGES.length} pazaryeri entegrasyonu`,
    hint: `${HOME_CHANNEL_BADGES.map((channel) => channel.label).join(", ")} tek panelde.`,
  },
  {
    id: "free-tools",
    label: `${FREE_AUDIT_TOOL_PATHS.length} ücretsiz açık araç`,
    hint: "Kayıt veya kart istemeden çalışan analiz ve hesaplama sayfaları.",
  },
  {
    id: "payments",
    label: "PayTR 3D Secure ve e-Arşiv fatura",
    hint: "Kart platformda saklanmaz; ödeme PayTR üzerinden, fatura e-postana iletilir.",
  },
  {
    id: "local",
    label: "KVKK aydınlatma metni yayında",
    hint: "Yerli altyapı — TRY, KDV ve Türkiye pazaryeri diliyle çalışır.",
  },
] as const;
