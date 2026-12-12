import "server-only";

import { z } from "zod";
import { invokeLlm, type InvokeLlmDeps } from "@/lib/kernel/ai/llm-gateway";
import { getDefaultModelId } from "@/lib/kernel/ai/model-roles";
import { resolveProductModel } from "@/lib/kernel/ai/product-models";
import { AI_TOKEN_SOURCES } from "@/lib/kernel/ai/sources";
import { HTTP_RATE_LIMITS } from "@/lib/kernel/security/http-rate-limit";
import { DUKKAN_SECTORS, dukkanSectorById, type DukkanSectorId } from "@/lib/tezgah/dukkan/copy";
import {
  parseDukkanServices,
  parseFaqLine,
  parsePackageLine,
} from "@/lib/tezgah/dukkan/schema";

export const DUKKAN_AUTOFILL_ROLE = "LITE_STREAM" as const;
export const DUKKAN_AUTOFILL_MODEL_ID = getDefaultModelId(DUKKAN_AUTOFILL_ROLE);
export const DUKKAN_AUTOFILL_MAX_OUTPUT_TOKENS = 520;

function enumIds<T extends string>(ids: readonly T[]): [T, ...T[]] {
  const [first, ...rest] = ids;
  if (!first) {
    throw new Error("Dükkan sektör listesi boş.");
  }
  return [first, ...rest];
}

const sectorIds = enumIds(DUKKAN_SECTORS.map((sector) => sector.id));

export const dukkanAutofillRequestSchema = z.strictObject({
  businessName: z.string().trim().min(2).max(80),
  sector: z.enum(sectorIds),
  place: z.string().trim().min(2).max(80),
});

export type DukkanAutofillRequest = z.infer<typeof dukkanAutofillRequestSchema>;

export type DukkanAutofillData = {
  services: string;
  packages: string;
  hours: string;
  faq: string;
  model: string;
};

export type DukkanAutofillResult =
  | { ok: true; data: DukkanAutofillData }
  | { ok: false; status: 400 | 503; error: string };

export type AutofillDukkanDeps = InvokeLlmDeps & {
  invoke?: typeof invokeLlm;
  resolveModel?: () => Promise<string>;
};

const SYSTEM_PROMPT = [
  "Sen Yetkin.ai Web Site Oluşturucu form asistanısın.",
  "Verilen işletme adı, sektör ve şehir/ilçe bilgisine göre işletmeye özel, gerçekçi, abartısız ve Türkçe web sitesi form önerisi üret.",
  "YALNIZCA geçerli bir JSON nesnesi döndür; başka açıklama, markdown veya kod bloğu yazma.",
  'JSON şeması: {"services": string[], "packages": [{"name": string, "description": string, "priceLabel": string}], "hours": string, "faq": [{"question": string, "answer": string}]}',
  "Kurallar:",
  "- services: 3 veya 4 adet kısa ve net hizmet/ürün adı (her biri 4–65 karakter, emoji yok).",
  "- packages: 2 veya 3 adet vitrin paketi. Fiyat uydurma; priceLabel alanında yalnız 'Teklif al' veya 'Fiyat için yaz' kullan.",
  "- hours: Sektöre uygun tek satır çalışma saatleri (ör. 'Hafta içi 09:00–18:00, Cumartesi 09:00–14:00', 10–90 karakter).",
  "- faq: 2 veya 3 adet kısa ve gerçekçi soru-cevap (adres, fiyat veya tıbbi/hukuki garanti uydurma).",
  "- Hiçbir alanda '|' karakteri veya satır sonu kullanma.",
].join("\n");

function cleanInline(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") {
    return "";
  }
  return raw
    .replace(/\|/g, "-")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen)
    .trim();
}

/** AI satırını şema formatına çevir; geçersizse sessizce ele. */
function normalizeAutofillPackageLine(item: unknown): string | null {
  if (typeof item === "string") {
    const trimmed = item.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
    if (!trimmed) {
      return null;
    }
    const exact = parsePackageLine(trimmed);
    if (exact) {
      return `${exact.name} | ${exact.description} | ${exact.priceLabel}`;
    }
    const parts = trimmed
      .split("|")
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    if (parts.length === 0) {
      return null;
    }
    const name = cleanInline(parts[0], 60);
    const description = cleanInline(parts.length >= 2 ? parts[1] : parts[0], 120);
    const priceLabel =
      cleanInline(parts.length >= 3 ? parts.slice(2).join(" - ") : "Teklif al", 40) || "Teklif al";
    if (name.length < 2 || description.length < 2) {
      return null;
    }
    const line = `${name} | ${description} | ${priceLabel}`;
    return parsePackageLine(line) ? line : null;
  }
  if (!item || typeof item !== "object") {
    return null;
  }
  const row = item as Record<string, unknown>;
  const name = cleanInline(row.name, 60);
  const description = cleanInline(row.description, 120);
  const priceLabel = cleanInline(row.priceLabel, 40) || "Teklif al";
  if (name.length < 2 || description.length < 2) {
    return null;
  }
  const line = `${name} | ${description} | ${priceLabel}`;
  return parsePackageLine(line) ? line : null;
}

/** AI SSS satırını şema formatına çevir; geçersizse sessizce ele. */
function normalizeAutofillFaqLine(item: unknown): string | null {
  if (typeof item === "string") {
    const trimmed = item.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
    if (!trimmed) {
      return null;
    }
    const exact = parseFaqLine(trimmed);
    if (exact) {
      return `${exact.question} | ${exact.answer}`;
    }
    const parts = trimmed
      .split("|")
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    if (parts.length === 0) {
      return null;
    }
    const question = cleanInline(parts[0], 120);
    const answer = cleanInline(parts.length >= 2 ? parts.slice(1).join(" - ") : parts[0], 200);
    if (question.length < 2 || answer.length < 2) {
      return null;
    }
    const line = `${question} | ${answer}`;
    return parseFaqLine(line) ? line : null;
  }
  if (!item || typeof item !== "object") {
    return null;
  }
  const row = item as Record<string, unknown>;
  const question = cleanInline(row.question, 120);
  const answer = cleanInline(row.answer, 200);
  if (question.length < 2 || answer.length < 2) {
    return null;
  }
  const line = `${question} | ${answer}`;
  return parseFaqLine(line) ? line : null;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end <= start) {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function normalizeDukkanAutofillPayload(rawText: string): Omit<DukkanAutofillData, "model"> | null {
  const obj = extractJsonObject(rawText);
  if (!obj) {
    return null;
  }

  const rawServices = Array.isArray(obj.services) ? obj.services : [];
  const serviceLines = rawServices
    .map((item) => cleanInline(item, 80))
    .filter((line) => line.length >= 2)
    .slice(0, 4);
  const services = serviceLines.join("\n");
  if (!parseDukkanServices(services)) {
    return null;
  }

  const rawPackages = Array.isArray(obj.packages) ? obj.packages : [];
  const packageLines = rawPackages
    .map((item) => normalizeAutofillPackageLine(item))
    .filter((line): line is string => line !== null)
    .slice(0, 3);
  const packages = packageLines.join("\n");

  const hoursRaw = cleanInline(obj.hours, 120);
  const hours = hoursRaw.length >= 2 ? hoursRaw : "";

  const rawFaq = Array.isArray(obj.faq) ? obj.faq : [];
  const faqLines = rawFaq
    .map((item) => normalizeAutofillFaqLine(item))
    .filter((line): line is string => line !== null)
    .slice(0, 3);
  const faq = faqLines.join("\n");

  return {
    services,
    packages,
    hours,
    faq,
  };
}

export async function autofillDukkanFields(
  input: {
    actorId: string;
    businessName: string;
    sector: DukkanSectorId;
    place: string;
  },
  deps: AutofillDukkanDeps = {},
): Promise<DukkanAutofillResult> {
  const parsed = dukkanAutofillRequestSchema.safeParse({
    businessName: input.businessName,
    sector: input.sector,
    place: input.place,
  });
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: "İşletme adı, sektör ve şehir/ilçe bilgilerini eksiksiz gir.",
    };
  }

  const sectorInfo = dukkanSectorById(parsed.data.sector);
  const model = deps.resolveModel ? await deps.resolveModel() : await resolveProductModel("textEasy");
  const invoke = deps.invoke ?? invokeLlm;

  const llm = await invoke(
    {
      role: DUKKAN_AUTOFILL_ROLE,
      model,
      system: SYSTEM_PROMPT,
      user: [
        `İşletme adı: ${parsed.data.businessName}`,
        `Sektör: ${sectorInfo.label}`,
        `Şehir / ilçe: ${parsed.data.place}`,
      ].join("\n"),
      temperature: 0.4,
      maxOutputTokens: DUKKAN_AUTOFILL_MAX_OUTPUT_TOKENS,
      rateLimit: {
        identifier: input.actorId,
        scope: "dukkan-autofill",
        limit: HTTP_RATE_LIMITS.dukkanAutofillUser.limit,
        windowMs: HTTP_RATE_LIMITS.dukkanAutofillUser.windowMs,
      },
      billing: {
        userId: input.actorId.startsWith("guest:") ? null : input.actorId,
        source: AI_TOKEN_SOURCES.TEZGAH,
        recordUsage: false,
      },
    },
    deps,
  );

  if (!llm?.text) {
    return {
      ok: false,
      status: 503,
      error: "AI önerisi şu an hazırlanamadı. Biraz sonra tekrar dene veya alanları elle doldur.",
    };
  }

  const normalized = normalizeDukkanAutofillPayload(llm.text);
  if (!normalized) {
    return {
      ok: false,
      status: 503,
      error: "AI önerisi beklenen biçimde alınamadı. Tekrar dene veya alanları elle doldur.",
    };
  }

  return {
    ok: true,
    data: {
      ...normalized,
      model,
    },
  };
}
