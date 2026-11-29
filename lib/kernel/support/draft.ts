/**
 * Destek L1/L2 taslak motoru — invokeLlm + acceptSupportReply.
 * Ağ çağrısı burada; karar tablosu decide.ts'de kalır.
 */

import "server-only";

import {
  LEGAL_ENTITY,
  LEGAL_SUPPORT_EMAIL,
} from "@/lib/copy/legal-launch";
import {
  assertGatewayBudgetAllows,
  type BudgetShieldPort,
} from "@/lib/kernel/ai/budget-shield";
import { invokeLlm } from "@/lib/kernel/ai/llm-gateway";
import { createPrismaBudgetShieldPort } from "@/lib/kernel/ai/prisma-budget-shield";
import { resolveProductModel } from "@/lib/kernel/ai/product-models";
import { sanitizeGeminiApiKey } from "@/lib/kernel/ai/providers/gemini";
import { AI_TOKEN_SOURCES } from "@/lib/kernel/ai/sources";
import type { InvokeLlmInput } from "@/lib/kernel/ai/types";
import {
  SUPPORT_ESCALATION_REASONS,
  SUPPORT_SENTIMENTS,
  SUPPORT_TEXT_BODY_MAX,
  type SupportEscalationReason,
  type SupportSentiment,
} from "@/lib/kernel/support/types";

export type SupportDraftJson = {
  reply: string;
  sentiment: SupportSentiment;
  confidence: number;
  needsHuman: boolean;
  escalationReason: SupportEscalationReason;
  summary: string;
};

export type SupportLlmFailClass =
  | "timeout"
  | "rate-limit"
  | "invalid-output"
  | "no-key"
  | "provider-error";

export type SupportLlmInvokeResult = { text: string } | { fail: SupportLlmFailClass };

type Invoke = (input: InvokeLlmInput) => Promise<SupportLlmInvokeResult>;

const PASSTHROUGH_BUDGET: BudgetShieldPort = {
  async checkRateLimit() {
    return { allowed: true };
  },
  async getPlatformDailySpendMinor() {
    return 0;
  },
  async getUserDailyTokenUsage() {
    return 0;
  },
};

const OVERCLAIM_RE = new RegExp(
  [
    "kesin hibe",
    "kesin uygun",
    "%100 uygun",
    "yüzde yüz uygun",
    "garanti eder",
    "iş vaadi",
    "ücretsiz\\s+yaparı[mz]",
    "(?:hibe|başvuru|proje|destek|uygunluk|dosya)[^.!?\\n]{0,40}onayland[ıi]",
    "onayland[ıi][^.!?\\n]{0,20}(?:hibe|başvuru|proje)",
  ].join("|"),
  "iu",
);

const INVENTED_PRICE_RE =
  /\b(?:\d{1,3}(?:[.\s]\d{3})*|\d+)\s*(?:₺|TL|TRY|USD|EUR|\$)\b|\b(?:₺|\$)\s*\d+/iu;

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/giu;

const FAKE_ADDRESS_RE =
  /\b(?:cad(?:de)?\.?|sok(?:ak)?\.?|mah(?:alle)?\.?|bulvar|no\s*:?\s*\d+)\b/iu;

const APPOINTMENT_RE =
  /\b(?:randevu\s+(?:ver|ald|oluştur)|yarın\s+(?:saat|öğleden)|saat\s+\d{1,2}[:.]\d{2}\s*(?:gel|görüş))\b/iu;

const ALLOWED_ESCALATION = new Set<string>(SUPPORT_ESCALATION_REASONS);
const ALLOWED_SENTIMENT = new Set<string>(SUPPORT_SENTIMENTS);

function clip(value: string, max: number): string {
  return value.replace(/\u0000/g, "").trim().slice(0, max);
}

function normalizeConfidence(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return null;
  }
  if (raw >= 0 && raw <= 1) {
    return Math.round(raw * 100);
  }
  if (raw >= 0 && raw <= 100) {
    return Math.round(raw);
  }
  return null;
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/u, "").trim();
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Halüsinasyon / fiyat / hukuk / sahte adres kapısı. */
export function supportReplyCopyIssue(reply: string): string | null {
  const body = clip(reply, SUPPORT_TEXT_BODY_MAX);
  if (body.length < 40 || body.length > 1200) {
    return "length";
  }
  if (OVERCLAIM_RE.test(body)) {
    return "overclaim";
  }
  if (INVENTED_PRICE_RE.test(body)) {
    return "price";
  }
  if (APPOINTMENT_RE.test(body)) {
    return "appointment";
  }
  const emails = body.match(EMAIL_RE) ?? [];
  for (const email of emails) {
    if (email.toLowerCase() !== LEGAL_SUPPORT_EMAIL) {
      return "foreign_email";
    }
  }
  if (FAKE_ADDRESS_RE.test(body) && !body.includes(LEGAL_ENTITY.address)) {
    return "foreign_address";
  }
  return null;
}

/**
 * Model JSON kapısı — `acceptModelReply` ikizi.
 * Reddedilirse null (çağıran şablon / AWAITING_ADMIN'e düşer).
 */
export function acceptSupportReply(raw: string): SupportDraftJson | null {
  const row = parseJsonObject(raw);
  if (!row) {
    return null;
  }
  const reply = typeof row.reply === "string" ? clip(row.reply, 1200) : "";
  if (supportReplyCopyIssue(reply)) {
    return null;
  }
  const sentimentRaw = typeof row.sentiment === "string" ? row.sentiment.trim().toUpperCase() : "";
  if (!ALLOWED_SENTIMENT.has(sentimentRaw)) {
    return null;
  }
  const confidence = normalizeConfidence(row.confidence);
  if (confidence == null) {
    return null;
  }
  const needsHuman = row.needsHuman === true;
  let escalationReason =
    typeof row.escalationReason === "string" ? row.escalationReason.trim() : "none";
  if (!ALLOWED_ESCALATION.has(escalationReason)) {
    escalationReason = needsHuman ? "human_request" : "none";
  }
  const summary =
    typeof row.summary === "string" ? clip(row.summary, 280) : clip(reply, 140);
  if (summary.length < 4) {
    return null;
  }
  return {
    reply,
    sentiment: sentimentRaw as SupportSentiment,
    confidence,
    needsHuman,
    escalationReason: escalationReason as SupportEscalationReason,
    summary,
  };
}

export function composeSupportFallbackReply(input: {
  requesterName?: string;
  subject: string;
}): SupportDraftJson {
  const name = (input.requesterName ?? "").trim();
  const greet = name ? `Merhaba ${name},` : "Merhaba,";
  const reply = [
    greet,
    "",
    `「${clip(input.subject, 80)}」 konulu mesajın bize ulaştı.`,
    "Kısa bir süre içinde bu konuşmayı bir yönetici inceler.",
    `Acil durumda ${LEGAL_SUPPORT_EMAIL} adresine yazabilir veya /iletisim formunu kullanabilirsin.`,
    "",
    "Sevgiler,",
    "Yetkin Destek",
  ].join("\n");
  return {
    reply: clip(reply, 1200),
    sentiment: "NEUTRAL",
    confidence: 0,
    needsHuman: true,
    escalationReason: "ai_failed",
    summary: "Model taslağı üretilemedi; yönetici incelemesi bekleniyor.",
  };
}

export function classifySupportLlmFailure(error: unknown): SupportLlmFailClass {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error);
  if (name === "TimeoutError" || /timeout/i.test(message)) {
    return "timeout";
  }
  if (/rate.?limit|quota|429/i.test(message)) {
    return "rate-limit";
  }
  return "provider-error";
}

export function supportDraftFailNote(klass: SupportLlmFailClass): string {
  switch (klass) {
    case "no-key":
      return "GEMINI_API_KEY yok (no-key). Yönetici şablonu kullanıldı.";
    case "timeout":
      return "Gemini zaman aşımına uğradı (timeout). Yönetici şablonu kullanıldı.";
    case "rate-limit":
      return "Gemini kota/hız tavanı (rate-limit). Yönetici şablonu kullanıldı.";
    case "invalid-output":
      return "Gemini yanıtı doğrulama kapısından geçmedi. Yönetici şablonu kullanıldı.";
    default:
      return "Gemini sağlayıcı hatası. Yönetici şablonu kullanıldı.";
  }
}

const SYSTEM_PROMPT = [
  "yetkin.ai kurumsal destek asistanısın. Türkçe, sen dili, sakin ve dürüst yaz.",
  `Marka: ${LEGAL_ENTITY.brandName}. Ticari unvan: ${LEGAL_ENTITY.tradeName}.`,
  `Destek adresi yalnız ${LEGAL_SUPPORT_EMAIL}. Başka e-posta uydurma.`,
  `Tebligat adresi: ${LEGAL_ENTITY.address}. Başka adres yazma.`,
  "Uydurma fiyat, kesin hibe, iş vaadi, randevu saati yazma.",
  "KVKK / iade / şikayet taleplerinde needsHuman=true ve escalationReason=sensitive yaz.",
  "İnsan / yönetici talebinde needsHuman=true ve escalationReason=human_request yaz.",
  'Yalnız JSON dön: {"reply":"","sentiment":"NEGATIVE|NEUTRAL|POSITIVE","confidence":0,"needsHuman":false,"escalationReason":"none","summary":""}',
  "confidence 0–100 tam sayı. reply 40–1200 karakter. summary tek cümle.",
].join(" ");

async function defaultInvoke(input: InvokeLlmInput): Promise<SupportLlmInvokeResult> {
  const budgetPort = createPrismaBudgetShieldPort();
  const budget = await assertGatewayBudgetAllows(
    {
      identifier: input.rateLimit?.identifier,
      userId: input.billing?.userId,
      source: input.billing?.source,
      rateLimit: input.rateLimit,
    },
    budgetPort,
  );
  if (!budget.allowed) {
    return {
      fail:
        budget.reason === "rate-limit" ||
        budget.reason === "user-quota" ||
        budget.reason === "platform-cap"
          ? "rate-limit"
          : "provider-error",
    };
  }
  try {
    const result = await invokeLlm(input, { budgetPort: PASSTHROUGH_BUDGET });
    if (!result?.text) {
      return { fail: "invalid-output" };
    }
    return { text: result.text };
  } catch (error) {
    return { fail: classifySupportLlmFailure(error) };
  }
}

export async function generateSupportDraft(input: {
  threadId: string;
  subject: string;
  textBody: string;
  requesterName?: string;
  requesterEmail?: string;
  invoke?: Invoke;
}): Promise<{
  draft: SupportDraftJson;
  source: "gemini" | "template";
  note: string;
  model: string;
}> {
  const fallback = composeSupportFallbackReply({
    requesterName: input.requesterName,
    subject: input.subject,
  });
  if (sanitizeGeminiApiKey(process.env.GEMINI_API_KEY) == null) {
    return {
      draft: fallback,
      source: "template",
      note: supportDraftFailNote("no-key"),
      model: "",
    };
  }

  const invoke = input.invoke ?? defaultInvoke;
  const model = await resolveProductModel("textEasy");
  let text = "";
  let fail: SupportLlmFailClass | null = null;
  try {
    const result = await invoke({
      role: "LITE_STREAM",
      model,
      system: SYSTEM_PROMPT,
      user: JSON.stringify({
        subject: input.subject,
        from: input.requesterEmail ?? "",
        name: input.requesterName ?? "",
        body: clip(input.textBody, 6000),
      }),
      temperature: 0.2,
      maxOutputTokens: 900,
      responseJson: true,
      timeoutMs: 25_000,
      maxAttempts: 1,
      rateLimit: {
        identifier: input.threadId,
        scope: "support-reply",
        limit: 40,
        windowMs: 24 * 60 * 60_000,
      },
      billing: {
        source: AI_TOKEN_SOURCES.SUPPORT,
        recordUsage: true,
      },
    });
    if ("fail" in result) {
      fail = result.fail;
    } else {
      text = result.text;
    }
  } catch (error) {
    fail = classifySupportLlmFailure(error);
  }

  if (fail) {
    return {
      draft: fallback,
      source: "template",
      note: supportDraftFailNote(fail),
      model,
    };
  }
  const accepted = text ? acceptSupportReply(text) : null;
  if (!accepted) {
    return {
      draft: fallback,
      source: "template",
      note: supportDraftFailNote("invalid-output"),
      model,
    };
  }
  return {
    draft: accepted,
    source: "gemini",
    note: "Gemini taslağı üretildi.",
    model,
  };
}
