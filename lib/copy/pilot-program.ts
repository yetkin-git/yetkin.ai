import { LEGAL_ENTITY } from "@/lib/copy/legal-launch";

/**
 * Güven şeridi ve pilot program kopyası — ana sayfa ve fiyatlandırma ortak okur.
 * Uydurma müşteri sayısı, referans veya yorum basılmaz; yalnız gerçek ürün
 * sınırları ve destek kanalları yazılır. Kanal adresleri `legal-launch`'tan gelir.
 */

/** Pazaryeri entegrasyonunda veri ve onay sınırı (Commerce yüzeyi). */
export const COMMERCE_TRUST_LINES = [
  "API anahtarların şifreli saklanır",
  "Fiyat ve stok değişiklikleri senin onayın olmadan pazaryerine gönderilmez",
] as const;

export const PILOT_HEADLINE =
  "İlk 5 pazaryeri satıcısı için ücretsiz kurulum ve kârlılık analizi" as const;

export const PILOT_BODY =
  "Pilot kontenjanı sınırlı. Başvurunu destek kanalından ilet; kurulum ve kârlılık analizin ekibimizce yapılır." as const;

export const PILOT_EMAIL_CTA = "E-posta ile yaz" as const;

export const PILOT_WHATSAPP_CTA = `WhatsApp'tan ulaş (${LEGAL_ENTITY.whatsappDisplay})` as const;
