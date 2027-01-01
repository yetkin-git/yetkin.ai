/**
 * PayTR iframe `timeout_limit` 30 dk; webhook gecikmesi için 2 saat PENDING tavanı.
 * Bu modül saf sabittir: ops okuma scriptleri server-only reconcile zincirini çekmez.
 */
export const PAYTR_PENDING_TIMEOUT_MS = 2 * 60 * 60 * 1000;
