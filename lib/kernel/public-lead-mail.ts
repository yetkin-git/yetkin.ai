import "server-only";

import { YETKIN_BRAND } from "@/lib/copy/brand";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import { canonicalUrl } from "@/lib/copy/seo";
import { sendAuthHtmlMail } from "@/lib/kernel/auth/confirmation-mail";
import type { AuthMailStatus } from "@/lib/kernel/auth/auth-mail-config";
import { logEvent } from "@/lib/kernel/observability/log";
import type { PublicLeadSource } from "@/lib/kernel/public-lead";

type PublicLeadMailContext = Record<string, string | number | boolean | null>;

const SOURCE_LABELS: Record<PublicLeadSource, string> = {
  tetkik: "Web Site Analizi",
  "profit-audit": "Pazaryeri Kâr Hesaplama",
  "pos-audit": "Sanal POS Komisyon Hesaplama",
  "desi-audit": "Kargo Desi Hesaplama",
  "hibe-scan": "Hibe Ön Taraması",
  pilot: "Pilot Başvurusu",
  newsletter: "Bülten Kaydı",
};

const SOURCE_RETURN_PATHS: Record<PublicLeadSource, string> = {
  tetkik: "/tezgah?tool=tetkik",
  "profit-audit": "/pazaryeri-kar-hesaplama",
  "pos-audit": "/sanal-pos-komisyon-hesaplama",
  "desi-audit": "/kargo-desi-hesaplama",
  "hibe-scan": "/#home-grant",
  pilot: "/iletisim?konu=pilot",
  newsletter: "/",
};

const CONTEXT_LABELS: Record<string, string> = {
  score: "Skor",
  maxScore: "Azami skor",
  passedCheckCount: "Geçen kontrol",
  totalCheckCount: "Toplam kontrol",
  ttfbMs: "İlk bayt süresi (ms)",
  htmlBytes: "HTML boyutu (bayt)",
  techSeoCount: "Teknik SEO bulgusu",
  marketplace: "Pazaryeri",
  commissionMinor: "Komisyon",
  netMinor: "Net tutar",
  marginBps: "Marj",
  breakEvenMinor: "Başabaş tutar",
  provider: "Sağlayıcı",
  grossMinor: "Brüt tutar",
  totalFeeMinor: "Toplam ücret",
  effectiveCostBps: "Efektif maliyet",
  lengthCm: "Uzunluk (cm)",
  widthCm: "Genişlik (cm)",
  heightCm: "Yükseklik (cm)",
  weightKg: "Ağırlık (kg)",
  volumeCm3: "Hacim (cm³)",
  billableDesi: "Faturalanan desi",
  cargoMinor: "Kargo tutarı",
  matchCount: "Eşleşen çağrı",
  openCallCount: "Açık çağrı",
  eligibleCount: "Uygun görünen çağrı",
  matchScorePct: "Uygunluk skoru (%)",
  passedConstrained: "Zorunlu adımı geçen",
  constrainedCount: "Zorunlu adımlı çağrı",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMinor(value: number): string {
  return `₺${new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100)}`;
}

function formatContextValue(key: string, value: string | number | boolean | null): string {
  if (value === null) return "—";
  if (typeof value === "boolean") return value ? "Evet" : "Hayır";
  if (typeof value === "number") {
    if (key.endsWith("Minor")) return formatMinor(value);
    if (key.endsWith("Bps")) return `%${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(value / 100)}`;
    return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(value);
  }
  return value;
}

function contextRows(context: PublicLeadMailContext): Array<{ label: string; value: string }> {
  return Object.entries(context)
    .filter(([, value]) => value !== null && value !== "")
    .slice(0, 12)
    .map(([key, value]) => ({
      label: CONTEXT_LABELS[key] ?? key,
      value: formatContextValue(key, value),
    }));
}

/**
 * Public lead sonuç/onay postası. `context` route'ta whitelist'ten geçmiş,
 * minimize edilmiş skalar özetidir; serbest ürün adı/URL/e-posta bu noktaya gelmez.
 */
export function buildPublicLeadResultMail(input: {
  source: PublicLeadSource;
  context: PublicLeadMailContext;
}): { subject: string; text: string; html: string } {
  const sourceLabel = SOURCE_LABELS[input.source];
  const rows = contextRows(input.context);
  const returnUrl = canonicalUrl(SOURCE_RETURN_PATHS[input.source]);
  const summaryText = rows.length
    ? `\n\nÖzet:\n${rows.map((row) => `- ${row.label}: ${row.value}`).join("\n")}`
    : "";
  const summaryHtml = rows.length
    ? `<h2 style="margin:20px 0 8px;font-size:15px;line-height:22px;">Özet</h2><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;">${rows
        .map(
          (row) =>
            `<tr><td style="padding:6px 12px 6px 0;color:#526074;font-size:13px;line-height:20px;">${escapeHtml(row.label)}</td><td style="padding:6px 0;color:#0f172a;font-size:13px;line-height:20px;font-weight:600;text-align:right;">${escapeHtml(row.value)}</td></tr>`,
        )
        .join("")}</table>`
    : "";

  const text = [
    "Merhaba,",
    "",
    `${sourceLabel} araç özetin kaydedildi. Bu e-posta, formda paylaştığın minimize edilmiş sonuç özetini ve devam bağlantısını içerir.`,
    summaryText,
    "",
    `Araca dönmek veya hesabını yeniden kontrol etmek için: ${returnUrl}`,
    "",
    `Bu ileti açık rızanla gönderildi. Soru veya düzeltme için ${LEGAL_SUPPORT_EMAIL} adresine yazabilirsin.`,
    "",
    YETKIN_BRAND,
  ].join("\n");

  const html = `<!doctype html><html lang="tr"><body style="margin:0;background:#f4f7fb;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0f172a;"><main style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dbe4f0;border-radius:16px;padding:24px;"><p style="margin:0 0 14px;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#1d4ed8;">${escapeHtml(YETKIN_BRAND)}</p><h1 style="margin:0;font-size:22px;line-height:30px;">${escapeHtml(sourceLabel)} özetin kaydedildi</h1><p style="margin:14px 0 0;font-size:14px;line-height:22px;color:#334155;">Bu e-posta, formda paylaştığın minimize edilmiş sonuç özetini ve devam bağlantısını içerir.</p>${summaryHtml}<p style="margin:22px 0 0;"><a href="${escapeHtml(returnUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:12px;padding:11px 16px;font-size:14px;font-weight:700;">Araca dön</a></p><p style="margin:22px 0 0;font-size:12px;line-height:19px;color:#64748b;">Bu ileti açık rızanla gönderildi. Soru veya düzeltme için <a href="mailto:${escapeHtml(LEGAL_SUPPORT_EMAIL)}" style="color:#1d4ed8;">${escapeHtml(LEGAL_SUPPORT_EMAIL)}</a> adresine yazabilirsin.</p></main></body></html>`;

  return {
    subject: `${YETKIN_BRAND}: ${sourceLabel} özetin kaydedildi`,
    text,
    html,
  };
}

/** Gönderim sonucunu gizlemeden döndürür; PII (e-posta) log'a yazılmaz. */
export async function sendPublicLeadResultMail(input: {
  to: string;
  source: PublicLeadSource;
  context: PublicLeadMailContext;
  requestId?: string;
}): Promise<AuthMailStatus> {
  let status: AuthMailStatus = "failed";
  try {
    const letter = buildPublicLeadResultMail({ source: input.source, context: input.context });
    status = await sendAuthHtmlMail({
      to: input.to,
      subject: letter.subject,
      text: letter.text,
      html: letter.html,
      replyTo: LEGAL_SUPPORT_EMAIL,
      headers: { "X-Yetkin-Mail-Kind": "public-lead-result" },
    });
  } catch (error) {
    status = "failed";
    logEvent({
      level: "error",
      event: "public_lead.mail",
      requestId: input.requestId,
      route: "/api/public-lead",
      action: input.source,
      reason: "send_exception",
      errorName: error instanceof Error ? error.name : "unknown",
      status: 503,
    });
    return status;
  }
  logEvent({
    level: status === "sent" ? "info" : status === "unconfigured" ? "warn" : "error",
    event: "public_lead.mail",
    requestId: input.requestId,
    route: "/api/public-lead",
    action: input.source,
    reason: status,
    status: status === "sent" ? 200 : 503,
  });
  return status;
}
