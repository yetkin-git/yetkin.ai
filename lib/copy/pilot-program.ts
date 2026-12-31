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
  "Erken erişim: ücretsiz kurulum ve kârlılık analizi" as const;

export const PILOT_BODY =
  "Erken erişim dönemi: Trendyol, Hepsiburada, Amazon TR veya N11’den bir mağazanın kurulumunu birlikte açarız; ilk 20 ürünün net kâr ve başabaş analizini ücretsiz çıkarırız. Başvuruna genelde 1 iş günü içinde döneriz; uygunsa ilk kurulum görüşmesini 3 iş günü içinde planlamayı hedefleriz. Karşılığında iki kısa geri bildirim görüşmesi ve zorlandığın adımlar hakkında yazılı not bekleriz. Adını veya mağazanı referans olarak yalnız ayrıca izin verirsen kullanırız." as const;

export const PILOT_CONTACT_SUBJECT = "PILOT | Erken Erişim Pilot Başvurusu" as const;

/** Pilot formu konu satırından tanınır; kullanıcı mesajı serbest metin olarak loglanmaz. */
export function isPilotContactSubject(subject: string): boolean {
  const normalized = subject.trim().toLocaleLowerCase("tr-TR");
  return (
    normalized === PILOT_CONTACT_SUBJECT.toLocaleLowerCase("tr-TR") ||
    normalized.startsWith("pilot |")
  );
}

export const PILOT_CONTACT_MESSAGE =
  "Merhaba, erken erişim pilot programına başvurmak istiyorum. Mağazam: " as const;

export const PILOT_CONTACT_HREF = "/iletisim?konu=pilot" as const;

export const PILOT_CONTACT_CTA = "Başvuru formunu aç" as const;

/** WhatsApp ön metni boş alanla bitmez; mağaza adını kullanıcı kendi yazar. */
export const PILOT_WHATSAPP_MESSAGE =
  "Merhaba, erken erişim pilot programına başvurmak istiyorum." as const;

export const PILOT_WHATSAPP_HREF =
  `https://wa.me/${LEGAL_ENTITY.whatsappE164}?text=${encodeURIComponent(PILOT_WHATSAPP_MESSAGE)}` as const;

export const PILOT_WHATSAPP_CTA = `WhatsApp'tan ulaş (${LEGAL_ENTITY.whatsappDisplay})` as const;
