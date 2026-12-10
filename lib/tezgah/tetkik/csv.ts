import { TEZGAH_DELIVERY_SIGNATURE } from "@/lib/tezgah/delivery-signature";
import type { TetkikCheckId } from "@/lib/tezgah/tetkik/rubric";
import type { TetkikReport, TetkikTechSeoSignal } from "@/lib/tezgah/tetkik/types";

const FORMULA_START = /^[=+\-@\t]/;

export const TETKIK_CSV_COLUMNS = [
  "Kriter Adı",
  "Kategori",
  "Durum",
  "Puan",
  "Önerilen Aksiyon",
] as const;

const CHECK_CATEGORY: Record<TetkikCheckId, string> = {
  title: "SEO",
  metaDescription: "SEO",
  h1: "SEO",
  headingOrder: "SEO",
  langTr: "SEO",
  imageAlt: "SEO",
  https: "Güven",
  whatsappOrPhone: "Dönüşüm",
  emailOrForm: "Dönüşüm",
  cta: "Dönüşüm",
  viewport: "Performans & Mobil",
  ttfb: "Performans & Mobil",
  htmlSize: "Performans & Mobil",
};

const TECH_SEO_STATUS: Record<TetkikTechSeoSignal["status"], string> = {
  found: "Geçti",
  missing: "Kaldı",
  unchecked: "Ölçülemedi",
};

function csvCell(value: string): string {
  let cell = value.replace(/\r\n/g, " ").replace(/[\r\n]/g, " ").trim();
  if (FORMULA_START.test(cell)) {
    cell = `'${cell}`;
  }
  if (/[",]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

export function tetkikCsvFileName(report: TetkikReport): string {
  const slug = report.businessName
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `web-site-analizi-${slug || "rapor"}.csv`;
}

/**
 * Web Site Analizi (Tetkik) tablo CSV çıktısı.
 * UTF-8 BOM (`\uFEFF`) Türkçe Excel uyumluluğu içindir.
 */
export function buildTetkikCsv(report: TetkikReport): string {
  const rows: string[][] = report.checks.map((check) => [
    check.label,
    CHECK_CATEGORY[check.id] ?? "Genel",
    check.passed ? "Geçti" : "Kaldı",
    `${check.earned}/${check.weight}`,
    check.passed ? check.detail || "Kriter karşılanıyor." : check.opportunity,
  ]);

  for (const signal of report.techSeo ?? []) {
    rows.push([
      signal.label,
      "Teknik SEO",
      TECH_SEO_STATUS[signal.status],
      "—",
      signal.detail,
    ]);
  }

  const lines = [TETKIK_CSV_COLUMNS, ...rows].map((cells) => cells.map((cell) => csvCell(cell)).join(","));
  return `\uFEFF${lines.join("\n")}\n# ${TEZGAH_DELIVERY_SIGNATURE}`;
}
