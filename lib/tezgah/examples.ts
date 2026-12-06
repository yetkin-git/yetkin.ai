import type { TezgahDeskToolId } from "@/lib/tezgah/catalog";

/** Her aracın tek örnek senaryosu. «Örnekle doldur» bunu forma yazar. */
export const TEZGAH_EXAMPLES: Record<TezgahDeskToolId, Record<string, string>> = {
  proposal: {
    jobPost:
      "Mahalle fırını için tek sayfalık tanıtım istiyorum. WhatsApp sipariş butonu olsun, menü üç ürünle sınırlı kalsın.",
    expertise: "Web sitesi ve vitrin metni",
    deliveryMode: "standard",
  },
  ecommerce: {
    productName: "Pamuklu bebek battaniyesi",
    category: "Anne ve bebek",
    features: "100×100 cm, yıkanabilir pamuk, ekru renk, 0-3 yaş",
  },
  tetkik: {
    url: "https://ornek-dukkan.com",
  },
  dukkan: {
    businessName: "Karaoğlu Fırın",
    sector: "restoran",
    level: "standart",
    place: "Kadıköy, İstanbul",
    whatsapp: "05320000000",
    services: "Taze ekmek\nPoğaça\nSimit",
    tone: "sicak",
  },
  mobil: {
    businessName: "Karaoğlu Fırın",
    sector: "restoran",
    place: "Kadıköy, İstanbul",
    whatsapp: "05320000000",
    services: "Taze ekmek\nPoğaça\nSimit",
    tone: "sicak",
  },
  reklam: {
    businessName: "Karaoğlu Fırın",
    sector: "restoran",
    place: "Kadıköy, İstanbul",
    aim: "whatsapp",
    offer: "İkinci poğaça bedava",
  },
  pazaryeri: {
    market: "trendyol",
    products: "Pamuklu battaniye | SoftHome | 1499 | 25\nKategori: Anne ve bebek\nRenk: Ekru",
  },
  "studio-photo": {
    productName: "Pamuklu bebek battaniyesi",
    features: "100×100 cm, yıkanabilir, ekru",
    scene: "trendyol-white",
    galleryCount: "4",
  },
  "technical-drawing": {
    productName: "Meşe raf",
    widthMm: "120",
    heightMm: "80",
    depthMm: "40",
    material: "Kayın kontraplak 18 mm",
  },
  "saas-builder": {
    platform: "html",
    feature: "Kargo desi hesaplayıcı",
    widget: "cargo",
    title: "Kargo desi hesabı",
    detail: "Desi ve ücret hesabı",
  },
};
