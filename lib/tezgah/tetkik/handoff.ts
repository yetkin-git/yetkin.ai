import { normalizeDukkanWhatsapp } from "@/lib/tezgah/dukkan/schema";
import type { TetkikReport } from "@/lib/tezgah/tetkik/types";

const PHONE_CANDIDATE = /(?:\+?90|0)?\s*5(?:[\s\-()]?\d){9}/g;

/** Taranan metinde ilk geçerli TR cep numarasını dükkan WhatsApp alanına yazar. */
export function tetkikExtractWhatsapp(report: TetkikReport): string | null {
  const blobs = [
    report.narrative,
    report.pageSnippet?.h1 ?? "",
    report.pageSnippet?.title ?? "",
    report.pageSnippet?.metaDescription ?? "",
    report.pageSnippet?.ogTitle ?? "",
    ...(report.pageSnippet?.ctaTexts ?? []),
    ...report.checks.flatMap((check) => [check.detail, check.opportunity]),
    ...report.opportunities,
  ];
  for (const blob of blobs) {
    if (!blob) {
      continue;
    }
    const matches = blob.match(PHONE_CANDIDATE) ?? [];
    for (const match of matches) {
      const normalized = normalizeDukkanWhatsapp(match);
      if (normalized) {
        return `0${normalized.slice(2)}`;
      }
    }
    const wa = blob.match(/wa\.me\/(\d{10,15})/i);
    if (wa?.[1]) {
      const normalized = normalizeDukkanWhatsapp(wa[1]);
      if (normalized) {
        return `0${normalized.slice(2)}`;
      }
    }
  }
  return null;
}

/** Dükkan formuna taşınan ölçülmüş özet. Ağ çağrısı yok. */
export function tetkikDukkanBrief(report: TetkikReport): string {
  const gaps = report.checks.filter((check) => !check.passed).map((check) => check.label);
  const h1 = report.pageSnippet?.h1.trim() || report.pageTitle.trim();
  const ctas = (report.pageSnippet?.ctaTexts ?? []).map((text) => text.trim()).filter((text) => text.length > 0);
  const whatsappClosed = report.checks.some((check) => check.id === "whatsappOrPhone" && !check.passed);
  const lines = [
    `Ölçülen site: ${report.url}`,
    `Skor: ${report.score}/100`,
    h1 ? `Mevcut başlık: ${h1}` : "",
    ctas.length > 0 ? `Mevcut çağrılar: ${ctas.slice(0, 4).join(" · ")}` : "Belirgin çağrı metni yok.",
    whatsappClosed ? "WhatsApp veya telefon kapısı kapalı; vitrine WhatsApp alanı ekle." : "",
    gaps.length > 0 ? `Eksikler: ${gaps.join(", ")}` : "",
    report.opportunities.length > 0 ? `Fırsatlar: ${report.opportunities.slice(0, 4).join(" ")}` : "",
  ];
  return lines
    .filter((line) => line.length > 0)
    .join("\n")
    .slice(0, 1_200);
}
