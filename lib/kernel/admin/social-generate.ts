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
  acceptModelReplyPayload,
  acceptModelSocialPack,
  acceptModelSpecialDayPack,
  composeBrandPackage,
  composeSocialReply,
  composeSpecialDayPackage,
  SOCIAL_MODULE_LABELS,
  SOCIAL_MODULE_LINKS,
  SOCIAL_ORIGIN,
  type SocialDraft,
  type SocialModule,
  type SocialPlatform,
} from "@/lib/kernel/admin/social-desk";
import {
  buildSpecialDayPromptBlock,
  pickPrimarySpecialDay,
  type SocialSpecialDayOccurrence,
} from "@/lib/kernel/admin/social-special-days";

export type SocialLlmFailClass =
  | "timeout"
  | "rate-limit"
  | "invalid-output"
  | "no-key"
  | "provider-error";

export type SocialLlmInvokeResult = { text: string } | { fail: SocialLlmFailClass };

type Invoke = (input: InvokeLlmInput) => Promise<SocialLlmInvokeResult>;

/**
 * `timeoutMs` yalnız AbortSignal kurar; SDK/undici başlık beklerken takılırsa
 * varsayılan ~300 sn'ye kadar bekleyebilir ve Inngest adımı platform limitine
 * çarpar. Sert tavan `timeoutMs` + pay ile Promise.race — `gemini-model-catalog`
 * `withCatalogTimeout` ile aynı desen. Aşımda çağrı `timeout` sınıfına düşer,
 * marka şablonu döner; artık promise arka planda söner.
 */
const SOCIAL_PACK_HARD_TIMEOUT_MS = 35_000;
const SOCIAL_REPLY_HARD_TIMEOUT_MS = 30_000;

export async function withSocialLlmHardTimeout<T>(
  work: Promise<T>,
  hardTimeoutMs: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("social-llm-hard-timeout")),
          hardTimeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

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

/** Yalnız istenen platformların şablon satırları. */
function filterDraftsByPlatforms(
  drafts: readonly SocialDraft[],
  platforms?: readonly SocialPlatform[],
): SocialDraft[] {
  if (!platforms || platforms.length === 0) {
    return [...drafts];
  }
  return drafts.filter((draft) => platforms.includes(draft.platform));
}

/**
 * Prompt'un platform bölümü. Yalnız istenen/açık platformlar yazılır: kapalı
 * kanal için metin üretmek token israfıdır ve validasyonu gereksiz kırılganlaştırır.
 */
function platformPromptLines(
  platforms: readonly SocialPlatform[],
  metaTone: "kobi" | "warm" = "kobi",
): string {
  const lines: string[] = [];
  if (platforms.includes("LINKEDIN")) {
    lines.push("LinkedIn profesyonel B2B.");
  }
  if (platforms.includes("INSTAGRAM") || platforms.includes("FACEBOOK")) {
    lines.push(
      metaTone === "warm"
        ? "Instagram ve Facebook sıcak ve kısa."
        : "Instagram ve Facebook KOBİ ve esnaf dili.",
    );
  }
  if (platforms.includes("X")) {
    lines.push(
      "X en fazla 3 tweet, tweetler \\n---\\n ile ayrılır, her tweet 280 karakteri geçmez.",
    );
  }
  return lines.join(" ");
}

function platformJsonShape(platforms: readonly SocialPlatform[]): string {
  return `{"posts":[{"platform":"${platforms.join("|")}","title":"","body":"","imagePrompt":""}]}`;
}

export async function generateSocialPackage(input: {
  module: SocialModule;
  userId: string;
  invoke?: Invoke;
  /**
   * `false` iken Gemini **çağrılmaz** — marka şablonu döner. Panel şalteri
   * (`channels.GEMINI`) kapalıyken üretim de şablona düşer (R-1 sözleşmesi).
   */
  geminiEnabled?: boolean;
  /**
   * Yalnız bu platformlar için üretim/validasyon yapılır. Verilmezse dört platform
   * (geriye uyum). Kapalı kanal için metin istenmez; X kapalıyken X satırı
   * istenmez ve X validasyon hatası açık platformları düşürmez.
   */
  platforms?: readonly SocialPlatform[];
}): Promise<{ drafts: SocialDraft[]; source: "gemini" | "template"; note: string }> {
  const wanted = input.platforms && input.platforms.length > 0 ? [...input.platforms] : undefined;
  const fallback = filterDraftsByPlatforms(composeBrandPackage(input.module), wanted);
  if (input.geminiEnabled === false) {
    return {
      drafts: fallback,
      source: "template",
      note: "Gemini şalteri kapalı; marka şablonu kullanıldı.",
    };
  }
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
  const promptPlatforms = wanted ?? ["LINKEDIN", "INSTAGRAM", "FACEBOOK", "X"];
  let text = "";
  let fail: SocialLlmFailClass | null = null;
  try {
    const result = await withSocialLlmHardTimeout(
      invoke({
      role: "LITE_STREAM",
      model: await resolveProductModel("textEasy"),
      system: [
        "yetkin.ai sosyal medya editörüsün. Türkçe yaz.",
        "Uydurma metrik, kesin hibe, garanti ve iş vaadi yazma.",
        "Her gövde verilen hedef linki aynen taşısın.",
        platformPromptLines(promptPlatforms),
        `Yalnız JSON dön: ${platformJsonShape(promptPlatforms)}`,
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
        source: AI_TOKEN_SOURCES.SOCIAL,
        recordUsage: true,
      },
      }),
      SOCIAL_PACK_HARD_TIMEOUT_MS,
    );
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
  const accepted = text ? acceptModelSocialPack(input.module, text, wanted) : null;
  if (!accepted) {
    return {
      drafts: fallback,
      source: "template",
      note: socialGenerateFailNote("invalid-output"),
    };
  }
  return { drafts: accepted, source: "gemini", note: "Gemini taslağı üretildi. Yayın kendiliğinden gitmez." };
}

/**
 * Aktif özel gün için kutlama/anma paketi.
 * `day` verilmezse TRT günündeki birincil özel gün seçilir; yoksa `null`.
 */
export async function generateSocialSpecialDayPackage(input: {
  userId: string;
  day?: SocialSpecialDayOccurrence | null;
  invoke?: Invoke;
  /** `false` iken Gemini çağrılmaz; şablon paket döner (R-1 sözleşmesi). */
  geminiEnabled?: boolean;
  /** Yalnız bu platformlar için üretim/validasyon (kapalı kanal istenmez). */
  platforms?: readonly SocialPlatform[];
}): Promise<{
  drafts: SocialDraft[];
  source: "gemini" | "template";
  note: string;
  day: SocialSpecialDayOccurrence;
} | null> {
  const day = input.day ?? pickPrimarySpecialDay();
  if (!day) {
    return null;
  }
  const wanted = input.platforms && input.platforms.length > 0 ? [...input.platforms] : undefined;
  const fallback = filterDraftsByPlatforms(composeSpecialDayPackage(day), wanted);
  if (input.geminiEnabled === false) {
    return {
      drafts: fallback,
      source: "template",
      note: "Gemini şalteri kapalı; marka şablonu kullanıldı.",
      day,
    };
  }
  if (sanitizeGeminiApiKey(process.env.GEMINI_API_KEY) == null) {
    return {
      drafts: fallback,
      source: "template",
      note: socialGenerateFailNote("no-key"),
      day,
    };
  }
  const invoke = input.invoke ?? defaultInvoke;
  const promptPlatforms: readonly SocialPlatform[] = wanted ?? [
    "LINKEDIN",
    "INSTAGRAM",
    "FACEBOOK",
    "X",
  ];
  let text = "";
  let fail: SocialLlmFailClass | null = null;
  try {
    const result = await withSocialLlmHardTimeout(
      invoke({
      role: "LITE_STREAM",
      model: await resolveProductModel("textEasy"),
      system: [
        "yetkin.ai sosyal medya editörüsün. Türkçe yaz.",
        buildSpecialDayPromptBlock(day),
        "Uydurma metrik, kesin hibe, garanti ve iş vaadi yazma.",
        `Her gövde bu linki aynen taşısın: ${SOCIAL_ORIGIN}`,
        platformPromptLines(promptPlatforms, "warm"),
        `Yalnız JSON dön: ${platformJsonShape(promptPlatforms)}`,
      ].join(" "),
      user: JSON.stringify({
        specialDay: day.name,
        tone: day.tone,
        targetUrl: SOCIAL_ORIGIN,
      }),
      temperature: 0.35,
      maxOutputTokens: 1800,
      responseJson: true,
      timeoutMs: 25_000,
      maxAttempts: 1,
      rateLimit: {
        identifier: input.userId,
        scope: "admin-social-special-day",
        limit: 20,
        windowMs: 24 * 60 * 60_000,
      },
      billing: {
        userId: input.userId,
        source: AI_TOKEN_SOURCES.SOCIAL,
        recordUsage: true,
      },
      }),
      SOCIAL_PACK_HARD_TIMEOUT_MS,
    );
    if ("fail" in result) {
      fail = result.fail;
    } else {
      text = result.text;
    }
  } catch (error) {
    fail = classifySocialLlmFailure(error);
  }
  if (fail) {
    return { drafts: fallback, source: "template", note: socialGenerateFailNote(fail), day };
  }
  const accepted = text ? acceptModelSpecialDayPack(day, text, wanted) : null;
  if (!accepted) {
    return {
      drafts: fallback,
      source: "template",
      note: socialGenerateFailNote("invalid-output"),
      day,
    };
  }
  return {
    drafts: accepted,
    source: "gemini",
    note: `${day.name} taslağı üretildi. Yayın kendiliğinden gitmez.`,
    day,
  };
}

export async function generateSocialReply(input: {
  inbound: string;
  module: SocialModule;
  /**
   * Fatura kaydının kullanıcı kimliği. `null` geçerli: sistem aktörü (L1 otomatik
   * yanıt) kullanıcı FK'sine yazılmaz; kullanım `user_id = null` ile yine kayda düşer.
   * Sahte kimlik (`social-inbound:<id>`) FK ihlaliyle kayıt kaybettiriyordu — yasak.
   */
  userId: string | null;
  invoke?: Invoke;
  /**
   * Hız tavanı anahtarı. Verilmezse `userId` kullanılır; L1 otomatik yanıtta
   * aggregate scope (`social-l1-global`) verilir — satır kimliğiyle açılan
   * identifier her mesajda yeni kova açıyor ve tavanı deliyordu.
   */
  rateLimitIdentifier?: string;
  /**
   * `false` iken Gemini **çağrılmaz** — şablon taslak döner. Panel şalteri
   * kapalıyken yanıt üretimi model harcaması yapmaz.
   */
  geminiEnabled?: boolean;
}): Promise<{
  draft: string;
  source: "gemini" | "template";
  note: string;
  /** 0–100. Şablon yanıtta `null`: model yoksa L1 otomatik gönderim kapalıdır. */
  confidence: number | null;
}> {
  const fallback = composeSocialReply({ inbound: input.inbound, module: input.module });
  if (input.geminiEnabled === false) {
    return {
      draft: fallback.draft,
      source: "template",
      note: "Gemini şalteri kapalı; marka şablonu kullanıldı.",
      confidence: null,
    };
  }
  if (sanitizeGeminiApiKey(process.env.GEMINI_API_KEY) == null) {
    return {
      draft: fallback.draft,
      source: "template",
      note: socialGenerateFailNote("no-key"),
      confidence: null,
    };
  }
  const invoke = input.invoke ?? defaultInvoke;
  const targetUrl = SOCIAL_MODULE_LINKS[input.module];
  let text = "";
  let fail: SocialLlmFailClass | null = null;
  try {
    const result = await withSocialLlmHardTimeout(
      invoke({
      role: "LITE_STREAM",
      model: await resolveProductModel("textEasy"),
      system: [
        "yetkin.ai yorum yanıt editörüsün. Kısa Türkçe taslak yaz.",
        "Uydurma fiyat, kesin hibe ve iş vaadi yazma.",
        `Gövde bu linki aynen taşısın: ${targetUrl}`,
        'Yalnız JSON dön: {"reply":"","confidence":0}',
        "confidence 0–100 tam sayı. Emin değilsen düşük yaz: düşük güven insan onayına düşer.",
        "Taslak kendiliğinden gönderilmez.",
      ].join(" "),
      user: input.inbound,
      temperature: 0.3,
      maxOutputTokens: 500,
      responseJson: true,
      timeoutMs: 20_000,
      maxAttempts: 1,
      rateLimit: {
        identifier: input.rateLimitIdentifier ?? input.userId ?? "social-l1-global",
        scope: "admin-social-reply",
        limit: 40,
        windowMs: 24 * 60 * 60_000,
      },
      billing: {
        userId: input.userId,
        source: AI_TOKEN_SOURCES.SOCIAL,
        recordUsage: true,
      },
      }),
      SOCIAL_REPLY_HARD_TIMEOUT_MS,
    );
    if ("fail" in result) {
      fail = result.fail;
    } else {
      text = result.text;
    }
  } catch (error) {
    fail = classifySocialLlmFailure(error);
  }
  if (fail) {
    return {
      draft: fallback.draft,
      source: "template",
      note: socialGenerateFailNote(fail),
      confidence: null,
    };
  }
  const accepted = text ? acceptModelReplyPayload(input.module, text) : null;
  if (!accepted) {
    return {
      draft: fallback.draft,
      source: "template",
      note: socialGenerateFailNote("invalid-output"),
      confidence: null,
    };
  }
  return {
    draft: accepted.draft,
    source: "gemini",
    note: "Taslak hazır. Kendiliğinden gitmez.",
    confidence: accepted.confidence,
  };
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
