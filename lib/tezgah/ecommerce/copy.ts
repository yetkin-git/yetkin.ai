/**
 * E-Ticaret ürün kartı satış kanalları.
 * Başlık karakter tavanı bizim sınırımızdır; pazaryerinin o anki resmi limiti diye yazılmaz.
 */

export const ECOMMERCE_MARKET_IDS = [
  "trendyol",
  "hepsiburada",
  "amazon",
  "n11",
  "storefront",
] as const;

export type EcommerceMarketId = (typeof ECOMMERCE_MARKET_IDS)[number];

export const ECOMMERCE_MARKET_DEFAULT: EcommerceMarketId = "trendyol";

export const ECOMMERCE_MARKETS = [
  { id: "trendyol", label: "Trendyol", titleCap: 100 },
  { id: "hepsiburada", label: "Hepsiburada", titleCap: 150 },
  { id: "amazon", label: "Amazon Türkiye", titleCap: 200 },
  { id: "n11", label: "N11", titleCap: 150 },
  {
    id: "storefront",
    label: "Kendi E-Ticaret Sitem — İkas / Shopify / WooCommerce",
    titleCap: 150,
  },
] as const satisfies readonly { id: EcommerceMarketId; label: string; titleCap: number }[];

export function ecommerceMarket(id: string): (typeof ECOMMERCE_MARKETS)[number] {
  const market = ECOMMERCE_MARKETS.find((item) => item.id === id);
  return market ?? ECOMMERCE_MARKETS[0];
}
