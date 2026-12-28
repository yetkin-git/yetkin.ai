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

/**
 * Kapak / vitrin ekranı (`/`) etiketi.
 * TR pazar alışkanlığı: ziyaretçi "Anasayfa"yı kök sayfada bekler.
 * İç kokpit (`/dashboard`) `ANASAYFA_NAV_LABEL` ile ayrılır.
 */
export const ON_PANEL_NAV_LABEL = "Anasayfa" as const;

/**
 * İç özet ve modül yönetim ekranı (`/dashboard`) etiketi: sol menü, üst başlık.
 * Kök `/` "Anasayfa" olduğu için kokpit "Çalışma Alanım"dır — isim çatışması yok.
 */
export const ANASAYFA_NAV_LABEL = "Çalışma Alanım" as const;

/** Kamu üst çubuğunda oturumlu kullanıcıyı `/dashboard`'a taşıyan sağ buton. */
export const ANASAYFA_ENTER_CTA = "Çalışma alanına geç" as const;

export const PLATFORM_DISCOVERY_LINKS = [
  {
    href: "/e-ticaret",
    label: "E-Ticaret",
    title: "E-Ticaret",
  },
  {
    href: "/tezgah",
    label: TEZGAH_NAV_LABEL,
    title: TEZGAH_NAV_LABEL,
  },
  {
    href: "/hibe",
    label: "YetkinHibe",
    title: "YetkinHibe",
  },
  {
    href: "/career",
    label: "Kariyer",
    title: "Kariyer",
  },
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
    label: "Web Site Analizi",
    title: "Web Site Analizi",
  },
  {
    href: "/pazaryeri-kar-hesaplama",
    label: "Pazaryeri kâr hesaplama",
    title: "Pazaryeri kâr hesaplama",
  },
  {
    href: "/sanal-pos-komisyon-hesaplama",
    label: "Sanal POS komisyon hesaplama",
    title: "Sanal POS komisyon hesaplama",
  },
  {
    href: "/kargo-desi-hesaplama",
    label: "Kargo desi hesaplama",
    title: "Kargo desi hesaplama",
  },
  {
    href: "/sozluk",
    label: "Sözlük",
    title: "Sözlük",
  },
] as const;
