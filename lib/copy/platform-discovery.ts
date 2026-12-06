/**
 * Platform keşif bağları — yasal footer sicilinden (`LEGAL_FOOTER_LINKS`) ayrıdır.
 * Kamu tabanı ve ürün vitrin şeridinde "Platform & Keşif" satırını besler.
 */
export const PLATFORM_DISCOVERY_NAV_LABEL = "Platform & Keşif" as const;

/**
 * `/rehber` için tek etiket: kamu menüsü, panel başlığı, footer ve sayfa eyebrow'u aynı adı
 * taşır. "Rehber" ile "Nasıl Çalışır?" aynı kavramdır; kullanıcı iki ayrı yer sanmasın.
 */
export const REHBER_NAV_LABEL = "Rehber" as const;

/** Tezgâh dış etiketi: içeride birden fazla üretim aracı vardır. Rota `/tezgah` değişmez. */
export const TEZGAH_NAV_LABEL = "Tezgâh" as const;

/** Kapak / vitrin ekranı (`/`) etiketi. İç çalışma merkezi (`/dashboard`) ile karışmaz. */
export const ON_PANEL_NAV_LABEL = "Ön Panel" as const;

/** İç özet ve modül yönetim ekranı (`/dashboard`) etiketi: sol menü, üst başlık, kamu üst çubuğu. */
export const ANASAYFA_NAV_LABEL = "Anasayfa" as const;

/** Kamu üst çubuğunda oturumlu kullanıcıyı `/dashboard`'a taşıyan sağ buton. */
export const ANASAYFA_ENTER_CTA = "Anasayfaya geç" as const;

export const PLATFORM_DISCOVERY_LINKS = [
  {
    href: "/rehber",
    label: REHBER_NAV_LABEL,
    title: "Görsel iş akışı ve süreç şeması",
  },
  {
    href: "/fiyatlandirma",
    label: "Fiyatlandırma",
    title: "Fiyatlandırma",
  },
  {
    href: "/tetkik",
    label: "Ücretsiz Site Tetkiki",
    title: "Ücretsiz site tetkiki",
  },
  {
    href: "/sozluk",
    label: "Sözlük",
    title: "Sözlük",
  },
] as const;
