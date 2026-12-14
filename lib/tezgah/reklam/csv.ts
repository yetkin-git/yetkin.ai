import { REKLAM_AIM_CTA, REKLAM_AIM_META_CTA, type ReklamAim } from "@/lib/tezgah/reklam/copy";
import type { ReklamPackage } from "@/lib/tezgah/reklam/types";

const FORMULA_START = /^[=+\-@\t]/;

/**
 * CSV hücre kaçışı. `=`, `+`, `-`, `@` veya sekme ile başlayan değere kesme işareti eklenir.
 * UTF-8 BOM satır birleştirmede eklenir.
 */
export function reklamCsvCell(value: string): string {
  let cell = value.replace(/\r\n/g, " ").replace(/[\r\n]/g, " ");
  if (FORMULA_START.test(cell)) {
    cell = `'${cell}`;
  }
  if (/[",]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

function toCsv(columns: readonly string[], rows: readonly (readonly string[])[]): string {
  const lines = [columns, ...rows].map((cells) => cells.map((cell) => reklamCsvCell(cell)).join(","));
  return `\uFEFF${lines.join("\n")}\n`;
}

function metaCallToAction(pack: ReklamPackage): string {
  const match = (Object.entries(REKLAM_AIM_CTA) as [ReklamAim, string][]).find(
    ([, phrase]) => phrase === pack.aimCta,
  );
  return match ? REKLAM_AIM_META_CTA[match[0]] : REKLAM_AIM_META_CTA.visit;
}

export const REKLAM_GOOGLE_CSV_COLUMNS = [
  "Campaign",
  "Ad Group",
  "Headline 1",
  "Headline 2",
  "Headline 3",
  "Description 1",
  "Description 2",
  "Keywords",
  "Final URL",
] as const;

export const REKLAM_META_CSV_COLUMNS = [
  "Campaign Name",
  "Ad Set Name",
  "Ad Name",
  "Primary Text",
  "Headline",
  "Call To Action",
  "Creative Brief",
] as const;

/** Google Ads Editor uyumlu CSV. Üç varyant = üç satır. `finalUrl` boş bırakılabilir. */
export function buildGoogleAdsCsv(pack: ReklamPackage, finalUrl = ""): string {
  const landing = finalUrl.trim();
  const rows = pack.variants.map((variant) => [
    pack.businessName,
    variant.heading,
    variant.googleHeadlines[0],
    variant.googleHeadlines[1],
    variant.googleHeadlines[2],
    variant.googleDescriptions[0],
    variant.googleDescriptions[1],
    variant.keywords.join("; "),
    landing,
  ]);
  return toCsv(REKLAM_GOOGLE_CSV_COLUMNS, rows);
}

/** Meta Ads Manager uyumlu CSV. Creative Brief = kadraj + üst yazı + gizlenecek. */
export function buildMetaAdsCsv(pack: ReklamPackage): string {
  const rows = pack.variants.map((variant) => [
    pack.businessName,
    variant.heading,
    `${variant.heading} · ${pack.aimCta}`,
    variant.metaPrimary,
    variant.metaHeadline,
    metaCallToAction(pack),
    `Kadraj: ${variant.frame} | Görsel üstü yazı: ${variant.overlay} | Gösterilmeyecek: ${variant.hidden}`,
  ]);
  return toCsv(REKLAM_META_CSV_COLUMNS, rows);
}
