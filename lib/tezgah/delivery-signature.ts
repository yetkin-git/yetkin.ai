/** İç arşiv / önizleme imzası. Müşteri Word/PDF indirmesinden soyulur. */
export const TEZGAH_DELIVERY_SIGNATURE =
  "Bu doküman/çıktı yetkin.ai Tezgâhı ile üretilmiştir · https://yetkin.ai/tezgah";

export function withTezgahDeliverySignature(body: string): string {
  const trimmed = body.replace(/\s+$/u, "");
  if (trimmed.includes(TEZGAH_DELIVERY_SIGNATURE)) {
    return trimmed;
  }
  return `${trimmed}\n\n${TEZGAH_DELIVERY_SIGNATURE}`;
}

export function stripTezgahDeliverySignature(body: string): string {
  const trimmed = body.replace(/\s+$/u, "");
  if (!trimmed.includes(TEZGAH_DELIVERY_SIGNATURE)) {
    return trimmed;
  }
  return trimmed
    .split("\n")
    .filter((line) => line.trim() !== TEZGAH_DELIVERY_SIGNATURE)
    .join("\n")
    .replace(/\s+$/u, "");
}
