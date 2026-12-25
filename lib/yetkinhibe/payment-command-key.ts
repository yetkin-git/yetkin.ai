import { isIdempotencyKey } from "@/lib/kernel/http/idempotency-key";

export function parseHibePaymentCommandKey(raw: string | null | undefined): string | null {
  const value = raw?.trim() ?? "";
  return isIdempotencyKey(value) ? value : null;
}

export function resolveHibeDossierCommandKey(
  paymentCommandKey: string | null | undefined,
  freshKey: string,
): string {
  return parseHibePaymentCommandKey(paymentCommandKey) ?? freshKey;
}
