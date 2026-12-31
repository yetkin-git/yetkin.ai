import { z } from "zod";
import { COMMERCE_PLAN_UNITS } from "@/lib/commerce/plan-gates";

const amountMinor = z.number().int().positive().max(2_147_483_647);

export const commerceCheckoutExpectationSchema = z.object({
  expectedInitialAmountMinor: amountMinor,
  expectedTrial: z.boolean(),
  expectedRenewalAmountMinor: amountMinor,
});

export type CommerceCheckoutExpectation = z.infer<typeof commerceCheckoutExpectationSchema>;

const commerceCheckoutOfferSchema = z.object({
  planCode: z.enum(COMMERCE_PLAN_UNITS),
  initialAmountMinor: amountMinor,
  trial: z.boolean(),
  renewalAmountMinor: amountMinor,
  blockedReason: z.enum(["no_key", "consumed", "held", "open_seat", "unknown", "catalog_closed"]).nullable(),
});

export type CommerceCheckoutOffer = z.infer<typeof commerceCheckoutOfferSchema>;

// Rail v1 failure bodies always have data: null. Keep the refreshed quote in a
// response header (as with the v1 purchase-path hint) without changing the envelope.
export const COMMERCE_CHECKOUT_OFFER_HEADER = "x-yetkin-commerce-checkout-offer";
export const COMMERCE_CHECKOUT_ATTEMPT_HEADER = "x-yetkin-commerce-checkout-attempt";

/**
 * İlk ay tanışma anahtarı (VKN 10 / TCKN 11) yokken sunucu ve UI aynı metni basar.
 * Sessiz tam fiyata düşülmez; 422 / blockedReason `no_key` ile açıkça kesilir.
 */
export const COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE =
  "İlk ay tanışma fiyatı için fatura künyesinde VKN (kurumsal, 10 hane) veya TCKN (bireysel, 11 hane) dolu olmalı. Fatura künyesini tamamla; eksik kimlikle tam tutar çekilmez.";

export function readRefreshedCommerceOffer(headers: Headers): CommerceCheckoutOffer | null {
  const raw = headers.get(COMMERCE_CHECKOUT_OFFER_HEADER);
  if (!raw) return null;
  try {
    const parsed = commerceCheckoutOfferSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function commerceCheckoutExpectation(offer: CommerceCheckoutOffer): CommerceCheckoutExpectation {
  return {
    expectedInitialAmountMinor: offer.initialAmountMinor,
    expectedTrial: offer.trial,
    expectedRenewalAmountMinor: offer.renewalAmountMinor,
  };
}

export function commerceCheckoutOfferMatches(
  offer: CommerceCheckoutOffer,
  expected: CommerceCheckoutExpectation,
): boolean {
  return (
    offer.initialAmountMinor === expected.expectedInitialAmountMinor &&
    offer.trial === expected.expectedTrial &&
    offer.renewalAmountMinor === expected.expectedRenewalAmountMinor
  );
}
