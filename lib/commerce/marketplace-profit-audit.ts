import { parseEcommerceCardMarkdown } from "@/lib/commerce/ecommerce-bridge";
import { formatMinorCompact } from "@/lib/kernel/money/format";

/**
 * Kayıtsız pazaryeri kâr denetimi.
 * Komisyon, KDV dahil satış fiyatı üzerinden düşer.
 * Tutarlar kuruşta tutulur; yüzde gösterimi yalnız biçim sınırındadır.
 */

export const MARKETPLACE_PROFIT_PATH = "/pazaryeri-kar-hesaplama" as const;

export const MARKETPLACES = [
  { id: "trendyol", label: "Trendyol" },
  { id: "hepsiburada", label: "Hepsiburada" },
  { id: "amazon-tr", label: "Amazon TR" },
  { id: "n11", label: "N11" },
] as const;

export type MarketplaceId = (typeof MARKETPLACES)[number]["id"];

const TITLE_CAP = 100;
const NAME_CAP = 80;
const CATEGORY_CAP = 80;
const MAX_TL = 100_000_000;
const MAX_SENTENCE_WORDS = 25;

export const PROFIT_AUDIT_ERRORS = {
  marketplace: "Pazaryerini listeden seç.",
  product: "Ürün adını en az 2 karakter yaz.",
  sale: "Satış fiyatını KDV dahil TL olarak yaz.",
  cost: "Alış maliyetini TL olarak yaz.",
  cargo: "Kargo giderini TL olarak yaz. Yoksa 0 yaz.",
  commission: "Komisyon oranını 0 ile 100 arasında yaz.",
} as const;

export type ProfitAuditError = keyof typeof PROFIT_AUDIT_ERRORS;

export const PROFIT_AUDIT_BREAK_EVEN_BLOCKED =
  "Komisyon %100 iken başabaş fiyatı çıkmaz. Oranı 100'ün altına çek." as const;

export type MarketplaceProfitAudit = {
  marketplace: MarketplaceId;
  marketplaceLabel: string;
  commissionMinor: number;
  netMinor: number;
  /** 10000 = %100. Eksi marj zarardır. */
  marginBps: number;
  /** Kuruş. Komisyon payı satışın tamamını yutuyorsa ve gider varsa `null`. */
  breakEvenMinor: number | null;
  commissionLabel: string;
  netLabel: string;
  netAmountLabel: string;
  marginLabel: string;
  breakEvenLabel: string;
};

export type MarketplaceCardDraft = {
  title: string;
  category: string;
  bullets: readonly [string, string, string];
  markdown: string;
  tezgahHref: string;
};

export type MarketplaceProfitAuditOk = {
  ok: true;
  audit: MarketplaceProfitAudit;
  card: MarketplaceCardDraft;
};

export type MarketplaceProfitAuditFail = {
  ok: false;
  error: ProfitAuditError;
  message: string;
};

function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function wordCount(text: string): number {
  return text.split(/\s+/u).filter(Boolean).length;
}

function clipWords(text: string, max: number): string {
  const words = collapse(text).split(" ").filter(Boolean);
  if (words.length <= max) {
    return words.join(" ");
  }
  return words.slice(0, max).join(" ");
}

function leafCategory(category: string): string {
  const parts = category
    .split(">")
    .map((part) => collapse(part))
    .filter((part) => part.length > 0);
  return parts[parts.length - 1] ?? "";
}

export function parseTlInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, "");
  if (!trimmed || trimmed.startsWith("-")) {
    return null;
  }
  let normalized: string;
  if (trimmed.includes(",")) {
    normalized = trimmed.replace(/\./g, "").replace(",", ".");
  } else if ((trimmed.match(/\./g) ?? []).length > 1 || /^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    normalized = trimmed.replace(/\./g, "");
  } else {
    normalized = trimmed;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value > MAX_TL) {
    return null;
  }
  return value;
}

export function parsePercentInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, "").replace("%", "");
  if (!trimmed || trimmed.startsWith("-")) {
    return null;
  }
  const normalized = trimmed.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value > 100) {
    return null;
  }
  return value;
}

export function tlToMinor(tl: number): number {
  return Math.round(tl * 100);
}

export function formatAuditTry(minor: number): string {
  return formatMinorCompact(minor, "TRY");
}

export function formatAuditPercent(bps: number): string {
  const negative = bps < 0;
  const abs = Math.abs(bps);
  const whole = Math.trunc(abs / 100);
  const frac = abs % 100;
  const body = frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, "0")}`;
  return `${negative ? "-" : ""}${body} %`;
}

export function netAuditLabel(netMinor: number): "Net kâr" | "Net zarar" | "Başabaş" {
  if (netMinor > 0) {
    return "Net kâr";
  }
  if (netMinor < 0) {
    return "Net zarar";
  }
  return "Başabaş";
}

function marketplaceById(id: string): (typeof MARKETPLACES)[number] | null {
  return MARKETPLACES.find((row) => row.id === id) ?? null;
}

function listingTitle(productName: string, category: string): string {
  const name = collapse(productName);
  const leaf = leafCategory(category);
  const leafFold = leaf.toLocaleLowerCase("tr-TR");
  const nameFold = name.toLocaleLowerCase("tr-TR");
  const combined = leaf && !nameFold.includes(leafFold) ? `${name} ${leaf}` : name;
  if (combined.length <= TITLE_CAP) {
    return combined;
  }
  const cut = combined.slice(0, TITLE_CAP);
  const space = cut.lastIndexOf(" ");
  return (space > 40 ? cut.slice(0, space) : cut).trim();
}

function salesBullets(name: string, leaf: string, channel: string): [string, string, string] {
  const shortName = clipWords(name, 8);
  const shortLeaf = clipWords(leaf, 4);
  const first = `${shortName} ilk bakışta ne sattığını söyler.`;
  const second = shortLeaf
    ? `${shortLeaf} aramasında alıcı aynı kelimeyi başlıkta görür.`
    : `${channel} aramasında alıcı ürün adını başlıkta görür.`;
  const third = "Ölçü, renk ve paket notunu sen eklersin. Satış cümlesi hazır durur.";
  const bullets: [string, string, string] = [first, second, third];
  for (const line of bullets) {
    if (wordCount(line) > MAX_SENTENCE_WORDS) {
      return [
        "Başlık, ürün adını arama sonucunun ilk satırına koyar.",
        "Açıklama, alıcının ne aldığını üç maddede söyler.",
        "Ölçü, renk ve paket notunu sen eklersin.",
      ];
    }
  }
  return bullets;
}

function cardMarkdown(input: {
  title: string;
  category: string;
  bullets: readonly [string, string, string];
  productName: string;
  channel: string;
}): string {
  const categoryLine = input.category || "Genel";
  const keywords = [input.productName, leafCategory(input.category), input.channel, "ürün"]
    .map((part) => collapse(part))
    .filter((part, index, all) => part.length > 0 && all.indexOf(part) === index)
    .join(", ");
  const questionName = clipWords(input.productName, 8);
  return [
    `Kategori: ${categoryLine}`,
    "",
    "## Başlık",
    input.title,
    "",
    "## Ürün açıklaması",
    ...input.bullets.map((line) => `- ${line}`),
    "",
    "## SEO anahtar kelimeleri",
    keywords,
    "",
    "## Müşteri sorusu yanıtı",
    `${questionName} için ölçü, renk ve paket notunu ürün sayfasına sen eklersin.`,
  ].join("\n");
}

export function marketplaceCardTezgahHref(input: {
  productName: string;
  category: string;
  bullets: readonly string[];
}): string {
  const params = new URLSearchParams({
    tool: "ecommerce",
    productName: input.productName.slice(0, NAME_CAP),
  });
  const category = input.category.trim().slice(0, CATEGORY_CAP);
  if (category) {
    params.set("category", category);
  }
  const features = input.bullets.join(" ").trim().slice(0, 800);
  if (features.length >= 2) {
    params.set("features", features);
  }
  return `/tezgah?${params.toString()}`;
}

export function auditMarketplaceProfit(input: {
  marketplace: string;
  productName: string;
  category: string;
  saleRaw: string;
  costRaw: string;
  cargoRaw: string;
  commissionRaw: string;
}): MarketplaceProfitAuditOk | MarketplaceProfitAuditFail {
  const channel = marketplaceById(input.marketplace);
  if (!channel) {
    return { ok: false, error: "marketplace", message: PROFIT_AUDIT_ERRORS.marketplace };
  }
  const productName = collapse(input.productName).slice(0, NAME_CAP);
  if (productName.length < 2) {
    return { ok: false, error: "product", message: PROFIT_AUDIT_ERRORS.product };
  }
  const category = collapse(input.category).slice(0, CATEGORY_CAP);
  const saleTl = parseTlInput(input.saleRaw);
  if (saleTl == null) {
    return { ok: false, error: "sale", message: PROFIT_AUDIT_ERRORS.sale };
  }
  const costTl = parseTlInput(input.costRaw);
  if (costTl == null) {
    return { ok: false, error: "cost", message: PROFIT_AUDIT_ERRORS.cost };
  }
  const cargoTl = parseTlInput(input.cargoRaw);
  if (cargoTl == null) {
    return { ok: false, error: "cargo", message: PROFIT_AUDIT_ERRORS.cargo };
  }
  const commissionPercent = parsePercentInput(input.commissionRaw);
  if (commissionPercent == null) {
    return { ok: false, error: "commission", message: PROFIT_AUDIT_ERRORS.commission };
  }

  const saleMinor = tlToMinor(saleTl);
  const costMinor = tlToMinor(costTl);
  const cargoMinor = tlToMinor(cargoTl);
  const rateBps = Math.round(commissionPercent * 100);
  const commissionMinor = Math.round((saleMinor * rateBps) / 10_000);
  const netMinor = saleMinor - commissionMinor - costMinor - cargoMinor;
  const marginBps =
    saleMinor === 0
      ? netMinor === 0
        ? 0
        : netMinor < 0
          ? -10_000
          : 10_000
      : Math.round((netMinor * 10_000) / saleMinor);

  let breakEvenMinor: number | null;
  if (rateBps >= 10_000) {
    breakEvenMinor = costMinor + cargoMinor === 0 ? 0 : null;
  } else {
    const numerator = (costMinor + cargoMinor) * 10_000;
    breakEvenMinor = Math.ceil(numerator / (10_000 - rateBps));
  }

  const title = listingTitle(productName, category);
  const bullets = salesBullets(productName, leafCategory(category), channel.label);
  const markdown = cardMarkdown({
    title,
    category,
    bullets,
    productName,
    channel: channel.label,
  });
  const parsed = parseEcommerceCardMarkdown(markdown, { title, category });
  const card: MarketplaceCardDraft = {
    title: parsed.ok ? parsed.title : title,
    category: parsed.ok ? parsed.category : category || "Genel",
    bullets,
    markdown,
    tezgahHref: marketplaceCardTezgahHref({ productName, category, bullets }),
  };

  return {
    ok: true,
    audit: {
      marketplace: channel.id,
      marketplaceLabel: channel.label,
      commissionMinor,
      netMinor,
      marginBps,
      breakEvenMinor,
      commissionLabel: formatAuditTry(commissionMinor),
      netLabel: netAuditLabel(netMinor),
      netAmountLabel: formatAuditTry(netMinor),
      marginLabel: formatAuditPercent(marginBps),
      breakEvenLabel:
        breakEvenMinor == null ? PROFIT_AUDIT_BREAK_EVEN_BLOCKED : formatAuditTry(breakEvenMinor),
    },
    card,
  };
}
