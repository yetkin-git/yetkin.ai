/**
 * Saf modül — istemci bundle'ına güvenle girer. `port.ts` (adaptör, env, sunucu
 * telemetrisi) buradan beslenir; tersi yönde import yoktur.
 */
export const PAYMENTS_UNCONFIGURED_ERROR = "Ödeme henüz bağlanmadı" as const;

/** Vatandaş / v1 yüzeylerinde PayTR pasif 503 iğnesi. Sahte 2xx yok. */
export function isPaymentsUnconfiguredError(message?: string | null): boolean {
  if (!message) {
    return false;
  }
  return message.trim() === PAYMENTS_UNCONFIGURED_ERROR;
}
