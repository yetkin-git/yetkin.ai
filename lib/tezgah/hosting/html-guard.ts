import { HOSTED_SITE_HTML_MAX_BYTES } from "@/lib/tezgah/hosting/site-gate";

/**
 * Yayın öncesi HTML kapısı. Üretici zaten betiksiz basar (`inspectDukkanSeals`);
 * bu kapı arşiv satırının sonradan bozulmuş olma ihtimaline karşı ikinci savunmadır.
 * Kamuya açılan HTML ayrıca kum havuzlu iframe içinde render edilir (sayfa tarafı).
 *
 * İzinli tek `<script>` biçimi: yürütülmeyen JSON-LD veri bloğu.
 */
const JSON_LD_BLOCK = /<script type="application\/ld\+json">[^<]*<\/script>/g;

const NAMED_HTML_ENTITIES: Record<string, number> = {
  amp: 0x26,
  apos: 0x27,
  colon: 0x3a,
  gt: 0x3e,
  lt: 0x3c,
  newline: 0x0a,
  quot: 0x22,
  sol: 0x2f,
  tab: 0x09,
};

export type HostedHtmlVerdict = { ok: true; bytes: number } | { ok: false; reason: string };

function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|([a-z0-9]+));?/gi,
    (entity, hex: string | undefined, decimal: string | undefined, named: string | undefined) => {
      let codePoint: number | undefined;
      if (hex) {
        codePoint = Number.parseInt(hex, 16);
      } else if (decimal) {
        codePoint = Number.parseInt(decimal, 10);
      } else if (named) {
        codePoint = NAMED_HTML_ENTITIES[named.toLowerCase()];
      }
      if (
        codePoint === undefined ||
        !Number.isFinite(codePoint) ||
        codePoint < 0 ||
        codePoint > 0x10ffff
      ) {
        return entity;
      }
      try {
        return String.fromCodePoint(codePoint);
      } catch {
        return entity;
      }
    },
  );
}

function collectHtmlTags(html: string, tagName: "form" | "meta"): string[] {
  const tags: string[] = [];
  const opener = new RegExp(`<${tagName}\\b`, "gi");
  for (const match of html.matchAll(opener)) {
    const start = match.index;
    if (start === undefined) {
      continue;
    }
    let quote: '"' | "'" | null = null;
    for (let index = start; index < html.length; index += 1) {
      const char = html[index];
      if (quote) {
        if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        continue;
      }
      if (char === ">") {
        tags.push(html.slice(start, index + 1));
        break;
      }
    }
  }
  return tags;
}

function readHtmlAttribute(tag: string, name: "action" | "http-equiv"): string | null {
  const pattern = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\\u0060]+))`,
    "i",
  );
  const match = pattern.exec(tag);
  if (!match) {
    return null;
  }
  return decodeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? "");
}

function hasMetaRefresh(html: string): boolean {
  return collectHtmlTags(html, "meta").some(
    (tag) => readHtmlAttribute(tag, "http-equiv")?.trim().toLowerCase() === "refresh",
  );
}

function allowlistedFormAction(action: string): boolean {
  try {
    const url = new URL(action, "https://yetkin.ai");
    return (
      url.protocol === "https:" &&
      url.hostname === "api.whatsapp.com" &&
      url.pathname === "/send"
    );
  } catch {
    return false;
  }
}

function safeFormAction(rawAction: string | null): boolean {
  if (rawAction === null) {
    return true;
  }
  const action = rawAction.trim().replace(/[\u0000-\u0020\u007f]+/g, "");
  if (action === "" || action.startsWith("#")) {
    return true;
  }
  const external = /^[/\\]{2}/.test(action) || /^[a-z][a-z0-9+.-]*:/i.test(action);
  if (!external) {
    return true;
  }
  return allowlistedFormAction(action);
}

function hasExternalFormAction(html: string): boolean {
  return collectHtmlTags(html, "form").some(
    (tag) => !safeFormAction(readHtmlAttribute(tag, "action")),
  );
}

export function inspectHostedHtml(html: string): HostedHtmlVerdict {
  const bytes = new TextEncoder().encode(html).length;
  if (bytes === 0) {
    return { ok: false, reason: "Site içeriği boş." };
  }
  if (bytes > HOSTED_SITE_HTML_MAX_BYTES) {
    return { ok: false, reason: "Site içeriği yayın boyut sınırını aşıyor." };
  }
  if (!/<html[\s>]/i.test(html) && !/<body[\s>]/i.test(html)) {
    return { ok: false, reason: "Site içeriği geçerli bir sayfa olmalı." };
  }
  const withoutData = html.replace(JSON_LD_BLOCK, "");
  if (/<script/i.test(withoutData)) {
    return { ok: false, reason: "Yayınlanacak sayfada betik bulunamaz." };
  }
  if (/javascript\s*:/i.test(html)) {
    return { ok: false, reason: "Yayınlanacak sayfada javascript: bağlantısı bulunamaz." };
  }
  if (/<[^>]*\son[a-z0-9]+\s*=/i.test(withoutData)) {
    return { ok: false, reason: "Yayınlanacak sayfada olay özniteliği bulunamaz." };
  }
  if (/<\s*(iframe|object|embed|base)\b/i.test(withoutData) || hasMetaRefresh(withoutData)) {
    return { ok: false, reason: "Yayınlanacak sayfada gömülü çerçeve veya yönlendirme bulunamaz." };
  }
  if (hasExternalFormAction(withoutData)) {
    return { ok: false, reason: "Yayınlanacak sayfada dışarıya form gönderimi bulunamaz." };
  }
  return { ok: true, bytes };
}
