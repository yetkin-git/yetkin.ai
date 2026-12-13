import type { Route } from "next";
import { formatPazaryeriProductBlock } from "@/lib/tezgah/pazaryeri/parse";

/** Ürün kartı → görsel stüdyo. Ürün adı ve özellikler query ile taşınır. */
export function ecommerceStudioPhotoHref(input: { productName: string; features: string }): Route {
  const productName = input.productName.trim().slice(0, 80) || "Ürün";
  const features = input.features.trim().slice(0, 800);
  const params = new URLSearchParams({
    tool: "studio-photo",
    productName,
    ...(features ? { features } : {}),
  });
  return `/tezgah?${params.toString()}` as Route;
}

/** Ürün kartı → reklam metni. Ürün adı işletme adına, özellikler teklife yazılır. */
export function ecommerceReklamHref(input: { productName: string; features: string }): Route {
  const productName = input.productName.trim().slice(0, 80) || "Ürün";
  const offer = (input.features.trim() || productName).slice(0, 400);
  const params = new URLSearchParams({
    tool: "reklam",
    businessName: productName,
    sector: "eticaret",
    place: "Türkiye",
    aim: "ecommerce",
    offer,
  });
  return `/tezgah?${params.toString()}` as Route;
}

function pazaryeriMarketFromEcommerce(market?: string): "trendyol" | "hepsiburada" | "amazon" {
  if (market === "hepsiburada" || market === "amazon") {
    return market;
  }
  return "trendyol";
}

/** Ürün kartı → pazaryeri katalog satırı. Kategori yoksa `Genel`. */
export function ecommercePazaryeriHref(input: {
  productName: string;
  features: string;
  category?: string;
  brand?: string;
  market?: string;
}): Route {
  const productName = input.productName.trim().slice(0, 80) || "Ürün";
  const products = formatPazaryeriProductBlock({
    name: productName,
    brand: input.brand?.trim().slice(0, 80),
    category: input.category?.trim().slice(0, 80),
    measure: input.features.trim().slice(0, 400),
  });
  const params = new URLSearchParams({
    tool: "pazaryeri",
    market: pazaryeriMarketFromEcommerce(input.market),
    products: products.slice(0, 2000),
  });
  return `/tezgah?${params.toString()}` as Route;
}
