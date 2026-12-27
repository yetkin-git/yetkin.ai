/**
 * Ton sözleşmesi — kullanıcı metninin tek kural evi.
 * Bu dosya vitrin cümlesi taşımaz; kapılar ve asistan yasak listesi buradan okur.
 *
 * Tek hitap: sen.
 * Cümle başına tek işlev.
 * Sıfır savunma. Sıfır iç jargon.
 * İşlev önce, güvence sonra.
 * Hata mesajı: ne oldu, ne yapmalı, nerede devam.
 * Emir kipi yalnız düğmede.
 */

/** Marka hitabı. İstisna yalnız mühürlü hukuki metin (`TONE_ALLOW_PATHS`). */
export const TONE_ADDRESS = "sen" as const;

/**
 * Savunma kalıpları. `ALLOW` yolları dışında kullanıcı metninde yasak.
 * SSS cevabı `FAQ_REFUSAL_PREFIX` ile başlamaz.
 */
export const DEFENSE_PATTERNS = [
  "değildir",
  "değil",
  "yazılmaz",
  "yazmaz",
  "basılmaz",
  "basılmadı",
  "basmaz",
  "uydurulmaz",
  "uydurulmadı",
  "uydurma",
  "yerine geçmez",
] as const;

/** SSS cevabının reddederek açılması yasak. */
export const FAQ_REFUSAL_PREFIX = "Hayır." as const;

/**
 * Yasak iç jargon. Yıldızlı kökler (`mühür*`, `sunucu*`) sonekle birlikte aranır.
 * Asistan sistem promptu da bu diziyi okur; ikinci bir liste tutulmaz.
 */
export const BANNED_JARGON_TERMS = [
  "mühür",
  "vize",
  "dikey kapsam",
  "sicil",
  "damga",
  "katalog",
  "tavan",
  "sunucu",
  "SHA-256",
  "checksum",
  "vaka bankası",
  "omurga",
  "şalter",
  "brif",
  "BPS",
] as const;

/**
 * Asistan promptuna basılan yasak kelimeler.
 * Çekirdek liste `BANNED_JARGON_TERMS` ile aynı evdedir; prompttaki çekimli
 * örnekler (mühürlenme, mühürlü) aynı kökten türetilir.
 */
export const ASSISTANT_BANNED_TERMS = [
  "Mühür",
  "mühürlenme",
  "mühürlü",
  ...BANNED_JARGON_TERMS.filter((term) => term !== "mühür"),
] as const;

/** Uzun cümle eşiği. İlk turda uyarı, hata değil. */
export const MAX_SENTENCE_WORDS = 25;

/** Türkçe ek kesmesi tipografik apostrof (`’`) ister; düz kesme ve boşluklu ek yasak. */
export const TYPOGRAPHY_SUFFIX_TERMS = ["KOBİ", "N11", "SKU", "Tezgâh"] as const;

/** Kesme işareti hiç yazılmamış canlı ek biçimleri. Uzun biçimler önce denenir. */
export const TYPOGRAPHY_SPLIT_SUFFIXES = [
  "Tezgâh ta",
  "SKU larında",
  "SKU ları",
  "SKU lardan",
  "SKU lar",
  "2 li",
  "2 lı",
  "2 lu",
  "2 lü",
  "3 li",
  "3 lı",
  "3 lu",
  "3 lü",
] as const;

/**
 * Dokunulmaz yollar. Sözleşme gövdesi, mühürlü KVKK, model promptu
 * ve üretilen belgenin yasal notu bu kapının dışında kalır.
 */
export const TONE_ALLOW_PATHS = [
  "lib/copy/tone-contract.ts",
  "lib/copy/legal-launch.ts",
  "lib/copy/junior-guardian-notice.ts",
  "lib/copy/sen-voice/assistant.ts",
  "lib/yetkinhibe/grant-project-notes.ts",
] as const;

const TEZGAH_PROMPT = /^lib\/tezgah\/(?:.+\/)?prompts\.ts$/;

export function isToneAllowedPath(relativePath: string): boolean {
  const path = relativePath.replace(/\\/g, "/");
  if ((TONE_ALLOW_PATHS as readonly string[]).includes(path)) return true;
  return TEZGAH_PROMPT.test(path);
}

/** Asistan cümlesine gömülen tırnaklı yasak liste. */
export function formatAssistantBannedTerms(
  terms: readonly string[] = ASSISTANT_BANNED_TERMS,
): string {
  return terms.map((term) => `"${term}"`).join(", ");
}
