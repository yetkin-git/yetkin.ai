import { z } from "zod";

/**
 * `site_meta` JSON şekli: başlık, açıklama ve işletme bilgileri.
 * Yazan: yayın API'si. Okuyan: kamu sayfası (yalnız `title` ve `description` basılır).
 * Biçimi bozuk satır sayfayı düşürmez; `parseSiteMeta` boş meta döner.
 */
const plainText = (max: number) =>
  z.string().trim().max(max).transform((value) => value.replace(/[<>]/g, "").trim());

export const siteMetaSchema = z.strictObject({
  title: plainText(120).optional(),
  description: plainText(300).optional(),
  businessName: plainText(120).optional(),
  place: plainText(120).optional(),
  phone: plainText(32).optional(),
});

export type SiteMeta = z.infer<typeof siteMetaSchema>;

export function parseSiteMeta(value: unknown): SiteMeta {
  const parsed = siteMetaSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

const TITLE_RE = new RegExp("<title[^>]*>([\\s\\S]*?)</title>", "i");
const DESCRIPTION_RE = new RegExp(
  "<meta\\s+name=[\"']description[\"']\\s+content=[\"']([^\"']*)[\"']",
  "i",
);

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'");
}

/** Üretilen sayfadan başlık/açıklama çıkarır (düz metin; HTML gömülmez). */
export function extractSiteMetaFromHtml(html: string): Pick<SiteMeta, "title" | "description"> {
  const title = TITLE_RE.exec(html)?.[1];
  const description = DESCRIPTION_RE.exec(html)?.[1];
  const out: Pick<SiteMeta, "title" | "description"> = {};
  if (title) {
    const clean = decodeBasicEntities(title).replace(/\s+/g, " ").trim().slice(0, 120);
    if (clean) {
      out.title = clean;
    }
  }
  if (description) {
    const clean = decodeBasicEntities(description).replace(/\s+/g, " ").trim().slice(0, 300);
    if (clean) {
      out.description = clean;
    }
  }
  return out;
}
