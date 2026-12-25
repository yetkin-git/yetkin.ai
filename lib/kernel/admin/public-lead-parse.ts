import {
  PUBLIC_LEAD_SOURCES,
  PUBLIC_LEAD_STATUSES,
  type PublicLeadSource,
  type PublicLeadStatus,
} from "@/lib/kernel/public-lead";

export type PublicLeadStatusFilter = PublicLeadStatus | "ALL";
export type PublicLeadSourceFilter = PublicLeadSource | "ALL";

export type PublicLeadContextSummaryItem = {
  key: string;
  value: string;
};

export type PublicLeadAdminRow = {
  id: string;
  email: string;
  source: PublicLeadSource;
  status: PublicLeadStatus;
  marketingConsent: boolean;
  contextSummary: readonly PublicLeadContextSummaryItem[];
  createdAt: string;
};

export function parsePublicLeadStatusFilter(raw: string | null | undefined): PublicLeadStatusFilter {
  if (!raw || raw === "ALL") {
    return "ALL";
  }
  const upper = raw.trim().toUpperCase();
  return (PUBLIC_LEAD_STATUSES as readonly string[]).includes(upper)
    ? (upper as PublicLeadStatus)
    : "ALL";
}

export function parsePublicLeadSourceFilter(raw: string | null | undefined): PublicLeadSourceFilter {
  if (!raw || raw === "ALL") {
    return "ALL";
  }
  const normalized = raw.trim();
  return (PUBLIC_LEAD_SOURCES as readonly string[]).includes(normalized)
    ? (normalized as PublicLeadSource)
    : "ALL";
}

export function parsePublicLeadPatchBody(
  body: unknown,
): { status: PublicLeadStatus } | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Güncelleme gövdesi geçersiz." };
  }
  const record = body as Record<string, unknown>;
  const statusRaw = typeof record.status === "string" ? record.status.trim().toUpperCase() : "";
  if (!(PUBLIC_LEAD_STATUSES as readonly string[]).includes(statusRaw)) {
    return { error: "Lead durumu geçersiz." };
  }
  return { status: statusRaw as PublicLeadStatus };
}

function scalarLabel(value: unknown): string | null {
  if (typeof value === "string") {
    const text = value.replace(/\s+/g, " ").trim();
    return text ? text.slice(0, 80) : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (value === null) {
    return "null";
  }
  return null;
}

export function summarizePublicLeadContext(input: unknown): PublicLeadContextSummaryItem[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return [];
  }
  const rows: PublicLeadContextSummaryItem[] = [];
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    if (rows.length >= 8) {
      break;
    }
    const value = scalarLabel(raw);
    if (value !== null) {
      rows.push({ key, value });
    }
  }
  return rows;
}
