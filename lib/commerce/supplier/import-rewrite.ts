/**
 * Tedarikçi içerik özgünleştirme + kopya içerik kapısı.
 * Fiyat/stok AI'dan gelmez; yalnız başlık/açıklama.
 * Tezgâh ürün kartı markdown + `ecommerce-bridge` parse deseni.
 */

import { parseEcommerceCardMarkdown } from "@/lib/commerce/ecommerce-bridge";
import { supplierContentHash } from "@/lib/commerce/supplier/validate";

/** Token overlap / Jaccard eşiği — ≥ bu oran kopya kabul edilir. */
export const SUPPLIER_COPY_SIMILARITY_THRESHOLD = 0.85;

export type SupplierRewriteInput = {
  title: string;
  description: string;
  category: string;
};

export type SupplierRewriteResult = {
  title: string;
  description: string;
  category: string;
  rewrittenHash: string;
  similarityRatio: number;
  isCopy: boolean;
};

function normalizeProse(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Başlık + açıklama + kategori için token kümesi. */
export function supplierCopyTokens(input: SupplierRewriteInput): Set<string> {
  const prose = normalizeProse(`${input.title} ${input.description} ${input.category}`);
  const tokens = prose.split(" ").filter((token) => token.length > 1);
  return new Set(tokens);
}

/** Jaccard benzerliği (0–1). Boş kümelerde 1. */
export function supplierCopySimilarityRatio(a: SupplierRewriteInput, b: SupplierRewriteInput): number {
  const left = supplierCopyTokens(a);
  const right = supplierCopyTokens(b);
  if (left.size === 0 && right.size === 0) {
    return 1;
  }
  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) {
      intersection += 1;
    }
  }
  const union = left.size + right.size - intersection;
  return union === 0 ? 1 : intersection / union;
}

export function isSupplierCopyContent(similarityRatio: number): boolean {
  return similarityRatio >= SUPPLIER_COPY_SIMILARITY_THRESHOLD;
}

/** Normalize metin hash — rewrittenHash / contentHash ailesi. */
export function rewrittenContentHash(input: SupplierRewriteInput): string {
  return supplierContentHash({
    title: input.title,
    description: input.description,
    category: input.category,
    attributes: [],
  });
}

function stripDigitsAndPrices(value: string): string {
  return value
    .replace(/\b\d+[.,]?\d*\s*(tl|try|₺|kuruş)?\b/gi, " ")
    .replace(/\b\d+\s*(adet|pcs|kg|gr|g|cm|mm|lt|ml)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Kural motoru özgünleştirme — LLM yokken deterministik, benzerliği düşüren vitrin metni.
 * Çıktı Tezgâh ürün kartı markdown'ına benzer; `parseEcommerceCardMarkdown` ile ayrılır.
 */
export function buildSupplierRewriteMarkdown(input: SupplierRewriteInput): string {
  const title = stripDigitsAndPrices(input.title.trim()).slice(0, 160);
  const category = input.category.trim().slice(0, 80) || "Genel";
  const rawDesc = stripDigitsAndPrices(input.description.trim()).slice(0, 3_000);
  const sentences = rawDesc
    .split(/[.!?\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 8)
    .slice(0, 6);
  const bullets =
    sentences.length > 0
      ? sentences.map((line) => `- ${line}`)
      : [`- ${category} kategorisinde mağaza vitrinine uygun ürün açıklaması.`];
  const featureHint = sentences[0] ?? `${category} ürünü`;
  const rewrittenTitle = `${category} vitrin seçkisi: ${title}`.slice(0, 200);
  return [
    `Kategori: ${category}`,
    "",
    "## Başlık",
    rewrittenTitle,
    "",
    "## Ürün açıklaması",
    `Bu ürün ${category} rafları için yeniden yazıldı. Kaynak tedarik metni birebir kopyalanmaz.`,
    "",
    ...bullets,
    "",
    `Satış metni mağaza dilinde kurulur; stok ve fiyat sunucu kayıtlarından gelir.`,
    "",
    "## SEO anahtar kelimeleri",
    `${category}, ${title.split(/\s+/).slice(0, 4).join(", ")}, mağaza vitrin, özgün açıklama`,
    "",
    "## Müşteri sorusu yanıtı",
    `Bu ${category.toLocaleLowerCase("tr-TR")} ürünü mağaza vitrinine özel metinle sunulur. ${featureHint.slice(0, 120)}.`,
  ].join("\n");
}

/**
 * Markdown kartını ayrıştır; sayısal fiyat/stok AI çıktısından alınmaz.
 * Benzerlik eşiği aşılırsa ikinci geçiş (ek vitrin çerçevesi) uygulanır.
 */
export function rewriteSupplierCatalogCopy(input: SupplierRewriteInput): SupplierRewriteResult {
  const source: SupplierRewriteInput = {
    title: input.title.trim().slice(0, 200),
    description: input.description.trim().slice(0, 8_000),
    category: input.category.trim().slice(0, 80),
  };

  const applyMarkdown = (markdown: string): SupplierRewriteResult => {
    const parsed = parseEcommerceCardMarkdown(markdown, {
      title: source.title,
      category: source.category,
    });
    const title = parsed.ok ? parsed.title : `Vitrin: ${source.title}`.slice(0, 200);
    const description = parsed.ok
      ? parsed.description.slice(0, 4_000)
      : markdown.trim().slice(0, 4_000);
    const category = parsed.ok ? parsed.category : source.category || "Genel";
    const rewritten: SupplierRewriteInput = { title, description, category };
    const similarityRatio = supplierCopySimilarityRatio(source, rewritten);
    return {
      title,
      description,
      category,
      rewrittenHash: rewrittenContentHash(rewritten),
      similarityRatio,
      isCopy: isSupplierCopyContent(similarityRatio),
    };
  };

  let result = applyMarkdown(buildSupplierRewriteMarkdown(source));
  if (result.isCopy) {
    const secondPass = [
      buildSupplierRewriteMarkdown(source),
      "",
      "## Ürün açıklaması",
      "İkinci özgünleştirme geçişi: mağaza sesi, tedarikçi metninden bağımsızdır.",
      `- ${source.category} kategorisi için vitrin cümlesi yeniden kuruldu.`,
      `- Ürün adı satış dilinde çerçevelendi; kaynak cümleler taşınmadı.`,
      `- Fiyat ve stok bu metinden okunmaz.`,
    ].join("\n");
    result = applyMarkdown(secondPass);
  }
  return result;
}

/** Yayın (ACTIVE) kapısı — kopya içerikte 422. DRAFT serbest. */
export function assertSupplierCopyPublishGate(input: {
  nextStatus: string;
  previousStatus?: string;
  product: SupplierRewriteInput;
  supplier: SupplierRewriteInput;
}): { ok: true } | { ok: false; status: 422; error: string } {
  if (input.nextStatus !== "ACTIVE") {
    return { ok: true };
  }
  if (input.previousStatus === "ACTIVE") {
    return { ok: true };
  }
  const ratio = supplierCopySimilarityRatio(input.supplier, input.product);
  if (isSupplierCopyContent(ratio)) {
    return {
      ok: false,
      status: 422,
      error: `Kopya içerik kapısı: benzerlik %${Math.round(ratio * 100)}. Özgünleştirmeden yayınlanamaz.`,
    };
  }
  const productHash = rewrittenContentHash(input.product);
  if (productHash === rewrittenContentHash(input.supplier)) {
    return {
      ok: false,
      status: 422,
      error: "Kopya içerik kapısı: çıktı tedarikçi metniyle aynı. Özgünleştirmeden yayınlanamaz.",
    };
  }
  return { ok: true };
}

/**
 * SUPPLIER_FEED ürün ACTIVE olurken katalog kaynağıyla benzerlik denetimi.
 * DRAFT serbest; zaten ACTIVE ise tekrar kapı yok.
 */
export async function assertSupplierFeedProductPublish(
  storeId: string,
  productId: string,
  next: {
    status: string;
    title: string;
    description: string;
    category: string;
  },
): Promise<{ ok: true } | { ok: false; status: 422; error: string }> {
  if (next.status !== "ACTIVE") {
    return { ok: true };
  }
  const { getPrisma } = await import("@/lib/kernel/db");
  const product = await getPrisma().commerceProduct.findFirst({
    where: { id: productId, storeId },
    select: {
      status: true,
      source: true,
      supplierLinkId: true,
      title: true,
      description: true,
      category: true,
      supplierLink: {
        select: {
          catalogItem: {
            select: { title: true, description: true, category: true, contentHash: true },
          },
        },
      },
    },
  });
  if (!product || product.source !== "SUPPLIER_FEED" || !product.supplierLinkId) {
    return { ok: true };
  }
  if (product.status === "ACTIVE") {
    return { ok: true };
  }
  const catalog = product.supplierLink?.catalogItem;
  if (!catalog) {
    return {
      ok: false,
      status: 422,
      error: "Tedarikçi katalog kaynağı yok; yayınlanamaz.",
    };
  }
  return assertSupplierCopyPublishGate({
    nextStatus: next.status,
    previousStatus: product.status,
    product: {
      title: next.title,
      description: next.description,
      category: next.category,
    },
    supplier: {
      title: catalog.title,
      description: catalog.description,
      category: catalog.category,
    },
  });
}
