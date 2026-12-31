import { toAmountMinor, type AmountMinor } from "@/lib/kernel/money/amount-minor";

/** TRY minor / milyon token — Super Admin kataloğu gelene kadar muhasebe tabanı. */
export const LLM_COST_PROMPT_PER_MILLION_MINOR = 50;
export const LLM_COST_COMPLETION_PER_MILLION_MINOR = 150;

/**
 * Görsel üretim çıktısının token karşılığı. Gemini image modelleri 1024px'e kadar
 * çıktıyı ~1290 token olarak ücretlendirir; sağlayıcı usage döndürmediğinde bu
 * muhafazakâr karşılık yazılır (eski sahte `prompt.length/4 + 1` hesabı değil).
 * `GEMINI_IMAGE_OUTPUT_TOKENS` ile ezilebilir.
 */
export const IMAGE_OUTPUT_TOKEN_EQUIVALENT_DEFAULT = 1290;

export function imageOutputTokenEquivalent(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.GEMINI_IMAGE_OUTPUT_TOKENS?.trim() ?? "";
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 100_000) {
    return parsed;
  }
  return IMAGE_OUTPUT_TOKEN_EQUIVALENT_DEFAULT;
}

/**
 * Tek görsel üretiminin muhasebe tabanı (TRY minor). Token tabanlı taban oranlar
 * görsel maliyetin çok altında kaldığı için birim maliyet ayrıca taşınır:
 * Gemini image birimi ~0.039 USD ≈ 1.7 TRY ≈ 170 minor (muhafazakâr üst sınır).
 * `AI_IMAGE_COST_MINOR` ile ezilebilir; en az 1 minor.
 */
export const AI_IMAGE_COST_MINOR_DEFAULT = 170;

export function estimateImageCostMinor(
  env: Record<string, string | undefined> = process.env,
): AmountMinor {
  const raw = env.AI_IMAGE_COST_MINOR?.trim() ?? "";
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 1_000_000) {
    return toAmountMinor(parsed);
  }
  return toAmountMinor(AI_IMAGE_COST_MINOR_DEFAULT);
}

function costForTokens(tokens: number, perMillionMinor: number): number {
  if (!Number.isInteger(tokens) || tokens < 0) {
    throw new Error("Token sayısı negatif olmayan tam sayı olmalıdır.");
  }
  return Math.floor((tokens * perMillionMinor) / 1_000_000);
}

export function estimateLlmCostMinor(input: {
  promptTokens: number;
  completionTokens: number;
}): AmountMinor {
  const prompt = costForTokens(input.promptTokens, LLM_COST_PROMPT_PER_MILLION_MINOR);
  const completion = costForTokens(
    input.completionTokens,
    LLM_COST_COMPLETION_PER_MILLION_MINOR,
  );
  const total = prompt + completion;
  // Pozitif token harcanan çağrı asla 0 minor yazmaz: küçük çağrıların maliyeti
  // Math.floor ile buharlaşıyor ve muhasebe körlüğüne yol açıyordu.
  if (total === 0 && input.promptTokens + input.completionTokens > 0) {
    return toAmountMinor(1);
  }
  return toAmountMinor(total);
}
