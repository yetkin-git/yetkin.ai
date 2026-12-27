import { YETKIN_BRAND } from "@/lib/copy/brand";
import { OG_IMAGE_SIZE, PAGE_SEO } from "@/lib/copy/seo";
import {
  PRODUCT_OG_IMAGE_SPECS,
  productOpenGraphImage,
} from "@/lib/ui/product-opengraph-image";

export const alt = `${PAGE_SEO.eTicaret.title} · ${YETKIN_BRAND}`;
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

/** `/e-ticaret` sosyal paylaşım kartı — Commerce vurgu rengiyle. */
export default function OpenGraphImage() {
  return productOpenGraphImage(PRODUCT_OG_IMAGE_SPECS.eTicaret);
}
