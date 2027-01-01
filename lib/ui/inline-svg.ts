/**
 * İstemciye basılan üretici SVG'leri için dar beyaz liste.
 *
 * Bu ürün QR ve barkod SVG'sini kendi kodunda üretir; kullanıcı HTML/SVG yüklemez.
 * Buna rağmen `dangerouslySetInnerHTML` sink'inde tek savunma noktası durur:
 * yalnız `<svg>` + `<rect>` iskeleti kabul edilir; metin, yabancı düğüm, betik,
 * olay niteliği ve `javascript:` URL'si taşıyan çıktı sessizce düşürülür.
 */

const SVG_OPEN_TAG = /^<svg(?:\s[^<>]*)?>/i;
const SVG_CLOSE_TAG = /^<\/svg\s*>$/i;
const RECT_TAG = /^<rect(?:\s[^<>]*)?\/>$/i;
const EVENT_HANDLER_ATTR = /(?:^|[\s"'`])on[a-z][a-z0-9_-]*\s*=/i;
const DANGEROUS_SCHEME = /javascript\s*:/i;

function unsafeTokenExists(svg: string): boolean {
  return (
    /<\s*script\b/i.test(svg) ||
    /<\s*foreignObject\b/i.test(svg) ||
    EVENT_HANDLER_ATTR.test(svg) ||
    DANGEROUS_SCHEME.test(svg)
  );
}

function isWhitespaceText(svg: string): boolean {
  return /^\s*$/.test(svg);
}

/** Yalnız üretici QR/barkod şekli: bir açılış svg, sıfır+ rect, bir kapanış svg. */
export function isSafeGeneratedInlineSvg(value: string | null | undefined): value is string {
  const svg = value?.trim() ?? "";
  if (!svg || unsafeTokenExists(svg)) {
    return false;
  }

  const open = svg.match(SVG_OPEN_TAG);
  if (!open || open.index !== 0) {
    return false;
  }
  const openTag = open[0];
  if (!svg.endsWith("</svg>")) {
    return false;
  }

  const body = svg.slice(openTag.length, -"</svg>".length);
  let cursor = 0;
  while (cursor < body.length) {
    const nextTag = body.indexOf("<", cursor);
    if (nextTag < 0) {
      return isWhitespaceText(body.slice(cursor));
    }
    if (!isWhitespaceText(body.slice(cursor, nextTag))) {
      return false;
    }
    const close = body.indexOf(">", nextTag);
    if (close < 0) {
      return false;
    }
    const tag = body.slice(nextTag, close + 1);
    if (!RECT_TAG.test(tag) || SVG_CLOSE_TAG.test(tag)) {
      return false;
    }
    cursor = close + 1;
  }
  return true;
}

/** Sink çağrısı için güvenli HTML; beyaz liste dışında `null` döner. */
export function safeGeneratedInlineSvg(value: string | null | undefined): string | null {
  return isSafeGeneratedInlineSvg(value) ? value.trim() : null;
}
