import type { Route } from "next";

export const PRODUCT_PROOF_SAMPLE_LABEL = "Örnek veriyle gösterim";

export type ProductProofItem = {
  id: "commerce" | "tezgah" | "hibe";
  title: string;
  note: string;
  href: Route;
  cta: string;
  image: string;
  width: number;
  height: number;
  alt: string;
};

/**
 * UX-01 kanıt vitrini. Görseller canlı müşteri verisi değildir; yerel arayüzde
 * genel örnek girdilerle üretilen gerçek ekran çıktılarıdır. `width`/`height`
 * dosyanın gerçek ölçüsüdür; CLS kalkanı için koddan değiştirilmez.
 */
export const PRODUCT_PROOF_ITEMS = [
  {
    id: "commerce",
    title: "Pazaryeri kâr sonucu",
    note: "Komisyon, tahmini katkı kârı, marj ve başabaş satış fiyatı aynı ekranda görünür.",
    href: "/pazaryeri-kar-hesaplama",
    cta: "Kâr hesaplayıcıyı aç",
    image: "/product-proof/commerce-profit-result.webp",
    width: 692,
    height: 535,
    alt: "Örnek pamuklu bebek battaniyesi için pazaryeri komisyon kesintisi, tahmini katkı kârı, katkı marjı, başabaş satış fiyatı ve ürün kartı taslağı sonuç ekranı",
  },
  {
    id: "tezgah",
    title: "Tezgâh üretim çıktısı",
    note: "Ölçülü ürün şeması aracı örnek girdiyi SVG, DXF, PDF ve üretim paketi aksiyonlarıyla gösterir.",
    href: "/tezgah?tool=technical-drawing",
    cta: "Tezgâhı aç",
    image: "/product-proof/tezgah-production-output.webp",
    width: 1152,
    height: 777,
    alt: "Örnek meşe raf girdisiyle Tezgâh ölçülü ürün şeması aracının ön, yan ve üst görünüm üreten gerçek çıktı ekranı",
  },
  {
    id: "hibe",
    title: "YetkinHibe tarama sonucu",
    note: "Örnek işletme profili açık çağrılarla eşleşir; kısıtlar ve uygun çağrılar açıkça listelenir.",
    href: "/hibe",
    cta: "Hibe taramasını aç",
    image: "/product-proof/hibe-scan-result.webp",
    width: 848,
    height: 860,
    alt: "Örnek metal raf üretim işletmesi profili için YetkinHibe açık çağrı tarama formu, geçen kısıt sayısı ve uygun çağrı listesi",
  },
] as const satisfies readonly ProductProofItem[];

export function productProofById(id: ProductProofItem["id"]): ProductProofItem {
  return PRODUCT_PROOF_ITEMS.find((item) => item.id === id) ?? PRODUCT_PROOF_ITEMS[0];
}
