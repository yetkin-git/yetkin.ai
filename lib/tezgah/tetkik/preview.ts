/**
 * Tetkik hafif site önizleme meta çıkarıcısı.
 * Yalnızca statik HTML başlık/meta/link etiketlerini okur; betik çalıştırmaz.
 */

export type TetkikSitePreview = {
  reachable: boolean;
  finalUrl: string;
  hostname: string;
  title: string;
  description: string;
  favicon: string | null;
  ogImage: string | null;
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  laquo: "«",
  raquo: "»",
  copy: "©",
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-z]+);/gi, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

function cleanText(raw: string, maxLength: number): string {
  const collapsed = decodeHtmlEntities(raw).replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLength) {
    return collapsed;
  }
  return `${collapsed.slice(0, maxLength - 1).trimEnd()}…`;
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(tag)) !== null) {
    const key = match[1]?.toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    if (key) {
      attrs[key] = val;
    }
  }
  return attrs;
}

function resolveHttpsUrl(candidate: string | undefined, baseUrl: string): string | null {
  const raw = candidate?.trim();
  if (!raw || raw.length > 1_000 || raw.startsWith("data:") || raw.startsWith("javascript:")) {
    return null;
  }
  try {
    const resolved = new URL(raw, baseUrl);
    if (resolved.protocol !== "https:") {
      return null;
    }
    return resolved.href;
  } catch {
    return null;
  }
}

export function extractTetkikPreviewMeta(html: string, finalUrl: string): TetkikSitePreview {
  const headMatch = html.match(/<head[\s>][\s\S]*?<\/head>/i);
  const scope = headMatch ? headMatch[0] : html.slice(0, 64_000);

  let ogTitle = "";
  let twitterTitle = "";
  let ogDescription = "";
  let metaDescription = "";
  let twitterDescription = "";
  let ogImage: string | null = null;
  let twitterImage: string | null = null;

  const metaTags = scope.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const attrs = parseAttributes(tag);
    const key = (attrs.property || attrs.name || "").toLowerCase().trim();
    const content = attrs.content?.trim() ?? "";
    if (!key || !content) {
      continue;
    }
    if (key === "og:title" && !ogTitle) {
      ogTitle = content;
    } else if (key === "twitter:title" && !twitterTitle) {
      twitterTitle = content;
    } else if (key === "og:description" && !ogDescription) {
      ogDescription = content;
    } else if (key === "description" && !metaDescription) {
      metaDescription = content;
    } else if (key === "twitter:description" && !twitterDescription) {
      twitterDescription = content;
    } else if ((key === "og:image" || key === "og:image:secure_url") && !ogImage) {
      ogImage = resolveHttpsUrl(content, finalUrl);
    } else if ((key === "twitter:image" || key === "twitter:image:src") && !twitterImage) {
      twitterImage = resolveHttpsUrl(content, finalUrl);
    }
  }

  const titleMatch = scope.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const htmlTitle = titleMatch?.[1] ?? "";

  let favicon: string | null = null;
  const linkTags = scope.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const attrs = parseAttributes(tag);
    const rel = (attrs.rel ?? "").toLowerCase().split(/\s+/);
    const isIcon = rel.includes("icon") || rel.includes("apple-touch-icon");
    if (isIcon && attrs.href) {
      const resolved = resolveHttpsUrl(attrs.href, finalUrl);
      if (resolved) {
        favicon = resolved;
        if (rel.includes("icon")) {
          break;
        }
      }
    }
  }

  let hostname = "";
  try {
    const parsed = new URL(finalUrl);
    hostname = parsed.hostname.replace(/^www\./i, "");
    if (!favicon) {
      favicon = `${parsed.origin}/favicon.ico`;
    }
  } catch {
    hostname = finalUrl;
  }

  return {
    reachable: true,
    finalUrl,
    hostname,
    title: cleanText(ogTitle || htmlTitle || twitterTitle, 120),
    description: cleanText(ogDescription || metaDescription || twitterDescription, 200),
    favicon,
    ogImage: ogImage ?? twitterImage,
  };
}
