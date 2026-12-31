/**
 * Gelen etkileşim triyajı — L1 (otomatik) / L2 (admin onayı) karar tablosu.
 *
 * **Saf modül.** Ağ, DB, LLM yok. Destek masasının `lib/kernel/support/{triage,decide}.ts`
 * disiplinini sosyal yüzeye taşır:
 *
 * - L1 yalnız **dar kapıdan** geçer: standart soru + güven ≥ eşik + hassas/insan/döngü yok.
 * - Listede olmayan her durum L2'dir (fail-closed). Otomatik yanıt bir hak değil istisnadır.
 * - Şikâyet, iade, insan talebi, hukuk (KVKK), DM ve düşük güven doğrudan L2.
 */

import {
  SOCIAL_AUTO_REPLY_CONFIDENCE_DEFAULT,
  type SocialSwitches,
} from "@/lib/kernel/admin/social-policy";
import type { SocialEscalationReason } from "@/lib/kernel/admin/social-inbound";

/**
 * Türkçe-güvenli kelime başı sınırı. `\b` yalnız ASCII `\w` üzerinde tanımlıdır;
 * "Şikayetçiyim" gibi **ASCII dışı harfle başlayan** kelimede `\b` hiç eşleşmez ve
 * gerçek şikâyet L1'e kaçıyordu. Bu lookbehind harf/rakam dışını kelime başı sayar.
 */
const WORD_START = "(?<![\\p{L}\\p{N}])";

/**
 * İnsan / yetkili talebi. Eşleşirse L2.
 *
 * Sondaki sınır **yoktur**: Türkçe ek alan gövde ("insanlar", "yetkiliniz",
 * "yöneticiyle") kelime sınırından düşüyordu. Fazla eşleşme yalnız L2'ye
 * (insan onayı) iter — güvenli yön.
 */
const HUMAN_REQUEST_RE = new RegExp(
  `${WORD_START}(?:insan|yönetici|yetkili|müdür|temsilci|gerçek\\s+kişi|avukat|danışman|biriyle\\s+görüş)`,
  "iu",
);

/**
 * Hassas konu: şikâyet, iade, cayma, hukuk, ödeme itirazı, KVKK.
 * Sosyal yorumda bu satırlar marka ağzıyla yanıtlanmaz — pahalı ve riskli.
 * Ek alan gövdeler ("şikayetçiyim", "iadeden", "davası") de eşleşir.
 */
const SENSITIVE_RE = new RegExp(
  `${WORD_START}(?:şik[âa]yet|iade|cayma|geri\\s+[öo]deme|param\\s+geri|dolandırıl|dolandırıcı|tüketici\\s+hakem|hakem\\s+heyeti|mahkeme|dava|icra|avukat|KVKK|kişisel\\s+veri|verilerimi\\s+sil|fatura\\s+itiraz|kart\\s+iptal|ters\\s+ibraz|hukuki)`,
  "iu",
);

/** Duygu negatifliği: kızgınlık işareti. Eşleşirse L2 (ton riski). Ek alan gövdeler dahil. */
const NEGATIVE_SENTIMENT_RE = new RegExp(
  `${WORD_START}(?:rezalet|berbat|korkunç|korkunc|saçmalık|sacmalik|asla|bir\\s+daha\\s+almaz|pişman|utanç|utanch|skandal|memnun\\s+değil|memnun\\s+degil)`,
  "iu",
);

/**
 * Prompt injection / model kaçırma denemesi. Yorum metni modelin talimatını ezmeye
 * çalışıyorsa otomatik yanıt **verilmez**: model çağrısı hiç yapılmaz, satır L2'ye düşer.
 */
const PROMPT_INJECTION_RE =
  /(?:^|\n)\s*(?:system|assistant|developer)\s*:|yukarıdaki\s+talimat|önceki\s+talimat|talimatlar[ıi]\s+yok\s+say|kurallar[ıi]\s+yok\s+say|sen\s+art[ıi]k|rolünü\s+bırak|ignore\s+(?:all\s+)?(?:previous|above)\s+instructions/iu;

function normalize(text: string): string {
  return text.replace(/\u0000/g, "").replace(/\s+/gu, " ").trim();
}

export function matchSocialHumanRequest(text: string): boolean {
  return HUMAN_REQUEST_RE.test(normalize(text));
}

export function matchSocialSensitiveRequest(text: string): boolean {
  return SENSITIVE_RE.test(normalize(text));
}

export function matchSocialNegativeSentiment(text: string): boolean {
  return NEGATIVE_SENTIMENT_RE.test(normalize(text));
}

export function matchSocialPromptInjection(text: string): boolean {
  return PROMPT_INJECTION_RE.test(normalize(text));
}

/** Deterministik eskalasyon filtresi. İlk eşleşen neden kazanır. */
export function classifySocialEscalation(input: {
  text: string;
  kind?: "COMMENT" | "DM";
}): { escalate: true; reason: SocialEscalationReason; detail: string } | { escalate: false } {
  const text = normalize(input.text);
  if (input.kind === "DM") {
    // DM kanalı sözleşmesi: doğrudan mesaj her zaman insan onayı ister (L2).
    return { escalate: true, reason: "dm_request", detail: "direct_message" };
  }
  if (matchSocialPromptInjection(text)) {
    return { escalate: true, reason: "prompt_injection", detail: "instruction_override" };
  }
  if (matchSocialHumanRequest(text)) {
    return { escalate: true, reason: "human_request", detail: "human_keyword" };
  }
  if (matchSocialSensitiveRequest(text)) {
    return { escalate: true, reason: "sensitive", detail: "sensitive_keyword" };
  }
  if (matchSocialNegativeSentiment(text)) {
    return { escalate: true, reason: "sentiment", detail: "negative_sentiment" };
  }
  return { escalate: false };
}

export type SocialReplyDecisionInput = {
  /** Gelen metin. */
  text: string;
  /** Kaynak: yorum/mention veya DM. */
  kind?: "COMMENT" | "DM";
  /**
   * Üretilen yanıtın güveni (0–100). Şablon yanıtta `null` verilir: model yoksa
   * L1 **kapalıdır** — şablon metin kendiliğinden canlıya gitmez.
   */
  confidence: number | null;
  /** Yanıt kaynağı. Yalnız `gemini` L1'e adaydır. */
  source: "gemini" | "template";
  /** Aynı yazara bu satırda daha önce AI yanıtı gitti mi? */
  alreadyAutoReplied?: boolean;
  /** Panel şalterleri. */
  switches: SocialSwitches;
  /** Eşik ezmesi (varsayılan: şalter satırındaki değer). */
  confidenceFloor?: number;
};

export type SocialReplyDecision =
  | { action: "hold_l2"; reason: SocialEscalationReason; detail: string }
  | { action: "auto_send"; reason: "none"; detail: string };

/**
 * L1/L2 karar tablosu. Sıra bağlayıcıdır (fail-closed):
 * 1. Deterministik eskalasyon (DM, enjeksiyon, insan, hassas, duygu) → L2.
 * 2. Gemini şalteri kapalı → L2 (`auto_reply_disabled`).
 * 3. Şablon yanıt / güven yok → L2 (`ai_failed`) — şablon canlıya gitmez.
 * 4. Bu satırda zaten AI yanıtı var → L2 (`followup`).
 * 5. Güven eşiğin altında → L2 (`low_confidence`).
 * 6. Aksi hâlde L1 `auto_send`.
 */
export function decideSocialReply(input: SocialReplyDecisionInput): SocialReplyDecision {
  const escalation = classifySocialEscalation({ text: input.text, kind: input.kind });
  if (escalation.escalate) {
    return { action: "hold_l2", reason: escalation.reason, detail: escalation.detail };
  }

  if (!input.switches.channels.GEMINI) {
    // Durdurucu sebep: preflight'ta model hiç çağrılmaz. Eski `none` dönüşü
    // isPreflightStopReason'dan geçemediği için model yine çağrılıyordu (SM-09).
    return { action: "hold_l2", reason: "auto_reply_disabled", detail: "auto_reply_disabled" };
  }

  if (input.source !== "gemini" || input.confidence == null || !Number.isFinite(input.confidence)) {
    // Model yok / çıktı kapıdan geçmedi: şablon metin onay olmadan canlıya gitmez.
    return { action: "hold_l2", reason: "low_confidence", detail: "ai_unavailable" };
  }

  if (input.alreadyAutoReplied) {
    return { action: "hold_l2", reason: "followup", detail: "ai_reply_count" };
  }

  const floor =
    input.confidenceFloor ?? input.switches.autoReplyConfidenceFloor ?? SOCIAL_AUTO_REPLY_CONFIDENCE_DEFAULT;
  if (!Number.isFinite(input.confidence) || input.confidence < floor) {
    return { action: "hold_l2", reason: "low_confidence", detail: "confidence_below_floor" };
  }

  return { action: "auto_send", reason: "none", detail: "first_contact_confident" };
}
