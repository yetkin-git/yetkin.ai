import "server-only";

import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prismaBoundStoreDatabase } from "@/lib/kernel/db";
import { appendLedgerEntry } from "@/lib/kernel/ledger/engine";
import { bindLedgerStore } from "@/lib/kernel/ledger/prisma-store";
import type { LedgerStore } from "@/lib/kernel/ledger/types";
import { toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { isInsufficientBalanceError } from "@/lib/kernel/money/insufficient-balance";
import { isOwnedPaymentOrder, type OrderPaymentSnapshot, type PaymentOrderSnapshot } from "@/lib/kernel/payments/clearing";
import { classifyPaymentOrderPurpose, PAYMENT_ORDER_PURPOSE } from "@/lib/kernel/payments/order-purpose";
import { logEvent } from "@/lib/kernel/observability/log";
import type { PriceCatalogStore } from "@/lib/kernel/pricing/catalog";
import { createPrismaCommerceRepository } from "@/lib/commerce/prisma-repository";
import type { CommerceRepository } from "@/lib/commerce/repository";
import { commerceTrialWindow } from "@/lib/commerce/subscription-lifecycle";
import { commerceOrderMatchesIntroPrice } from "@/lib/commerce/intro-pricing";
import {
  sealCommerceTrialConsumptionForStore,
  type CommerceTrialConsumptionWriteDb,
} from "@/lib/commerce/trial-reservation";
import { resolveCommerceLicenseCharge } from "@/lib/commerce/plan-offer";
import { normalizeCommercePlan, type CommercePlanCode } from "@/lib/commerce/plan-gates";
import {
  COMMERCE_MONTHLY_MODULE,
  COMMERCE_MONTHLY_UNIT,
  addCommerceLicenseMonth,
  storeIdFromCommerceMerchantOid,
  type CommerceSubscriptionRow,
  type CommerceSubscriptionStore,
} from "@/lib/commerce/subscription";
import { createPrismaCommerceSubscriptionStore } from "@/lib/commerce/subscription-prisma";

/** PayTR sipariş niyeti. Düz cüzdan yüklemesi paket açmaz. */
export const COMMERCE_LICENSE_ORDER_PURPOSE = "commerce-license:monthly" as const;

export const COMMERCE_LICENSE_DEBIT_PURPOSE = "commerce-license" as const;

export function isCommerceLicenseOrder(purpose: string | undefined): boolean {
  return (
    purpose === COMMERCE_LICENSE_ORDER_PURPOSE ||
    classifyPaymentOrderPurpose(purpose) === PAYMENT_ORDER_PURPOSE.COMMERCE_LICENSE
  );
}

export function commerceLicenseDebitIdempotencyKey(merchantOid: string): string {
  return `${COMMERCE_LICENSE_DEBIT_PURPOSE}:${merchantOid}`;
}

export type CommerceLicenseFulfillResult = {
  applied: boolean;
  expiresAt: string | null;
  reason:
    | "not_commerce"
    | "not_cleared"
    | "currency"
    | "amount"
    | "catalog"
    | "store"
    | "already_settled"
    | "extended";
};

export type CommerceLicenseFulfillOptions = {
  renewal?: boolean;
};

export async function readCommerceMonthlyAmount(catalog: PriceCatalogStore): Promise<number | null> {
  const entry = await catalog.findActiveEntry(COMMERCE_MONTHLY_MODULE, COMMERCE_MONTHLY_UNIT);
  if (!entry || !entry.isActive || entry.unitType !== "MINOR" || entry.currencyCode !== "TRY") {
    return null;
  }
  if (!Number.isInteger(entry.amountMinor) || entry.amountMinor <= 0) {
    return null;
  }
  return entry.amountMinor;
}

/**
 * Süre uzatmanın başlangıç noktası.
 *
 * Aktif lisansta bitmemiş süre korunur. Denemede (`TRIALING`) kalan deneme günleri
 * **yakılmaz**: yeni dönem `trialEndsAt` üzerine eklenir. Erken dönüş yapan kullanıcı
 * hem deneme günlerini hem yeni ayı kullanır.
 */
export function commerceRenewalBase(
  row: Pick<CommerceSubscriptionRow, "status" | "expiresAt" | "trialEndsAt" | "currentPeriodEnd"> | null,
  now: Date,
): Date | null {
  if (!row) {
    return null;
  }
  const future = (candidate: Date | null | undefined) =>
    candidate && candidate.getTime() > now.getTime() ? candidate : null;
  if (row.status === "ACTIVE") {
    return future(row.expiresAt) ?? future(row.currentPeriodEnd);
  }
  if (row.status === "TRIALING" || row.status === "PAST_DUE") {
    return future(row.trialEndsAt) ?? future(row.currentPeriodEnd) ?? future(row.expiresAt);
  }
  return null;
}

async function stampStorePlan(
  commerce: CommerceRepository,
  storeId: string,
  planCode: CommercePlanCode,
  now: Date,
): Promise<void> {
  const current = await commerce.findStoreById(storeId);
  if (!current || current.planCode === planCode) {
    return;
  }
  await commerce.updateStore({ ...current, planCode, updatedAt: now });
}

async function fulfillCommerceTrial(
  commerce: CommerceRepository,
  subscriptions: CommerceSubscriptionStore,
  order: OrderPaymentSnapshot,
  ledger: LedgerStore,
  existing: CommerceSubscriptionRow,
  already: boolean,
  planCode: CommercePlanCode,
  now: Date,
  trialConsumptionDb?: CommerceTrialConsumptionWriteDb,
): Promise<CommerceLicenseFulfillResult> {
  try {
    await appendLedgerEntry(ledger, {
      userId: order.userId,
      currencyCode: "TRY",
      amountMinor: toPositiveAmountMinor(order.amountMinor),
      direction: "DEBIT",
      label: "Commerce ilk ay tanışma lisansı",
      purpose: COMMERCE_LICENSE_DEBIT_PURPOSE,
      idempotencyKey: commerceLicenseDebitIdempotencyKey(order.merchantOid),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (already && isInsufficientBalanceError(message)) {
      return {
        applied: false,
        expiresAt: existing.expiresAt?.toISOString() ?? null,
        reason: "already_settled",
      };
    }
    throw error;
  }
  const current = await subscriptions.findByStoreId(existing.storeId);
  if (!current) {
    throw new Error("Commerce abonelik satırı fulfillment sırasında kayboldu.");
  }
  if (current.appliedMerchantOids.includes(order.merchantOid)) {
    return {
      applied: false,
      expiresAt: current.expiresAt?.toISOString() ?? null,
      reason: "already_settled",
    };
  }
  // CLEARED mühürü: deneme hakkı burada gerçekten tükenir (ödeme penceresi kilidi değil).
  await sealCommerceTrialConsumptionForStore(current.storeId, now, trialConsumptionDb);
  const window = commerceTrialWindow(now);
  const saved: CommerceSubscriptionRow = {
    ...current,
    status: "TRIALING",
    appliedMerchantOids: [...current.appliedMerchantOids, order.merchantOid],
    expiresAt: window.trialEndsAt,
    trialEndsAt: window.trialEndsAt,
    currentPeriodEnd: window.currentPeriodEnd,
    cancelAtPeriodEnd: false,
    trialPending: false,
    dunningAttempts: 0,
    lastDunningAt: null,
    updatedAt: now,
  };
  await subscriptions.save(saved);
  await stampStorePlan(commerce, current.storeId, planCode, now);
  logEvent({
    level: "info",
    event: "commerce.license.trial_started",
    userId: order.userId,
    merchantOid: order.merchantOid,
    orderId: order.id,
    amountMinor: order.amountMinor,
    purpose: order.purpose,
    applied: true,
  });
  return { applied: true, expiresAt: window.trialEndsAt.toISOString(), reason: "extended" };
}

type PrismaTransactionRoot = {
  $transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
};

function prismaTransactionRoot(db: unknown): PrismaTransactionRoot | null {
  if (db == null || typeof db !== "object") {
    return null;
  }
  return typeof (db as { $transaction?: unknown }).$transaction === "function"
    ? (db as PrismaTransactionRoot)
    : null;
}

/**
 * CLEARED `commerce-license:monthly` siparişi süreyi uzatır ve aynı tutarı cüzdandan düşer.
 * Katalog tutarı, sipariş tutarı ve yazılacak `list_price_minor` aynı olmalıdır.
 * Bekleyen satırın anlık görüntüsü bu üçlüye uymazsa paket yazılmaz.
 * Aktif satırın önceki ay görüntüsü yenilemede değişebilir; yeni görüntü siparişle yazılır.
 * Aynı merchant_oid ikinci kez süreyi uzatmaz. Düşüm tutmazsa süre yazılmaz.
 */
export async function fulfillCommerceLicenseFromClearedOrder(
  commerce: CommerceRepository,
  subscriptions: CommerceSubscriptionStore,
  catalog: PriceCatalogStore,
  order: PaymentOrderSnapshot,
  ledger: LedgerStore,
  now: Date = new Date(),
  options: CommerceLicenseFulfillOptions = {},
): Promise<CommerceLicenseFulfillResult> {
  const commerceDb = prismaBoundStoreDatabase(commerce);
  const subscriptionDb = prismaBoundStoreDatabase(subscriptions);
  const ledgerDb = prismaBoundStoreDatabase(ledger);
  const boundCount = [commerceDb, subscriptionDb, ledgerDb].filter((db) => db != null).length;
  if (boundCount === 0) {
    return fulfillCommerceLicenseWithStores(commerce, subscriptions, catalog, order, ledger, now, options);
  }
  if (!commerceDb || commerceDb !== subscriptionDb || commerceDb !== ledgerDb) {
    throw new Error("Commerce lisans fulfillment store'ları aynı Prisma bağlantısına bağlı değil.");
  }
  const prisma = prismaTransactionRoot(commerceDb);
  if (!prisma) {
    throw new Error("Commerce lisans fulfillment Prisma transaction kökü bulunamadı.");
  }
  return prisma.$transaction((tx) =>
    fulfillCommerceLicenseWithStores(
      createPrismaCommerceRepository(tx),
      createPrismaCommerceSubscriptionStore(tx),
      catalog,
      order,
      bindLedgerStore(tx),
      now,
      options,
      tx,
    ),
  );
}

async function fulfillCommerceLicenseWithStores(
  commerce: CommerceRepository,
  subscriptions: CommerceSubscriptionStore,
  catalog: PriceCatalogStore,
  order: PaymentOrderSnapshot,
  ledger: LedgerStore,
  now: Date,
  options: CommerceLicenseFulfillOptions = {},
  trialConsumptionDb?: CommerceTrialConsumptionWriteDb,
): Promise<CommerceLicenseFulfillResult> {
  if (!isCommerceLicenseOrder(order.purpose)) {
    return { applied: false, expiresAt: null, reason: "not_commerce" };
  }
  if (order.status !== "CLEARED") {
    return { applied: false, expiresAt: null, reason: "not_cleared" };
  }
  if (order.currencyCode !== "TRY") {
    return { applied: false, expiresAt: null, reason: "currency" };
  }
  // Faz 3 / §4.1: misafir siparişi (userId null) mağaza lisansı doğuramaz.
  if (!isOwnedPaymentOrder(order)) {
    return { applied: false, expiresAt: null, reason: "store" };
  }
  if (!Number.isInteger(order.amountMinor) || order.amountMinor <= 0) {
    return { applied: false, expiresAt: null, reason: "amount" };
  }
  const storeId = storeIdFromCommerceMerchantOid(order.merchantOid);
  const store = storeId ? await commerce.findStoreById(storeId) : null;
  if (!store || store.ownerUserId !== order.userId) {
    return { applied: false, expiresAt: null, reason: "store" };
  }
  const existing = await subscriptions.findByStoreId(store.id);
  if (existing && existing.ownerUserId !== order.userId) {
    return { applied: false, expiresAt: null, reason: "store" };
  }
  const already = existing?.appliedMerchantOids.includes(order.merchantOid) ?? false;
  const renewal = options.renewal === true;
  const charge = renewal ? null : await resolveCommerceLicenseCharge(catalog, order.purpose ?? "");
  const planCode = renewal ? normalizeCommercePlan(store.planCode) : charge?.planCode ?? "GROWTH";
  if (
    !renewal &&
    existing?.trialPending &&
    charge &&
    commerceOrderMatchesIntroPrice({
      unit: charge.unit,
      listPriceMinor: existing.listPriceMinor,
      amountMinor: order.amountMinor,
    })
  ) {
    return fulfillCommerceTrial(commerce, subscriptions, order, ledger, existing, already, planCode, now, trialConsumptionDb);
  }
  if (renewal) {
    if (!existing || existing.listPriceMinor !== order.amountMinor) {
      return { applied: false, expiresAt: null, reason: "amount" };
    }
  } else {
    if (charge == null) {
      return { applied: false, expiresAt: null, reason: "catalog" };
    }
    // Katalog sonradan kapandıysa charge tutarı yalnız plan açılış tutarıdır; ödeme
    // ise sipariş kurulurken sunucuda doğrulanmış order.amountMinor alanıdır. Yeni
    // satış checkout'ta catalog_closed ile kapalı kalır, fakat daha önce açılmış
    // pending/CLEARED emir sırf katalog kapandı diye mutabakatsız düşmez.
    const amountMatches = charge.honesty === "planned" || charge.amountMinor === order.amountMinor;
    if (!amountMatches) {
      return { applied: false, expiresAt: null, reason: "amount" };
    }
    if (charge.honesty === "planned") {
      logEvent({
        level: "warn",
        event: "commerce.license.catalog_fallback",
        action: "settle_existing_order",
        reason: "catalog_closed",
        merchantOid: order.merchantOid,
      });
    }
    if (existing && existing.status !== "ACTIVE" && existing.listPriceMinor !== order.amountMinor) {
      return { applied: false, expiresAt: null, reason: "amount" };
    }
  }
  try {
    await appendLedgerEntry(ledger, {
      userId: order.userId,
      currencyCode: "TRY",
      amountMinor: toPositiveAmountMinor(order.amountMinor),
      direction: "DEBIT",
      label: "Commerce aylık lisans",
      purpose: COMMERCE_LICENSE_DEBIT_PURPOSE,
      idempotencyKey: commerceLicenseDebitIdempotencyKey(order.merchantOid),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (already && isInsufficientBalanceError(message)) {
      return {
        applied: false,
        expiresAt: existing?.expiresAt?.toISOString() ?? null,
        reason: "already_settled",
      };
    }
    throw error;
  }
  const fresh = await subscriptions.findByStoreId(store.id);
  if (fresh && fresh.ownerUserId !== order.userId) {
    throw new Error("Commerce abonelik sahibi fulfillment sırasında değişti.");
  }
  const current = fresh ?? existing;
  if (current?.appliedMerchantOids.includes(order.merchantOid)) {
    return {
      applied: false,
      expiresAt: current.expiresAt?.toISOString() ?? null,
      reason: "already_settled",
    };
  }
  const expiresAt = addCommerceLicenseMonth(
    commerceRenewalBase(current, now) ?? now,
  );
  const saved: CommerceSubscriptionRow = {
    id: current?.id ?? randomUUID(),
    storeId: store.id,
    ownerUserId: store.ownerUserId,
    status: "ACTIVE",
    listPriceMinor: order.amountMinor,
    appliedMerchantOids: [...(current?.appliedMerchantOids ?? []), order.merchantOid],
    expiresAt,
    trialEndsAt: current?.trialEndsAt ?? null,
    currentPeriodEnd: expiresAt,
    cancelAtPeriodEnd: false,
    paytrUtoken: current?.paytrUtoken ?? "",
    paytrCtoken: current?.paytrCtoken ?? "",
    autoRenewalAccepted: current?.autoRenewalAccepted ?? false,
    autoRenewalConsentAt: current?.autoRenewalConsentAt ?? null,
    dunningAttempts: 0,
    lastDunningAt: null,
    trialPending: false,
    trialQuestionsUsed: current?.trialQuestionsUsed ?? 0,
    trialOptimizationsUsed: current?.trialOptimizationsUsed ?? 0,
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
  };
  await subscriptions.save(saved);
  await stampStorePlan(commerce, store.id, planCode, now);
  logEvent({
    level: "info",
    event: "commerce.license.fulfilled",
    userId: order.userId,
    merchantOid: order.merchantOid,
    orderId: order.id,
    amountMinor: order.amountMinor,
    purpose: order.purpose,
    applied: true,
  });
  return {
    applied: true,
    expiresAt: expiresAt.toISOString(),
    reason: current?.status === "ACTIVE" ? "extended" : "extended",
  };
}
