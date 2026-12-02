const TITLE_MAX = 200;
const CATEGORY_MAX = 80;
const DESCRIPTION_MAX = 4_000;
const MARKDOWN_MAX = 20_000;
const FALLBACK_CATEGORY = "Genel";

const CARD_SECTIONS = ["Ürün açıklaması", "SEO anahtar kelimeleri", "Müşteri sorusu yanıtı"] as const;

export type EcommerceCardFields =
  | { ok: true; title: string; category: string; description: string }
  | { ok: false; error: string };

function sectionBody(markdown: string, heading: string): string {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start < 0) {
    return "";
  }
  const body: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (/^##\s+/.test(line)) {
      break;
    }
    body.push(line);
  }
  return body.join("\n").trim();
}

function firstLine(value: string): string {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0) ?? "";
}

/**
 * Tezgâh ürün kartı markdown'ını taslak alanlarına ayırır.
 * Başlık `## Başlık`, kategori `Kategori:` satırı, açıklama ise ürün metni + SEO + soru yanıtıdır.
 * Kategori hiç yoksa taslak `Genel` ile açılır; uzun başlık ve kategori sınırda kesilir.
 */
export function parseEcommerceCardMarkdown(
  markdown: string,
  fallback: { title?: string; category?: string } = {},
): EcommerceCardFields {
  const source = markdown.trim().slice(0, MARKDOWN_MAX);
  if (!source) {
    return { ok: false, error: "Ürün kartı boş." };
  }
  const categoryLine = source.match(/^Kategori:\s*(.+)$/im);
  const categoryRaw = (categoryLine?.[1] ?? fallback.category ?? "").trim().slice(0, CATEGORY_MAX);
  const titleRaw = (firstLine(sectionBody(source, "Başlık")) || (fallback.title ?? "").trim()).slice(0, TITLE_MAX);
  const blocks = CARD_SECTIONS.flatMap((heading) => {
    const body = sectionBody(source, heading);
    return body ? [`## ${heading}\n${body}`] : [];
  });
  const description = (blocks.length > 0 ? blocks.join("\n\n") : source).trim();
  if (!titleRaw) {
    return { ok: false, error: "Başlık okunamadı." };
  }
  if (!description) {
    return { ok: false, error: "Açıklama okunamadı." };
  }
  return {
    ok: true,
    title: titleRaw,
    category: categoryRaw || FALLBACK_CATEGORY,
    description,
  };
}

/** Havuz eylemi: markdown varsa kartı sunucu ayırır; yoksa düz alanlar stüdyo yolunda kalır. */
export function poolProductInput(body: Record<string, unknown>): EcommerceCardFields {
  const markdown = typeof body.markdown === "string" ? body.markdown : "";
  if (markdown.trim()) {
    return parseEcommerceCardMarkdown(markdown, {
      title: typeof body.title === "string" ? body.title : "",
      category: typeof body.category === "string" ? body.category : "",
    });
  }
  return {
    ok: true,
    title: typeof body.title === "string" ? body.title : "",
    category: typeof body.category === "string" ? body.category : "",
    description: typeof body.description === "string" ? body.description : "",
  };
}

export function ecommerceCardToDraftProduct(input: {
  title: string;
  category: string;
  description: string;
  onHandQty?: number;
}):
  | {
      ok: true;
      trimmed: boolean;
      body: {
        mode: "draft";
        title: string;
        description: string;
        category: string;
        attributes: [];
        other: "";
        sku: null;
        onHandQty: number;
        safetyBuffer: 0;
      };
    }
  | { ok: false; error: string } {
  const title = input.title.trim();
  const category = input.category.trim();
  const rawDescription = input.description.trim();
  if (title.length < 1 || category.length < 1 || rawDescription.length < 1) {
    return { ok: false, error: "Başlık, açıklama ve kategori zorunludur." };
  }
  if (title.length > TITLE_MAX) {
    return { ok: false, error: "Ürün adı en çok 200 karakter olmalıdır." };
  }
  if (category.length > CATEGORY_MAX) {
    return { ok: false, error: "Kategori en çok 80 karakter olmalıdır." };
  }
  const description = rawDescription.slice(0, DESCRIPTION_MAX);
  return {
    ok: true,
    trimmed: rawDescription.length > description.length,
    body: {
      mode: "draft",
      title,
      description,
      category,
      attributes: [],
      other: "",
        sku: null,
        onHandQty: input.onHandQty ?? 0,
        safetyBuffer: 0,
    },
  };
}
