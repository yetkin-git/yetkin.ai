import "server-only";

import { createHash } from "node:crypto";

import type { PublicLeadSource } from "@/lib/kernel/public-lead";

// Public lead bağlamı yalnız araç sonucunun minimize edilmiş özetini taşır.
// Serbest JSON doğrudan saklanmaz; kapsam, derinlik, anahtar ve boyut burada sınırlanır.
export const PUBLIC_LEAD_CONTEXT_LIMITS = {
  maxKeys: 20,
  maxDepth: 3,
  maxArrayItems: 10,
  maxStringLength: 160,
  maxSerializedBytes: 2048,
} as const;

// Kök anahtar whitelist'i kaynak bazlıdır. Liste dışı alan —ör. ürün adı, URL,
// serbest not— sunucuya güvense bile `context_json`'a yazılmaz.
export const PUBLIC_LEAD_CONTEXT_KEYS: Record<PublicLeadSource, readonly string[]> = {
  tetkik: [
    "score",
    "maxScore",
    "passedCheckCount",
    "totalCheckCount",
    "ttfbMs",
    "htmlBytes",
    "techSeoCount",
  ],
  "profit-audit": [
    "marketplace",
    "commissionMinor",
    "netMinor",
    "marginBps",
    "breakEvenMinor",
  ],
  "pos-audit": ["provider", "grossMinor", "totalFeeMinor", "netMinor", "effectiveCostBps"],
  "desi-audit": [
    "lengthCm",
    "widthCm",
    "heightCm",
    "weightKg",
    "volumeCm3",
    "billableDesi",
    "cargoMinor",
  ],
  "hibe-scan": [
    "matchCount",
    "openCallCount",
    "eligibleCount",
    "matchScorePct",
    "passedConstrained",
    "constrainedCount",
  ],
  pilot: [],
  newsletter: [],
} as const;

type SanitizedJson =
  | string
  | number
  | boolean
  | null
  | SanitizedJson[]
  | { [key: string]: SanitizedJson };

type SanitizedJsonObject = { [key: string]: SanitizedJson };

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_IN_TEXT_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const CONTEXT_KEY_RE = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const DANGEROUS_KEY_RE = /^(__proto__|prototype|constructor)$/i;
const MACHINE_ID_CONTEXT_KEYS = new Set(["marketplace", "provider"]);
const MACHINE_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SENSITIVE_KEY_TOKEN_RE =
  /(^|[_-])(email|eposta|e_posta|phone|telefon|tel|password|token|secret|cookie|ip|ip_address|address|adres|url|name|product_name|full_name|first_name|last_name)(?=$|[_-])/i;

function normalizeContextKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/-/g, "_")
    .toLowerCase();
}

function isSensitiveContextKey(key: string): boolean {
  return SENSITIVE_KEY_TOKEN_RE.test(normalizeContextKey(key));
}

function sanitizeString(value: string): string {
  return value
    .replace(CONTROL_CHARS_RE, " ")
    .replace(EMAIL_IN_TEXT_RE, "[redacted-email]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, PUBLIC_LEAD_CONTEXT_LIMITS.maxStringLength);
}

function sanitizeValue(value: unknown, depth: number): SanitizedJson | undefined {
  if (value === null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) && Math.abs(value) <= 1_000_000_000_000
      ? value
      : undefined;
  }
  if (typeof value === "string") return sanitizeString(value);

  if (Array.isArray(value)) {
    if (depth >= PUBLIC_LEAD_CONTEXT_LIMITS.maxDepth) return undefined;
    const items: SanitizedJson[] = [];
    for (const item of value.slice(0, PUBLIC_LEAD_CONTEXT_LIMITS.maxArrayItems)) {
      const sanitized = sanitizeValue(item, depth + 1);
      if (sanitized !== undefined) items.push(sanitized);
    }
    return items;
  }

  if (typeof value === "object") {
    if (depth >= PUBLIC_LEAD_CONTEXT_LIMITS.maxDepth) return undefined;
    const output: SanitizedJsonObject = {};
    let writtenKeys = 0;
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (writtenKeys >= PUBLIC_LEAD_CONTEXT_LIMITS.maxKeys) break;
      if (
        !CONTEXT_KEY_RE.test(key) ||
        DANGEROUS_KEY_RE.test(key) ||
        isSensitiveContextKey(key)
      ) {
        continue;
      }
      const sanitized = sanitizeValue(item, depth + 1);
      if (sanitized !== undefined) {
        output[key] = sanitized;
        writtenKeys += 1;
      }
    }
    return output;
  }

  return undefined;
}

export type PublicLeadContextSanitizeResult =
  | { ok: true; value: SanitizedJsonObject }
  | { ok: false; error: string };

export function sanitizePublicLeadContext(
  input: unknown,
  source: PublicLeadSource,
): PublicLeadContextSanitizeResult {
  if (input === undefined) return { ok: true, value: {} };
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "context object olmalı" };
  }

  const sanitized = sanitizeValue(input, 0);
  if (
    sanitized === undefined ||
    sanitized === null ||
    typeof sanitized !== "object" ||
    Array.isArray(sanitized)
  ) {
    return { ok: false, error: "context temizlenemedi" };
  }

  const allowedKeys = new Set(PUBLIC_LEAD_CONTEXT_KEYS[source]);
  const minimized: SanitizedJsonObject = {};
  for (const [key, value] of Object.entries(sanitized)) {
    if (!allowedKeys.has(key)) continue;
    // Kökte yalnız skalar özet saklanır; nested object/array yeni bir serbest metin
    // taşıyıcısına dönüşmez.
    if (value === null || typeof value !== "object") {
      if (
        typeof value === "string" &&
        MACHINE_ID_CONTEXT_KEYS.has(key) &&
        !MACHINE_ID_RE.test(value)
      ) {
        continue;
      }
      minimized[key] = value;
    }
  }

  const serialized = JSON.stringify(minimized);
  if (Buffer.byteLength(serialized, "utf8") > PUBLIC_LEAD_CONTEXT_LIMITS.maxSerializedBytes) {
    return { ok: false, error: "context çok büyük" };
  }

  return { ok: true, value: minimized };
}

export function buildPublicLeadDuplicateFingerprint(
  email: string,
  source: PublicLeadSource,
): string {
  return createHash("sha256")
    .update(`public-lead:v1:${source}:${email}`, "utf8")
    .digest("hex");
}
