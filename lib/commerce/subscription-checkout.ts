import "server-only";

import { randomUUID } from "node:crypto";
import {
  fulfillCommerceLicenseFromClearedOrder,
  isCommerceLicenseOrder,
  COMMERCE_LICENSE_ORDER_PURPOSE,
} from "@/lib/commerce/paytr-license-bridge";
import {
  commerceLicensePurpose,
  commercePlanUnitOrDefault,
  resolveCommercePlanOffer,
  type CommercePlanUnit,
} from "@/lib/commerce/plan-offer";
import { createPrismaCommerceRepository } from "@/lib/commerce/prisma-repository";
import type { CommerceRepository } from "@/lib/commerce/repository";
import {
  commerceCheckoutOfferMatches,
  type CommerceCheckoutExpectation,
  type CommerceCheckoutOffer,
} from "@/lib/commerce/subscription-checkout-contract";
import {
  commerceLicenseMerchantOid,
  type CommerceSubscriptionStore,
} from "@/lib/commerce/subscription";
import {
  COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE,
  readCommerceTrialOffer,
  releaseCommerceTrialReservation,
  reserveCommerceTrial,
  sealCommerceTrialConsumption,
  trialMerchantKey,
} from "@/lib/commerce/trial-reservation";
import { commerceOrderMatchesIntroPrice } from "@/lib/commerce/intro-pricing";
import { classifyPaymentOrderPurpose, PAYMENT_ORDER_PURPOSE } from "@/lib/kernel/payments/order-purpose";
import { createPrismaCommerceSubscriptionStore } from "@/lib/commerce/subscription-prisma";
import { createPrismaLedgerStore } from "@/lib/kernel/ledger/prisma-store";
import {
  checkoutAutoRenewalConsentSchema,
  resolveAutoRenewalConsentStamp,
  type CheckoutAutoRenewalConsent,
  type CheckoutAutoRenewalConsentEvidence,
} from "@/lib/kernel/legal/checkout-consent";
import { paytrUserFromBilling, type CheckoutBillingInfo } from "@/lib/kernel/identity/billing-info";
import { readBillingInfo } from "@/lib/kernel/identity/billing-info-write";
import { createPrismaBillingInfoStore } from "@/lib/kernel/identity/prisma-billing-info-store";
import { getPrisma } from "@/lib/kernel/db";
import { isPrismaUniqueViolation } from "@/lib/kernel/db-errors";
import { toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { failPaymentOrder, type PaymentOrderSnapshot } from "@/lib/kernel/payments/clearing";
import { paytrPaymentProvider } from "@/lib/kernel/payments/paytr/adapter";
import {
  assertPaytrLiveUserIp,
  buildPaytrMerchantBrowserReturnUrl,
  resolvePaytrMerchantAppOrigin,
} from "@/lib/kernel/payments/paytr/checkout";
import { tryGetPaytrIframeUrl } from "@/lib/kernel/payments/paytr/iframe-embed";
import { createPrismaPaymentOrderStore } from "@/lib/kernel/payments/prisma-order-store";
import { createPrismaPriceCatalogStore } from "@/lib/kernel/pricing/prisma-catalog-store";
import { logEvent } from "@/lib/kernel/observability/log";

const PAYTR_MESSAGE = "Ödeme penceresi açılmadı. Bir süre sonra yeniden dene.";
const CHANGED_OFFER_MESSAGE = "Ödeme teklifi değişti. Güncel tutarları incele ve yeniden onayla.";
const HELD_TRIAL_MESSAGE = "Bu vergi kimliği için açık bir ödeme penceresi var. O pencereyi tamamla veya bir saat sonra yeniden dene.";

export type CommerceSubscriptionPlaceResult =
  | { ok: true; kind: "iframe"; merchantOid: string; iframeUrl: string }
  | { ok: true; kind: "settled"; merchantOid: string; expiresAt: string | null }
  | { ok: false; status: 400 | 404 | 409 | 422 | 503; error: string; offer?: never; attemptClosed?: true }
  | { ok: false; status: 409; error: string; offer: CommerceCheckoutOffer; attemptClosed?: never };

function refreshedOffer(offer: CommerceCheckoutOffer): CommerceSubscriptionPlaceResult {
  return {
    ok: false,
    status: 409,
    error: offer.blockedReason === "held" ? HELD_TRIAL_MESSAGE : CHANGED_OFFER_MESSAGE,
    offer,
  };
}

function toSnapshot(order: {
  id: string;
  userId: string | null;
  merchantOid: string;
  amountMinor: number;
  currencyCode: string;
  status: "PENDING" | "PAID" | "FAILED" | "CLEARED";
  createdAt: Date;
  purpose: string;
  consentVersion: string | null;
  distanceContractAccepted: boolean | null;
  digitalImmediatePerformanceAccepted: boolean | null;
}): PaymentOrderSnapshot {
  return {
    id: order.id,
    userId: order.userId,
    merchantOid: order.merchantOid,
    amountMinor: order.amountMinor,
    currencyCode: "TRY",
    status: order.status,
    createdAt: order.createdAt,
    purpose: order.purpose,
    consentVersion: order.consentVersion,
    distanceContractAccepted: order.distanceContractAccepted,
    digitalImmediatePerformanceAccepted: order.digitalImmediatePerformanceAccepted,
  };
}

async function rememberQuote(
  subscriptions: CommerceSubscriptionStore,
  input: {
    storeId: string;
    ownerUserId: string;
    listPriceMinor: number;
    now: Date;
    trialPending: boolean;
    consentedAt: Date;
  },
): Promise<void> {
  const existing = await subscriptions.findByStoreId(input.storeId);
  const stamp = resolveAutoRenewalConsentStamp(existing, input.consentedAt);
  if (existing?.status === "ACTIVE" || existing?.status === "TRIALING" || existing?.status === "PAST_DUE") {
    if (existing.autoRenewalAccepted === true && existing.autoRenewalConsentAt) {
      return;
    }
    await subscriptions.save({
      ...existing,
      autoRenewalAccepted: stamp.autoRenewalAccepted,
      autoRenewalConsentAt: stamp.autoRenewalConsentAt,
      updatedAt: input.now,
    });
    return;
  }
  await subscriptions.save({
    id: existing?.id ?? randomUUID(),
    storeId: input.storeId,
    ownerUserId: input.ownerUserId,
    status: "PENDING",
    listPriceMinor: input.listPriceMinor,
    appliedMerchantOids: existing?.appliedMerchantOids ?? [],
    expiresAt: null,
    trialPending: input.trialPending,
    paytrUtoken: existing?.paytrUtoken ?? "",
    paytrCtoken: existing?.paytrCtoken ?? "",
    autoRenewalAccepted: stamp.autoRenewalAccepted,
    autoRenewalConsentAt: stamp.autoRenewalConsentAt,
    createdAt: existing?.createdAt ?? input.now,
    updatedAt: input.now,
  });
}

/**
 * Seçilen paketin `commerce/<plan>` tutarıyla PayTR siparişi açar.
 * Güncel ilk ödeme, deneme ve yenileme koşulları müşterinin kabul ettiği
 * teklifle eşleşmeden sipariş veya PayTR penceresi açılmaz.
 */
export async function placeCommerceSubscriptionOrder(input: {
  commerce?: CommerceRepository;
  subscriptions?: CommerceSubscriptionStore;
  userId: string;
  email: string;
  storeId: string;
  idempotencyKey: string;
  userIp: string;
  consent: CheckoutAutoRenewalConsentEvidence;
  expectation: CommerceCheckoutExpectation;
  /** `starter` | `growth` | `scale`. Boşsa en ucuz kademe (`starter`). */
  planCode?: CommercePlanUnit | null;
  billing?: CheckoutBillingInfo | null;
  now?: Date;
}): Promise<CommerceSubscriptionPlaceResult> {
  const commerce = input.commerce ?? createPrismaCommerceRepository();
  const subscriptions = input.subscriptions ?? createPrismaCommerceSubscriptionStore();
  const now = input.now ?? new Date();
  const store = await commerce.findStoreForOwner(input.userId, input.storeId);
  if (!store) {
    return { ok: false, status: 404, error: "Kayıt bulunamadı." };
  }
  const planUnit = commercePlanUnitOrDefault(input.planCode);
  const catalog = createPrismaPriceCatalogStore();
  const offer = await resolveCommercePlanOffer(catalog, planUnit);
  const catalogAmount = offer.amountMinor;
  const purpose = commerceLicensePurpose(planUnit);
  const merchantOid = commerceLicenseMerchantOid(store.id, input.idempotencyKey);
  if (!merchantOid) {
    return { ok: false, status: 422, error: "Mağaza kimliği geçersiz." };
  }
  const billing = input.billing === undefined ? await readBillingInfo(createPrismaBillingInfoStore(), input.userId) : input.billing;
  if (!billing) {
    return { ok: false, status: 422, error: "Fatura künyesi gerekli." };
  }
  const merchantKey = trialMerchantKey(billing);
  const seated = await subscriptions.findByStoreId(store.id);
  const openSeat =
    seated?.status === "ACTIVE" || seated?.status === "TRIALING" || seated?.status === "PAST_DUE";
  const prisma = getPrisma();
  let order = await prisma.paymentOrder.findUnique({ where: { merchantOid } });
  if (order && (order.userId !== input.userId || !isCommerceLicenseOrder(order.purpose))) {
    return { ok: false, status: 409, error: "Bu ödeme anahtarı başka bir işe bağlı." };
  }
  if (order && order.purpose !== purpose && order.purpose !== COMMERCE_LICENSE_ORDER_PURPOSE) {
    return { ok: false, status: 409, error: "Bu ödeme anahtarı başka bir pakete bağlı." };
  }
  if (order?.status === "FAILED") {
    return { ok: false, status: 409, error: "Bu ödeme denemesi kapandı. Güncel tutarı inceleyip yeniden dene.", attemptClosed: true };
  }
  if (order?.status === "PAID") {
    return { ok: false, status: 409, error: "Bu ödeme işleniyor. Yeni ödeme açmadan önce durumunu kontrol et." };
  }

  const quoteRenewalAmount =
    seated && Number.isInteger(seated.listPriceMinor) && seated.listPriceMinor > 0
      ? seated.listPriceMinor
      : catalogAmount;
  const existingTrial = order
    ? commerceOrderMatchesIntroPrice({
        unit: planUnit,
        listPriceMinor: quoteRenewalAmount,
        amountMinor: order.amountMinor,
      })
    : false;
  if (order?.status === "CLEARED") {
    if (order.amountMinor !== input.expectation.expectedInitialAmountMinor || existingTrial !== input.expectation.expectedTrial) {
      return { ok: false, status: 409, error: "Bu ödeme anahtarı başka bir teklife bağlı." };
    }
    if (existingTrial) {
      await sealCommerceTrialConsumption(merchantKey, store.id);
    }
    const fulfilled = await fulfillCommerceLicenseFromClearedOrder(
      commerce,
      subscriptions,
      catalog,
      toSnapshot({ ...order, status: "CLEARED", currencyCode: "TRY" }),
      createPrismaLedgerStore(),
      now,
    );
    return { ok: true, kind: "settled", merchantOid, expiresAt: fulfilled.expiresAt };
  }

  const trialStatus = await readCommerceTrialOffer({
    billing,
    storeId: store.id,
    openSeat,
    planCode: planUnit,
    listPriceMinor: catalogAmount,
    now,
    ownedCheckout: existingTrial ? merchantOid : undefined,
  });
  const trial = trialStatus.eligible;
  const currentOffer: CommerceCheckoutOffer = {
    planCode: planUnit,
    initialAmountMinor: trial ? trialStatus.initialAmountMinor : catalogAmount,
    trial,
    renewalAmountMinor: catalogAmount,
    blockedReason: offer.catalogActive ? trialStatus.blockedReason : "catalog_closed",
  };
  if (trialStatus.blockedReason === "no_key") {
    if (input.expectation.expectedTrial) return refreshedOffer(currentOffer);
    return { ok: false, status: 422, error: COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE };
  }
  if (trialStatus.blockedReason === "unknown") {
    return { ok: false, status: 503, error: PAYTR_MESSAGE };
  }
  if (currentOffer.blockedReason === "held" || currentOffer.blockedReason === "catalog_closed" ||
      !commerceCheckoutOfferMatches(currentOffer, input.expectation)) {
    return refreshedOffer(currentOffer);
  }
  const amountMinor = currentOffer.initialAmountMinor;
  if (order && (order.amountMinor !== amountMinor || existingTrial !== trial ||
      (trial && seated?.trialPending && seated.listPriceMinor !== currentOffer.renewalAmountMinor))) {
    return refreshedOffer(currentOffer);
  }

  try {
    assertPaytrLiveUserIp(input.userIp, "commerce.subscription");
  } catch {
    return { ok: false, status: 400, error: "Ödeme adresi doğrulanamadı." };
  }
  const paytrUser = paytrUserFromBilling(billing);
  // CRO: e-ticaret lisansı dönüşü `masa=e-ticaret` taşır; kullanıcı panele iner.
  const returnUrl = buildPaytrMerchantBrowserReturnUrl(
    resolvePaytrMerchantAppOrigin(),
    "e-ticaret",
    merchantOid,
  );
  // The read-only offer matched. Acquire the trial only now, and treat another
  // checkout winning between the read and reserve as a new offer, never as paid.
  const reservation = trial ? await reserveCommerceTrial(merchantKey, store.id, merchantOid, now, order != null) : null;
  if (reservation && !reservation.ok) {
    if (reservation.kind === "held" || reservation.kind === "consumed") {
      return refreshedOffer({
        ...currentOffer,
        trial: false,
        initialAmountMinor: catalogAmount,
        blockedReason: reservation.kind,
      });
    }
    return reservation.kind === "no_key"
      ? { ok: false, status: 422, error: COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE }
      : { ok: false, status: 503, error: PAYTR_MESSAGE };
  }

  let failureReason: string | null = "order_create_failed";
  let createdOrder = false;
  try {
    const renewalStamp = resolveAutoRenewalConsentStamp(order, input.consent.autoRenewalConsentAt);
    if (!order) {
      try {
        order = await prisma.paymentOrder.create({
          data: {
            userId: input.userId,
            provider: "paytr",
            merchantOid,
            purpose,
            orderPurpose: classifyPaymentOrderPurpose(COMMERCE_LICENSE_ORDER_PURPOSE) ?? PAYMENT_ORDER_PURPOSE.COMMERCE_LICENSE,
            amountMinor,
            currencyCode: SETTLEMENT_CURRENCY,
            status: "PENDING",
            consentVersion: input.consent.consentVersion,
            distanceContractAccepted: input.consent.distanceContractAccepted,
            digitalImmediatePerformanceAccepted: input.consent.digitalImmediatePerformanceAccepted,
            autoRenewalAccepted: renewalStamp.autoRenewalAccepted,
            autoRenewalConsentAt: renewalStamp.autoRenewalConsentAt,
          },
        });
        createdOrder = true;
      } catch (error) {
        if (isPrismaUniqueViolation(error)) {
          // A concurrent request owns the order. Do not retry PayTR or mutate
          // its quote/consent using this request's values.
          return { ok: false, status: 409, error: "Aynı ödeme anahtarı işleniyor." };
        }
        throw error;
      }
    } else if (order.autoRenewalConsentAt == null) {
      await prisma.paymentOrder.update({
        where: { id: order.id },
        data: {
          autoRenewalAccepted: renewalStamp.autoRenewalAccepted,
          autoRenewalConsentAt: renewalStamp.autoRenewalConsentAt,
        },
      });
    }
    failureReason = "checkout_threw";
    await rememberQuote(subscriptions, {
      storeId: store.id,
      ownerUserId: store.ownerUserId,
      listPriceMinor: catalogAmount,
      trialPending: trial,
      now,
      consentedAt: input.consent.autoRenewalConsentAt,
    });
    const checkout = await paytrPaymentProvider.beginCheckout({
      merchantOid,
      userIp: input.userIp,
      email: input.email,
      paymentAmountMinor: amountMinor,
      currencyCode: SETTLEMENT_CURRENCY,
      analytics: { itemId: `commerce:${planUnit}`, audience: "member", trial },
      merchantOkUrl: returnUrl,
      merchantFailUrl: returnUrl,
      userBasket: [{
        name: trial ? `Yetkin Commerce ${offer.title} ilk ay tanışma fiyatı` : `Yetkin Commerce ${offer.title} aylık lisans`,
        amountMinor: toPositiveAmountMinor(amountMinor),
        quantity: 1,
      }],
      userName: paytrUser.userName,
      userAddress: paytrUser.userAddress,
      userPhone: paytrUser.userPhone,
      storeCard: input.consent.autoRenewalAccepted === true,
    });
    if (!checkout.ok || checkout.mockCheckout) {
      failureReason = "iframe_not_opened";
      return { ok: false, status: 503, error: PAYTR_MESSAGE };
    }
    const iframeUrl = tryGetPaytrIframeUrl(checkout.token) ?? tryGetPaytrIframeUrl(checkout.iframeUrl ?? "");
    if (!iframeUrl) {
      failureReason = "iframe_url_missing";
      return { ok: false, status: 503, error: PAYTR_MESSAGE };
    }
    failureReason = null;
    logEvent({
      level: "info",
      event: "commerce.subscription.pending",
      userId: input.userId,
      merchantOid,
      amountMinor,
      purpose,
    });
    return { ok: true, kind: "iframe", merchantOid, iframeUrl };
  } catch {
    return { ok: false, status: 503, error: PAYTR_MESSAGE };
  } finally {
    if (failureReason) {
      try {
        if (createdOrder) await failPaymentOrder(createPrismaPaymentOrderStore(), merchantOid);
      } catch {
        // A failed order update must not prevent release of the acquired lease.
      } finally {
        await releaseCommerceTrialReservation(reservation?.lease ?? null, failureReason);
      }
    }
  }
}

/**
 * Commerce lisansı otomatik yenilemelidir: mesafeli satış + anında ifa rızasına ek olarak
 * yenileme onayı (`autoRenewalAccepted: true`) zorunludur. Onay istemci tarafında kullanıcı
 * tıklamadan üretilmez; bu şema eksik onayı sunucuda da reddeder (P0-03).
 */
export function parseCommerceSubscriptionConsent(raw: unknown): CheckoutAutoRenewalConsent | null {
  const record = raw != null && typeof raw === "object" && !Array.isArray(raw) ? raw : null;
  const parsed = checkoutAutoRenewalConsentSchema.safeParse(record);
  return parsed.success ? parsed.data : null;
}

/** Gövdedeki `planCode`. Yoksa veya tanınmazsa `starter` (sessiz Büyüme yok). */
export function parseCommerceSubscriptionPlan(raw: unknown): CommercePlanUnit {
  const record = raw != null && typeof raw === "object" && !Array.isArray(raw) ? (raw as { planCode?: unknown }) : null;
  return commercePlanUnitOrDefault(record?.planCode);
}
