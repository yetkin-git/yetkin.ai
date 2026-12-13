import type { TezgahDeskToolId } from "@/lib/tezgah/catalog";

/** Her aracın tek örnek senaryosu. «Örnekle doldur» bunu forma yazar. */
export const TEZGAH_EXAMPLES: Record<TezgahDeskToolId, Record<string, string>> = {
  proposal: {
    jobPost:
      "Kayseri'de üretim yapan KOBİ için B2B e-ticaret vitrini ve ERP stok/sipariş entegrasyonu istiyoruz. Excel sipariş akışı kapanacak; bayi paneli, stok düşümü ve fatura köprüsü teslim kapsamında olsun. Keşif sonrası netleşecek kalemler hariç 6 haftada canlıya alınsın.",
    expertise:
      "KOBİ e-ticaret altyapısı, ERP entegrasyonu ve sipariş otomasyonu; saha kurulumu ve eğitim dahil.",
    deliveryMode: "standard",
    senderCompany: "Marmara Dijital Çözümler Ltd. Şti.",
    clientCompany: "Anadolu Metal A.Ş.",
    budgetOrTimeline: "180.000 TL + KDV, 6 hafta teslim",
  },
  ecommerce: {
    productName: "Pamuklu bebek battaniyesi",
    market: "trendyol",
    brand: "SoftHome",
    category: "Anne ve bebek",
    targetAudience: "0-3 yaş bebek, günlük ev kullanımı",
    features:
      "100×100 cm, 220 GSM yıkanabilir pamuk, ekru renk, çift taraflı, makinede 30 °C yıkanır, hassas cilt için yumuşak doku",
  },
  tetkik: {
    url: "https://ornek-dukkan.com",
  },
  dukkan: {
    businessName: "Karaoğlu Fırın",
    sector: "restoran",
    level: "basit",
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
