import { TEZGAH_DELIVERY_SIGNATURE } from "@/lib/tezgah/delivery-signature";

const FORMULA_START = /^[=+\-@\t]/;

export const ECOMMERCE_CSV_COLUMNS = [
  "Stok Kodu",
  "Ürün Adı",
  "Kısa Açıklama",
  "Detaylı Açıklama",
  "SEO Başlık",
  "SEO Açıklama",
  "Etiketler",
  "Kategori",
  "Müşteri Soru-Cevap",
] as const;

export type EcommerceCsvInput = {
  markdown: string;
  productName?: string;
  category?: string;
};

export type ParsedEcommerceCard = {
  sku: string;
  title: string;
  shortDescription: string;
  detailedDescription: string;
  seoTitle: string;
  seoDescription: string;
  tags: string;
  category: string;
  faq: string;
};

function csvCell(value: string): string {
  let cell = value.replace(/\r\n/g, " ").replace(/[\r\n]/g, " ").trim();
  if (FORMULA_START.test(cell)) {
    cell = `'${cell}`;
  }
  if (/[",]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

function normalizeHeading(heading: string): string {
  return heading
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/\s+/g, " ")
    .trim();
}

function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^[-*•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildSku(title: string): string {
  const ascii = title
    .toLocaleUpperCase("tr-TR")
    .replace(/İ/g, "I")
    .replace(/I/g, "I")
    .replace(/Ğ/g, "G")
    .replace(/Ü/g, "U")
    .replace(/Ş/g, "S")
    .replace(/Ö/g, "O")
    .replace(/Ç/g, "C")
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24)
    .replace(/-+$/, "");
  return ascii ? `YTK-${ascii}` : "YTK-URUN-001";
}

function clipWords(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) {
    return clean;
  }
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim();
}

function parseSections(markdown: string): Map<string, string> {
  const sections = new Map<string, string>();
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let currentKey = "";
  let buffer: string[] = [];

  const flush = () => {
    if (currentKey) {
      sections.set(currentKey, buffer.join("\n").trim());
    }
  };

  for (const line of lines) {
    const match = /^##\s+(.+)$/.exec(line.trim());
    if (match && match[1]) {
      flush();
      currentKey = normalizeHeading(match[1]);
      buffer = [];
    } else if (currentKey) {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

function parseCategoryLine(markdown: string): string {
  const match = markdown.replace(/\r\n/g, "\n").match(/^Kategori:\s*(.+)$/im);
  return (match?.[1] ?? "").trim();
}

export function parseEcommerceMarkdown(input: EcommerceCsvInput): ParsedEcommerceCard {
  const sections = parseSections(input.markdown);

  let rawTitle = "";
  let rawDescription = "";
  let rawKeywords = "";
  let rawFaq = "";

  for (const [key, value] of sections.entries()) {
    if (!rawTitle && key.includes("baslik")) {
      rawTitle = value;
    } else if (!rawFaq && (key.includes("soru") || key.includes("yanit") || key.includes("sss"))) {
      rawFaq = value;
    } else if (!rawDescription && (key.includes("aciklama") || key.includes("urun"))) {
      rawDescription = value;
    } else if (!rawKeywords && (key.includes("seo") || key.includes("anahtar") || key.includes("etiket"))) {
      rawKeywords = value;
    }
  }

  const title = stripMarkdownFormatting(rawTitle) || (input.productName ?? "").trim() || "Ürün";
  const detailedDescription =
    stripMarkdownFormatting(rawDescription) || stripMarkdownFormatting(input.markdown);

  const firstBulletOrSentence =
    rawDescription
      .split("\n")
      .map((line) => stripMarkdownFormatting(line))
      .find((line) => line.length > 0) ?? detailedDescription;

  const shortDescription = clipWords(firstBulletOrSentence, 160);
  const seoTitle = clipWords(title, 60);
  const seoDescription = clipWords(shortDescription || detailedDescription, 155);

  const tags = stripMarkdownFormatting(rawKeywords)
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .join(", ");

  const category = parseCategoryLine(input.markdown) || (input.category ?? "").trim();
  const faq = stripMarkdownFormatting(rawFaq);

  return {
    sku: buildSku(title),
    title,
    shortDescription,
    detailedDescription,
    seoTitle,
    seoDescription,
    tags: tags || category,
    category,
    faq,
  };
}

/**
 * E-Ticaret uyumlu ürün kartı CSV çıktısı (İkas, Ticimax, Ideasoft, Trendyol/Hepsiburada).
 * UTF-8 BOM (`\uFEFF`) Türkçe Excel uyumluluğu içindir.
 */
export function buildEcommerceCsv(input: EcommerceCsvInput): string {
  const parsed = parseEcommerceMarkdown(input);
  const row = [
    parsed.sku,
    parsed.title,
    parsed.shortDescription,
    parsed.detailedDescription,
    parsed.seoTitle,
    parsed.seoDescription,
    parsed.tags,
    parsed.category,
    parsed.faq,
  ];
  const lines = [ECOMMERCE_CSV_COLUMNS, row].map((cells) => cells.map((cell) => csvCell(cell)).join(","));
  return `\uFEFF${lines.join("\n")}\n# ${TEZGAH_DELIVERY_SIGNATURE}`;
}
