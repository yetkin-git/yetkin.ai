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
  "Erken erişim dönemi: kurulum ve ilk destek doğrudan ekipten. Başvuru formu konu ve mesajı hazır açar; mağaza bağlantını ve pazaryerini yazman yeterli. İkinci kanal olarak WhatsApp'tan da hazır mesajla yazabilirsin." as const;

export const PILOT_CONTACT_SUBJECT = "PILOT | İlk 5 Satıcı Pilot Başvurusu" as const;

export const PILOT_CONTACT_MESSAGE =
  "Merhaba, İlk 5 Satıcı Pilot programına başvurmak istiyorum. Mağazam: " as const;

export const PILOT_CONTACT_HREF = "/iletisim?konu=pilot" as const;

export const PILOT_CONTACT_CTA = "Başvuru formunu aç" as const;

export const PILOT_WHATSAPP_HREF =
  `https://wa.me/${LEGAL_ENTITY.whatsappE164}?text=${encodeURIComponent(PILOT_CONTACT_MESSAGE)}` as const;

export const PILOT_WHATSAPP_CTA = `WhatsApp'tan ulaş (${LEGAL_ENTITY.whatsappDisplay})` as const;
