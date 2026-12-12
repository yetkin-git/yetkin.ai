/**
 * Şablon araçlarının (Web Site Oluşturucu, Mobil Vitrin) ücretsiz önizleme işareti.
 *
 * Önizleme HTML'i `iframe srcDoc` içinde gösterilir; sunucu tam teslimatı (`html`, `zipBase64`,
 * manifest) yalnız hak/kredi kapısı geçilince döndürür. Önizleme sayfasına, kapanmayan bir
 * şerit eklenir. Bu bir görsel işarettir; tarayıcıda çizilen önizlemenin kopyalanmasını
 * teknik olarak engellemez, yalnız indirilebilir temiz çıktıyı hak/kredi kapısına bağlar.
 */

export const TEMPLATE_PREVIEW_MARK_TEXT = "ÖNİZLEME — HTML ve ZIP indirmek için üretim hakkı veya kredisi gerekir" as const;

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

/** Önizleme şeridini kaldırır; yerel taslak arşivi / yayın adımı için temiz HTML verir. */
export function stripTemplatePreviewMark(html: string): string {
  return html.replace(/<div\s+data-tezgah-preview-mark=""[^>]*>[\s\S]*?<\/div>/i, "");
}
