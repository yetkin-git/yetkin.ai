/**
 * Şablon araçlarının (Web Site Oluşturucu, Mobil Vitrin) ücretsiz önizleme işareti.
 *
 * Önizleme HTML'i `iframe srcDoc` içinde gösterilir; sunucu tam teslimatı (`html`, `zipBase64`,
 * manifest) yalnız hak/kredi kapısı geçilince döndürür. Önizleme sayfasına, kapanmayan bir
 * şerit eklenir. Bu bir görsel işarettir; tarayıcıda çizilen önizlemenin kopyalanmasını
 * teknik olarak engellemez, yalnız indirilebilir temiz çıktıyı hak/kredi kapısına bağlar.
 */

export const TEMPLATE_PREVIEW_MARK_TEXT =
  "ÖNİZLEME — Tam siteyi gösterir; temiz HTML, ZIP ve rehber paketi indirmek üretim hakkı ister" as const;

const MARK_STYLE =
  "position:fixed;left:0;right:0;top:0;z-index:2147483647;margin:0;padding:6px 10px;background:#111;color:#fff;" +
  'font:700 12px/1.4 "Segoe UI",system-ui,sans-serif;text-align:center;pointer-events:none';

const MARK_HTML = `<div data-tezgah-preview-mark="" style="${MARK_STYLE}">${TEMPLATE_PREVIEW_MARK_TEXT}</div>`;

/** `<body>` açılışından hemen sonra şeridi ekler. Gövde etiketi yoksa başa ekler. */
export function markTemplatePreview(html: string): string {
  if (isMarkedTemplatePreview(html)) {
    return html;
  }
  const match = /<body\b[^>]*>/i.exec(html);
  if (!match) {
    return `${MARK_HTML}${html}`;
  }
  const end = match.index + match[0].length;
  return `${html.slice(0, end)}${MARK_HTML}${html.slice(end)}`;
}

export function isMarkedTemplatePreview(html: string): boolean {
  return html.includes("data-tezgah-preview-mark");
}

/**
 * Önizleme şeridini kaldırır; yerel taslak arşivi / yayın adımı için temiz HTML verir.
 * Açılış etiketini bulur, sonra iç içe `<div>` sayarak eşleşen `</div>`'e kadar siler;
 * işaretin içine sonradan eklenen etiketler erken kesme yapmaz.
 */
export function stripTemplatePreviewMark(html: string): string {
  const open = /<div\b[^>]*\bdata-tezgah-preview-mark\b[^>]*>/i.exec(html);
  if (!open) {
    return html;
  }
  const contentStart = open.index + open[0].length;
  const tagPattern = /<\/?div\b[^>]*>/gi;
  tagPattern.lastIndex = contentStart;
  let depth = 1;
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(html)) !== null) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) {
      return html.slice(0, open.index) + html.slice(match.index + match[0].length);
    }
  }
  // Kapanış yoksa (bozuk girdi) en azından şerit etiketini temizler.
  return html.slice(0, open.index) + html.slice(contentStart);
}
