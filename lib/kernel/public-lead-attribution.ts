/**
 * Şemasız public lead attribution notu. Lead kimliği rastgele cuid'dir; e-posta
 * veya form içeriği buraya yazılmaz. Ödeme şemasını değiştirmeden aynı tarayıcıdaki
 * sonraki CTA/ölçüm olaylarına kaynak bağlamaya yarar.
 */

import { isPublicLeadSource, type PublicLeadSource } from "@/lib/kernel/public-lead";

const PUBLIC_LEAD_ATTRIBUTION_KEY = "yetkin:public-lead-attribution";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export type PublicLeadAttribution = {
  leadId: string;
  source: PublicLeadSource;
  capturedAt: string;
};

function boxes(): Storage[] {
  if (typeof window === "undefined") return [];
  const output: Storage[] = [];
  try {
    output.push(window.localStorage);
  } catch {
    // erişilemez depo atlanır
  }
  try {
    output.push(window.sessionStorage);
  } catch {
    // erişilemez depo atlanır
  }
  return output;
}

function valid(input: unknown): PublicLeadAttribution | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const row = input as Partial<PublicLeadAttribution>;
  if (
    typeof row.leadId !== "string" ||
    !/^c[a-z0-9]{10,32}$/i.test(row.leadId) ||
    !isPublicLeadSource(row.source) ||
    typeof row.capturedAt !== "string"
  ) {
    return null;
  }
  const capturedAtMs = Date.parse(row.capturedAt);
  if (!Number.isFinite(capturedAtMs) || Date.now() - capturedAtMs > MAX_AGE_MS) return null;
  return { leadId: row.leadId, source: row.source, capturedAt: row.capturedAt };
}

export function rememberPublicLeadAttribution(input: {
  leadId: string;
  source: PublicLeadSource;
}): void {
  const payload = JSON.stringify({
    leadId: input.leadId,
    source: input.source,
    capturedAt: new Date().toISOString(),
  } satisfies PublicLeadAttribution);
  for (const box of boxes()) {
    try {
      box.setItem(PUBLIC_LEAD_ATTRIBUTION_KEY, payload);
      return;
    } catch {
      // Kota doluysa sonraki depo denenir.
    }
  }
}

export function readPublicLeadAttribution(): PublicLeadAttribution | null {
  for (const box of boxes()) {
    try {
      const parsed = valid(JSON.parse(box.getItem(PUBLIC_LEAD_ATTRIBUTION_KEY) ?? "null"));
      if (parsed) return parsed;
    } catch {
      // Bozuk veya erişilemez kayıt attribution üretmez.
    }
  }
  return null;
}
