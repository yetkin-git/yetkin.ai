import type { Route } from "next";
import type { StudioSceneId } from "@/lib/tezgah/pro/options";
import { formatPazaryeriProductBlock } from "@/lib/tezgah/pazaryeri/parse";

/** Görsel stüdyo → pazaryeri kataloğu. Ürün adı ve sahneye göre market ön-dolgulu. */
export function studioPhotoPazaryeriHandoffHref(input: {
  productName: string;
  scene: StudioSceneId;
  features?: string;
}): Route {
  const productName = input.productName.trim().slice(0, 80) || "Ürün";
  const features = (input.features?.trim() || `${productName} stüdyo görseli.`).slice(0, 800);
  const market =
    input.scene === "amazon-white" ? "amazon" : input.scene === "trendyol-white" ? "trendyol" : "trendyol";
  const products = formatPazaryeriProductBlock({
    name: productName,
    measure: features,
  });
  const params = new URLSearchParams({
    tool: "pazaryeri",
    market,
    products: products.slice(0, 2000),
  });
  return `/tezgah?${params.toString()}` as Route;
}

/** Görsel stüdyo → reklam paketi. Ürün adı ve görsel konsepti ön-dolgulu. */
export function studioPhotoReklamHandoffHref(input: {
  productName: string;
  sceneLabel: string;
  features?: string;
}): Route {
  const productName = input.productName.trim().slice(0, 80) || "Ürün";
  const features = (input.features?.trim() || `${productName} ürün görseli.`).slice(0, 200);
  const offer = `Görsel konsept: ${input.sceneLabel}. ${features}`.slice(0, 400);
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
