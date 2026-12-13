import { z } from "zod";
import {
  DUKKAN_DEFAULT_LEVEL,
  DUKKAN_DELIVERY_MODES,
  DUKKAN_LEGACY_LEVEL_ALIASES,
  DUKKAN_LEVELS,
  DUKKAN_SECTORS,
  DUKKAN_TONES,
  type DukkanDeliveryMode,
  type DukkanLevelId,
  type DukkanSectorId,
  type DukkanToneId,
} from "@/lib/tezgah/dukkan/copy";

const shortText = z.string().trim().min(2).max(80);
const optionalWindow = z.string().trim().max(450).optional().default("");

function enumIds<T extends string>(ids: readonly T[]): [T, ...T[]] {
  const [first, ...rest] = ids;
  if (!first) {
    throw new Error("Dükkan listesi boş.");
  }
  return [first, ...rest];
}

const sectorIds = enumIds(DUKKAN_SECTORS.map((sector) => sector.id));
const toneIds = enumIds(DUKKAN_TONES.map((tone) => tone.id));
const levelIds = enumIds(DUKKAN_LEVELS.map((level) => level.id));

export const dukkanGenerateRequestSchema = z
  .strictObject({
    businessName: shortText,
    sector: z.enum(sectorIds),
    level: z.preprocess(
      (value) => (typeof value === "string" ? (DUKKAN_LEGACY_LEVEL_ALIASES[value] ?? value) : value),
      z.enum(levelIds).optional().default(DUKKAN_DEFAULT_LEVEL),
    ),
    /**
     * `preview`: canlı önizleme (tüm seviyelerde ücretsiz, filigranlı). `download`: tam HTML/ZIP.
     * Standart ve Kurumsal indirme satın alma doğrulaması ister.
     */
    delivery: z.enum(DUKKAN_DELIVERY_MODES).optional().default("preview"),
    place: shortText,
    whatsapp: z.string().trim().min(10).max(32),
    services: z.string().trim().min(2).max(450),
    tone: z.enum(toneIds),
    packages: optionalWindow,
    hours: z.string().trim().max(120).optional().default(""),
    faq: optionalWindow,
    reviews: optionalWindow,
    heroImage: z.string().trim().max(200_000).optional().default(""),
    location: z.string().trim().max(300).optional().default(""),
    email: z.string().trim().max(254).optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (!normalizeDukkanWhatsapp(value.whatsapp)) {
      ctx.addIssue({ code: "custom", path: ["whatsapp"], message: "numara" });
    }
    if (!parseDukkanServices(value.services)) {
      ctx.addIssue({ code: "custom", path: ["services"], message: "hizmet" });
    }
    if (value.packages.trim() && !parseDukkanPackages(value.packages)) {
      ctx.addIssue({
        code: "custom",
        path: ["packages"],
        message: describeDukkanPackagesIssue(value.packages) ?? "Vitrin paketleri satırını kontrol et.",
      });
    }
    if (value.hours.trim() && (value.hours.trim().length < 2 || value.hours.trim().length > 120)) {
      ctx.addIssue({ code: "custom", path: ["hours"], message: "saat" });
    }
    if (value.faq.trim() && !parseDukkanFaq(value.faq)) {
      ctx.addIssue({
        code: "custom",
        path: ["faq"],
        message: describeDukkanFaqIssue(value.faq) ?? "SSS satırını kontrol et.",
      });
    }
    if (value.reviews.trim() && !parseDukkanReviews(value.reviews)) {
      ctx.addIssue({
        code: "custom",
        path: ["reviews"],
        message: describeDukkanReviewsIssue(value.reviews) ?? "Yorum satırını kontrol et.",
      });
    }
    if (value.heroImage.trim() && !normalizeDukkanHeroImage(value.heroImage)) {
      ctx.addIssue({ code: "custom", path: ["heroImage"], message: "gorsel" });
    }
    if (value.location.trim() && !normalizeDukkanLocation(value.location)) {
      ctx.addIssue({ code: "custom", path: ["location"], message: "konum" });
    }
    if (value.email.trim() && !normalizeDukkanEmail(value.email)) {
      ctx.addIssue({ code: "custom", path: ["email"], message: "eposta" });
    }
  });

/** `delivery` verilmezse `preview` sayılır; çağıranlar yalnızca indirme isterken yazar. */
export type DukkanGenerateRequest = Omit<
  z.infer<typeof dukkanGenerateRequestSchema>,
  "delivery" | "heroImage" | "location" | "email"
> & {
  delivery?: DukkanDeliveryMode;
  heroImage?: string;
  location?: string;
  email?: string;
};

export type DukkanPackage = {
  name: string;
  description: string;
  priceLabel: string;
};

export type DukkanFaqItem = {
  question: string;
  answer: string;
};

export type DukkanReview = {
  author: string;
  text: string;
};

export type DukkanDraft = {
  businessName: string;
  sector: DukkanSectorId;
  level: DukkanLevelId;
  place: string;
  whatsapp: string;
  services: string[];
  tone: DukkanToneId;
  packages: DukkanPackage[];
  hours: string | null;
  faq: DukkanFaqItem[];
  reviews: DukkanReview[];
  heroImage: string | null;
  location: string | null;
  email: string | null;
};

/** `05xx`, `5xx` ve `90…` biçimleri `90` + 10 haneli cep numarasına iner. */
export function normalizeDukkanWhatsapp(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^[\d\s+\-()]+$/.test(trimmed)) {
    return null;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  let national = "";
  if (digits.length === 12 && digits.startsWith("90")) {
    national = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    national = digits.slice(1);
  } else if (digits.length === 10) {
    national = digits;
  } else {
    return null;
  }
  if (!/^5\d{9}$/.test(national)) {
    return null;
  }
  return `90${national}`;
}

/** Satır satır 3–5 hizmet. Boş satır sayılmaz. */
export function parseDukkanServices(raw: string): string[] | null {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length < 3 || lines.length > 5) {
    return null;
  }
  if (lines.some((line) => line.length < 2 || line.length > 80)) {
    return null;
  }
  return lines;
}

/** Tek vitrin paketi satırı: `Ad | Kısa açıklama | Fiyat etiketi`. */
export function parsePackageLine(line: string): DukkanPackage | null {
  const parts = line.split("|").map((part) => part.trim());
  if (parts.length !== 3) {
    return null;
  }
  const [name, description, priceLabel] = parts;
  if (!name || !description || !priceLabel) {
    return null;
  }
  if (name.length > 60 || description.length > 120 || priceLabel.length > 40) {
    return null;
  }
  if (name.length < 2 || description.length < 2 || priceLabel.length < 1) {
    return null;
  }
  return { name, description, priceLabel };
}

/** Tek SSS satırı: `Soru | Cevap`. */
export function parseFaqLine(line: string): DukkanFaqItem | null {
  const parts = line.split("|").map((part) => part.trim());
  if (parts.length !== 2) {
    return null;
  }
  const [question, answer] = parts;
  if (!question || !answer) {
    return null;
  }
  if (question.length > 120 || answer.length > 200) {
    return null;
  }
  if (question.length < 2 || answer.length < 2) {
    return null;
  }
  return { question, answer };
}

/**
 * İsteğe bağlı vitrin paketleri. Satır: `Ad | Kısa açıklama | Fiyat etiketi`.
 * En çok 6 satır. Boş girdi `[]`.
 */
export function parseDukkanPackages(raw: string): DukkanPackage[] | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return [];
  }
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length > 6) {
    return null;
  }
  const packages: DukkanPackage[] = [];
  for (const line of lines) {
    const parsed = parsePackageLine(line);
    if (!parsed) {
      return null;
    }
    packages.push(parsed);
  }
  return packages;
}

/**
 * İsteğe bağlı SSS. Satır: `Soru | Cevap`. En çok 5 satır. Boş girdi `[]`.
 */
export function parseDukkanFaq(raw: string): DukkanFaqItem[] | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return [];
  }
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length > 5) {
    return null;
  }
  const items: DukkanFaqItem[] = [];
  for (const line of lines) {
    const parsed = parseFaqLine(line);
    if (!parsed) {
      return null;
    }
    items.push(parsed);
  }
  return items;
}

/**
 * İsteğe bağlı müşteri yorumları. Satır: `İsim | Yorum`. En çok 4 satır. Boş girdi `[]`.
 * Yorumu işletme sahibi yazar; araç yorum uydurmaz.
 */
export function parseDukkanReviews(raw: string): DukkanReview[] | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return [];
  }
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length > 4) {
    return null;
  }
  const items: DukkanReview[] = [];
  for (const line of lines) {
    const parts = line.split("|").map((part) => part.trim());
    if (parts.length !== 2) {
      return null;
    }
    const [author, text] = parts;
    if (!author || !text) {
      return null;
    }
    if (author.length < 2 || author.length > 40 || text.length < 2 || text.length > 200) {
      return null;
    }
    items.push({ author, text });
  }
  return items;
}

function nonemptyLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Paket satırındaki boru hatasını satır numarasıyla Türkçe söyler. Geçerliyse `null`. */
export function describeDukkanPackagesIssue(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const lines = nonemptyLines(trimmed);
  if (lines.length > 6) {
    return "En fazla 6 vitrin paketi satırı girebilirsin.";
  }
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const n = index + 1;
    const parts = line.split("|").map((part) => part.trim());
    if (parts.length !== 3) {
      return `Satır ${n}: «Paket adı | Kapsam | Fiyat veya Teklif» biçiminde 3 bölüm yaz. Şimdi ${parts.length} bölüm var.`;
    }
    const [name, description, priceLabel] = parts;
    if (!name || !description || !priceLabel) {
      return `Satır ${n}: paket adı, kapsam ve fiyat etiketinin üçü de dolu olmalı.`;
    }
    if (name.length < 2 || name.length > 60) {
      return `Satır ${n}: paket adı 2–60 karakter olmalı.`;
    }
    if (description.length < 2 || description.length > 120) {
      return `Satır ${n}: paket kapsamı 2–120 karakter olmalı.`;
    }
    if (priceLabel.length < 1 || priceLabel.length > 40) {
      return `Satır ${n}: fiyat etiketi 1–40 karakter olmalı.`;
    }
  }
  return null;
}

/** SSS satırındaki boru hatasını satır numarasıyla Türkçe söyler. Geçerliyse `null`. */
export function describeDukkanFaqIssue(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const lines = nonemptyLines(trimmed);
  if (lines.length > 5) {
    return "En fazla 5 SSS satırı girebilirsin.";
  }
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const n = index + 1;
    const parts = line.split("|").map((part) => part.trim());
    if (parts.length !== 2) {
      return `Satır ${n}: «Soru | Kısa cevap» biçiminde 2 bölüm yaz. Şimdi ${parts.length} bölüm var.`;
    }
    const [question, answer] = parts;
    if (!question || !answer) {
      return `Satır ${n}: soru ve cevabın ikisi de dolu olmalı.`;
    }
    if (question.length < 2 || question.length > 120) {
      return `Satır ${n}: soru 2–120 karakter olmalı.`;
    }
    if (answer.length < 2 || answer.length > 200) {
      return `Satır ${n}: cevap 2–200 karakter olmalı.`;
    }
  }
  return null;
}

/** Yorum satırındaki boru hatasını satır numarasıyla Türkçe söyler. Geçerliyse `null`. */
export function describeDukkanReviewsIssue(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const lines = nonemptyLines(trimmed);
  if (lines.length > 4) {
    return "En fazla 4 müşteri yorumu satırı girebilirsin.";
  }
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const n = index + 1;
    const parts = line.split("|").map((part) => part.trim());
    if (parts.length !== 2) {
      return `Satır ${n}: «Müşteri adı | Kısa yorum» biçiminde 2 bölüm yaz. Şimdi ${parts.length} bölüm var.`;
    }
    const [author, text] = parts;
    if (!author || !text) {
      return `Satır ${n}: müşteri adı ve yorumun ikisi de dolu olmalı.`;
    }
    if (author.length < 2 || author.length > 40) {
      return `Satır ${n}: müşteri adı 2–40 karakter olmalı.`;
    }
    if (text.length < 2 || text.length > 200) {
      return `Satır ${n}: yorum 2–200 karakter olmalı.`;
    }
  }
  return null;
}

const PIPE_FIELD_PATHS = new Set(["packages", "faq", "reviews"]);

/** Zod 400 gövdesini KOBİ diline çevirir; borulu alanlarda satır numarası korunur. */
export function formatDukkanGenerateError(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) {
    return "Alanları kısa ve net doldur.";
  }
  const path = String(issue.path[0] ?? "");
  if (PIPE_FIELD_PATHS.has(path) && issue.message && issue.message !== "paket" && issue.message !== "sss" && issue.message !== "yorum") {
    return issue.message;
  }
  return "Alanları kısa ve net doldur.";
}

const SAFE_IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const GOOGLE_MAPS_HOSTS = new Set([
  "google.com",
  "www.google.com",
  "maps.google.com",
  "maps.app.goo.gl",
  "goo.gl",
]);

/**
 * Yalnızca `https://` görsel URL'si veya sıkıştırılmış `data:image/(png|jpeg|webp);base64,...` kabul edilir.
 * SVG, `http://`, `javascript:` ve tırnak/etiket içeren dizgeler reddedilir.
 */
export function normalizeDukkanHeroImage(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (!trimmed.startsWith("https://") && !trimmed.startsWith("data:image/")) {
    return null;
  }
  if (/[\s"'<>]/.test(trimmed)) {
    return null;
  }
  if (trimmed.startsWith("data:image/")) {
    if (trimmed.length > 200_000) {
      return null;
    }
    return SAFE_IMAGE_DATA_URL.test(trimmed) ? trimmed : null;
  }
  if (trimmed.length > 1024) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isDukkanGoogleMapsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /[\s"'<>]/.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return false;
    }
    const host = parsed.hostname.toLocaleLowerCase("en-US");
    if (!GOOGLE_MAPS_HOSTS.has(host)) {
      return false;
    }
    if (host === "google.com" || host === "www.google.com" || host === "goo.gl") {
      return parsed.pathname.startsWith("/maps");
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Açık adres (2–300 karakter) veya geçerli bir `https://` Google Haritalar bağlantısı.
 * `http://`, `javascript:` veya geçersiz bağlantılar reddedilir.
 */
export function normalizeDukkanLocation(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 2 || trimmed.length > 300) {
    return null;
  }
  if (/^(?:https?|javascript|data|vbscript)\s*:/i.test(trimmed)) {
    return isDukkanGoogleMapsUrl(trimmed) ? new URL(trimmed).toString() : null;
  }
  return trimmed;
}

const DUKKAN_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

/**
 * İsteğe bağlı e-posta. Boş girdi `null`. Doluysa TLD ≥ 2 harf, ardışık nokta yok, href-güvenli.
 */
export function normalizeDukkanEmail(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > 254 || /["'<>]/.test(trimmed) || trimmed.includes("..")) {
    return null;
  }
  return DUKKAN_EMAIL_RE.test(trimmed) ? trimmed : null;
}

export function readDukkanDraft(input: DukkanGenerateRequest): DukkanDraft | null {
  const whatsapp = normalizeDukkanWhatsapp(input.whatsapp);
  const services = parseDukkanServices(input.services);
  const packages = parseDukkanPackages(input.packages ?? "");
  const faq = parseDukkanFaq(input.faq ?? "");
  const reviews = parseDukkanReviews(input.reviews ?? "");
  if (!whatsapp || !services || !packages || !faq || !reviews) {
    return null;
  }
  const hoursRaw = (input.hours ?? "").trim();
  if (hoursRaw && (hoursRaw.length < 2 || hoursRaw.length > 120)) {
    return null;
  }
  const heroImageRaw = (input.heroImage ?? "").trim();
  const heroImage = heroImageRaw ? normalizeDukkanHeroImage(heroImageRaw) : null;
  if (heroImageRaw && !heroImage) {
    return null;
  }
  const locationRaw = (input.location ?? "").trim();
  const location = locationRaw ? normalizeDukkanLocation(locationRaw) : null;
  if (locationRaw && !location) {
    return null;
  }
  const emailRaw = (input.email ?? "").trim();
  const email = emailRaw ? normalizeDukkanEmail(emailRaw) : null;
  if (emailRaw && !email) {
    return null;
  }
  return {
    businessName: input.businessName.trim(),
    sector: input.sector,
    level: input.level ?? DUKKAN_DEFAULT_LEVEL,
    place: input.place.trim(),
    whatsapp,
    services,
    tone: input.tone,
    packages,
    hours: hoursRaw.length >= 2 ? hoursRaw : null,
    faq,
    reviews,
    heroImage,
    location,
    email,
  };
}
