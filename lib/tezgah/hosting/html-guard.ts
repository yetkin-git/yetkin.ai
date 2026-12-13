import { HOSTED_SITE_HTML_MAX_BYTES } from "@/lib/tezgah/hosting/site-gate";

/**
 * Yayın öncesi HTML kapısı. Üretici zaten betiksiz basar (`inspectDukkanSeals`);
 * bu kapı arşiv satırının sonradan bozulmuş olma ihtimaline karşı ikinci savunmadır.
 * Kamuya açılan HTML ayrıca kum havuzlu iframe içinde render edilir (sayfa tarafı).
 *
 * İzinli tek `<script>` biçimi: yürütülmeyen JSON-LD veri bloğu.
 */
const JSON_LD_BLOCK = /<script type="application\/ld\+json">[^<]*<\/script>/g;

export type HostedHtmlVerdict = { ok: true; bytes: number } | { ok: false; reason: string };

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
  if (/<\s*(iframe|object|embed|base|meta\s+http-equiv\s*=\s*["']?refresh)/i.test(withoutData)) {
    return { ok: false, reason: "Yayınlanacak sayfada gömülü çerçeve veya yönlendirme bulunamaz." };
  }
  return { ok: true, bytes };
}
