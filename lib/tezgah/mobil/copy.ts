/**
 * 8. istasyon — Telefona Eklenebilen Vitrin (`tool=mobil`).
 * Şablon basar; AI maliyeti yoktur. Önizleme ücretsizdir; HTML/manifest/ZIP indirmesi sunucuda
 * hak/kredi kapısından geçer (Web Site Oluşturucu Basit seviyesiyle aynı kural).
 * Renk ve cümle kullanıcı metninden gelmez.
 */

export const MOBIL_TOOL_LABEL = "Telefona Eklenebilen Vitrin" as const;
export const MOBIL_FILENAME = "mobil-vitrin.html" as const;
export const MOBIL_ZIP_FILENAME = "mobil-vitrin.zip" as const;
export const MOBIL_MANIFEST_FILENAME = "manifest.json" as const;
export const MOBIL_SW_FILENAME = "sw.js" as const;
export const MOBIL_GUIDE_FILENAME = "YAYINLAMA_REHBERI.md" as const;
export const MOBIL_ICON_192 = "icons/icon-192.png" as const;
export const MOBIL_ICON_512 = "icons/icon-512.png" as const;

/** Dürüst yapısal kontrol rozetleri — sahte hız / Lighthouse skoru yoktur. */
export const MOBIL_STRUCTURAL_SEALS = [
  { id: "viewport", label: "Mobil Uyumlu (Viewport)" },
  { id: "xss", label: "Sıfır Script / XSS Korumalı" },
  { id: "conversion", label: "WhatsApp & Telefon Aksiyonları" },
  { id: "tabbar", label: "Alt Navigasyon Çubuğu" },
  { id: "manifest", label: "manifest.json & Ana Ekrana Ekle" },
  { id: "seo", label: "Semantik Başlık Yapısı" },
] as const;

export type MobilSealId = (typeof MOBIL_STRUCTURAL_SEALS)[number]["id"];

export const MOBIL_DESCRIPTION =
  "Tek tıkla WhatsApp ve arama aksiyonları, alt navigasyon çubuğu ve ana ekrana eklenebilir mobil vitrin. Teknik PWA paketi manifest.json ile hazırlanır." as const;
