// Ücretsiz kamu araçlarından gelen lead kaynakları ve izin versiyonu.
// Browser/client ve route handler aynı whitelist'i kullanır.
export const PUBLIC_LEAD_SOURCES = [
  "tetkik",
  "profit-audit",
  "pos-audit",
  "desi-audit",
  "hibe-scan",
  "pilot",
  "newsletter",
] as const;

export type PublicLeadSource = (typeof PUBLIC_LEAD_SOURCES)[number];

export function isPublicLeadSource(value: unknown): value is PublicLeadSource {
  return (
    typeof value === "string" &&
    (PUBLIC_LEAD_SOURCES as readonly string[]).includes(value)
  );
}

// İzin metni değişirse bu versiyon da değişir; kayıt hangi metne onay verildiğini taşır.
export const PUBLIC_LEAD_CONSENT_VERSION = "public-lead-2026-12-25";

export type PublicLeadContextJson =
  | string
  | number
  | boolean
  | null
  | readonly PublicLeadContextJson[]
  | { readonly [key: string]: PublicLeadContextJson };
