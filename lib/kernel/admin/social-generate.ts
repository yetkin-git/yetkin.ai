import "server-only";

import {
  assertGatewayBudgetAllows,
  type BudgetShieldPort,
} from "@/lib/kernel/ai/budget-shield";
import { invokeLlm } from "@/lib/kernel/ai/llm-gateway";
import { createPrismaBudgetShieldPort } from "@/lib/kernel/ai/prisma-budget-shield";
import { resolveProductModel } from "@/lib/kernel/ai/product-models";
import { AI_TOKEN_SOURCES } from "@/lib/kernel/ai/sources";
import type { InvokeLlmInput } from "@/lib/kernel/ai/types";
import { sanitizeGeminiApiKey } from "@/lib/kernel/ai/providers/gemini";
import {
  acceptModelReply,
  acceptModelSocialPack,
  composeBrandPackage,
  composeSocialReply,
  SOCIAL_MODULE_LABELS,
  SOCIAL_MODULE_LINKS,
  type SocialDraft,
  type SocialModule,
} from "@/lib/kernel/admin/social-desk";

export type SocialLlmFailClass =
  | "timeout"
  | "rate-limit"
  | "invalid-output"
  | "no-key"
  | "provider-error";

export type SocialLlmInvokeResult = { text: string } | { fail: SocialLlmFailClass };

type Invoke = (input: InvokeLlmInput) => Promise<SocialLlmInvokeResult>;

/** Bütçe ön denetiminden sonra ikinci sayımı atlamak için açık kapı. */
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

export function socialGenerateFailNote(klass: SocialLlmFailClass): string {
  switch (klass) {
    case "no-key":
      return "GEMINI_API_KEY yok (no-key). Marka şablonu kullanıldı.";
    case "timeout":
      return "Gemini zaman aşımına uğradı (timeout). Marka şablonu kullanıldı.";
    case "rate-limit":
      return "Gemini günlük tavanı doldu (rate-limit). Marka şablonu kullanıldı.";
    case "invalid-output":
      return "Gemini yanıtı geçersiz veya marka kuralına uymadı (invalid-output). Marka şablonu kullanıldı.";
    default:
      return "Gemini sağlayıcı hatası (provider-error). Marka şablonu kullanıldı.";
  }
}

export function classifySocialLlmFailure(error: unknown): SocialLlmFailClass {
  const message = error instanceof Error ? error.message : String(error);
  const name = error instanceof Error ? error.name : "";
  if (name === "AbortError" || /timeout|TimedOut|TIMEOUT|aborted/i.test(message)) {
    return "timeout";
  }
  if (/rate.?limit|429|RESOURCE_EXHAUSTED|quota|user-quota|platform-cap/i.test(message)) {
    return "rate-limit";
  }
  return "provider-error";
}

export async function generateSocialPackage(input: {
  module: SocialModule;
  userId: string;
  invoke?: Invoke;
}): Promise<{ drafts: SocialDraft[]; source: "gemini" | "template"; note: string }> {
  const fallback = composeBrandPackage(input.module);
  if (sanitizeGeminiApiKey(process.env.GEMINI_API_KEY) == null) {
    return {
      drafts: fallback,
      source: "template",
      note: socialGenerateFailNote("no-key"),
    };
  }
  const invoke = input.invoke ?? defaultInvoke;
  const label = SOCIAL_MODULE_LABELS[input.module];
  const targetUrl = SOCIAL_MODULE_LINKS[input.module];
  let text = "";
  let fail: SocialLlmFailClass | null = null;
  try {
    const result = await invoke({
      role: "LITE_STREAM",
      model: await resolveProductModel("textEasy"),
      system: [
        "yetkin.ai sosyal medya editörüsün. Türkçe yaz.",
        "Uydurma metrik, kesin hibe, garanti ve iş vaadi yazma.",
        "Her gövde verilen hedef linki aynen taşısın.",
        "LinkedIn profesyonel B2B. Instagram ve Facebook KOBİ ve esnaf dili. X en fazla 3 tweet, tweetler \\n---\\n ile ayrılır, her tweet 280 karakteri geçmez.",
        'Yalnız JSON dön: {"posts":[{"platform":"LINKEDIN|INSTAGRAM|FACEBOOK|X","title":"","body":"","imagePrompt":""}]}',
      ].join(" "),
      user: JSON.stringify({ module: label, targetUrl }),
      temperature: 0.4,
      maxOutputTokens: 1800,
      responseJson: true,
      timeoutMs: 25_000,
      maxAttempts: 1,
      rateLimit: {
        identifier: input.userId,
        scope: "admin-social-pack",
        limit: 30,
        windowMs: 24 * 60 * 60_000,
      },
      billing: {
        userId: input.userId,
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
    fail = classifySocialLlmFailure(error);
  }
  if (fail) {
    return { drafts: fallback, source: "template", note: socialGenerateFailNote(fail) };
  }
  const accepted = text ? acceptModelSocialPack(input.module, text) : null;
  if (!accepted) {
    return {
      drafts: fallback,
      source: "template",
      note: socialGenerateFailNote("invalid-output"),
    };
  }
  return { drafts: accepted, source: "gemini", note: "Gemini taslağı üretildi. Yayın kendiliğinden gitmez." };
}

export async function generateSocialReply(input: {
  inbound: string;
  module: SocialModule;
  userId: string;
  invoke?: Invoke;
}): Promise<{ draft: string; source: "gemini" | "template"; note: string }> {
  const fallback = composeSocialReply({ inbound: input.inbound, module: input.module });
  if (sanitizeGeminiApiKey(process.env.GEMINI_API_KEY) == null) {
    return { draft: fallback.draft, source: "template", note: socialGenerateFailNote("no-key") };
  }
  const invoke = input.invoke ?? defaultInvoke;
  const targetUrl = SOCIAL_MODULE_LINKS[input.module];
  let text = "";
  let fail: SocialLlmFailClass | null = null;
  try {
    const result = await invoke({
      role: "LITE_STREAM",
      model: await resolveProductModel("textEasy"),
      system: [
        "yetkin.ai yorum yanıt editörüsün. Kısa Türkçe taslak yaz.",
        "Uydurma fiyat, kesin hibe ve iş vaadi yazma.",
        `Gövde bu linki aynen taşısın: ${targetUrl}`,
        "Taslak kendiliğinden gönderilmez.",
      ].join(" "),
      user: input.inbound,
      temperature: 0.3,
      maxOutputTokens: 500,
      timeoutMs: 20_000,
      maxAttempts: 1,
      rateLimit: {
        identifier: input.userId,
        scope: "admin-social-reply",
        limit: 40,
        windowMs: 24 * 60 * 60_000,
      },
      billing: {
        userId: input.userId,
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
    fail = classifySocialLlmFailure(error);
  }
  if (fail) {
    return { draft: fallback.draft, source: "template", note: socialGenerateFailNote(fail) };
  }
  const accepted = text ? acceptModelReply(input.module, text) : null;
  if (!accepted) {
    return {
      draft: fallback.draft,
      source: "template",
      note: socialGenerateFailNote("invalid-output"),
    };
  }
  return { draft: accepted, source: "gemini", note: "Taslak hazır. Kendiliğinden gitmez." };
}

async function defaultInvoke(input: InvokeLlmInput): Promise<SocialLlmInvokeResult> {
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
    return { fail: classifySocialLlmFailure(error) };
  }
}
