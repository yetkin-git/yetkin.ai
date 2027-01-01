import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/kernel/db";
import { isPrismaUniqueViolation } from "@/lib/kernel/db-errors";
import { logEvent } from "@/lib/kernel/observability/log";
import type { CheckoutBillingInfo } from "@/lib/kernel/identity/billing-info";
import {
  commerceMerchantTrialKey,
  type CommerceRenewalStatus,
} from "@/lib/commerce/subscription-lifecycle";
import { commerceIntroAmountMinor } from "@/lib/commerce/intro-pricing";
import type { CommercePlanUnit } from "@/lib/commerce/plan-gates";

/**
 * Deneme hakkı rezervasyonu.
 *
 * Sorun: `commerceTrialConsumption` satırı PayTR penceresi açılmadan önce yazılıyordu ve
 * hata yolunda silinmiyordu. Ödeme penceresini kapatan kullanıcı hakkını yakıyordu.
 *
 * Kural (iki katmanlı, `sealed_at` kolonu):
 * 1. **Kilit** — `sealed_at` boş satır yalnız eşzamanlılık kilididir; aynı vergi kimliğiyle
 *    iki ödeme penceresi aynı anda açılmasın diye yazılır. Kilit
 *    `COMMERCE_TRIAL_RESERVATION_TTL_MS` sonra bayatlar ve sahiplenilebilir; terk edilmiş
 *    pencere hak yakmaz.
 * 2. **Tüketim** — gerçek tüketim yalnız CLEARED sonrası `sealCommerceTrialConsumption` ile
 *    mühürlenir: `sealed_at` dolar ve bir daha açılmaz.
 *
 * Hata yolları (PayTR iframe açılmadı, sipariş yazılamadı, istisna) kilidi
 * `releaseCommerceTrialReservation` ile hemen serbest bırakır.
 */

/** Terk edilmiş ödeme penceresi kilidi bu süre sonra düşer. */
export const COMMERCE_TRIAL_RESERVATION_TTL_MS = 60 * 60 * 1000;

export type TrialReservationState =
  /** Deneme hakkı boş: kilit yazılabilir. */
  | "free"
  /** Kilit taze: başka bir ödeme penceresi açık. */
  | "held"
  /** Kilit bayat: mühürlenmemiş, sahiplenilebilir. */
  | "stale"
  /** Deneme gerçekten tüketilmiş (CLEARED mühürlü). */
  | "consumed";

/**
 * Kilit satırı + abonelik satırının deneme izi birlikte okunur.
 * Saf fonksiyon: karar dışarıdan verilen anlık görüntülerden çıkar.
 */
export function classifyTrialReservation(input: {
  reservation: { consumedAt: Date; sealedAt: Date | null } | null;
  /** Aynı mağazanın aboneliğinde deneme penceresi izi var mı (`trialEndsAt != null`). */
  trialSealed: boolean;
  now: Date;
}): TrialReservationState {
  if (input.trialSealed || input.reservation?.sealedAt) {
    return "consumed";
  }
  if (!input.reservation) {
    return "free";
  }
  const age = input.now.getTime() - input.reservation.consumedAt.getTime();
  if (!Number.isFinite(age) || age < 0) {
    return "held";
  }
  return age >= COMMERCE_TRIAL_RESERVATION_TTL_MS ? "stale" : "held";
}

/** Deneme anahtarı — kurumsal VKN (10) veya bireysel TCKN (11). */
export function trialMerchantKey(billing: CheckoutBillingInfo): string | null {
  return commerceMerchantTrialKey({
    invoiceType: billing.invoiceType,
    vkn: billing.invoiceType === "corporate" ? billing.vkn : null,
    tckn: billing.invoiceType === "individual" ? billing.tckn : null,
  });
}

/** Fatura künyesinde deneme anahtarı yoksa sunucu tam fiyata düşmez; açık hata verir. */
export { COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE } from "@/lib/commerce/subscription-checkout-contract";

async function readSealedTrial(storeId: string): Promise<boolean> {
  const row = await getPrisma().commerceSubscription.findUnique({
    where: { storeId },
    select: { trialEndsAt: true },
  });
  return row?.trialEndsAt != null;
}

/**
 * Deneme hakkı durumu. Okuma hatası `null` döner; çağıran tam fiyata **sessizce** düşmez,
 * denemeyi kapatır ve kullanıcıya katalog tutarını gösterir.
 */
export async function readTrialReservationState(
  merchantKey: string | null,
  storeId: string,
  now: Date = new Date(),
  ownedCheckout?: string,
): Promise<TrialReservationState | "owned" | null> {
  if (!merchantKey) {
    return null;
  }
  try {
    const prisma = getPrisma();
    const [reservation, sealed] = await Promise.all([
      prisma.commerceTrialConsumption.findUnique({
        where: { merchantKey },
        select: { id: true, consumedAt: true, sealedAt: true },
      }),
      readSealedTrial(storeId),
    ]);
    const state = classifyTrialReservation({ reservation, trialSealed: sealed, now });
    return state === "held" && ownedCheckout && reservation?.id === ownedCheckout ? "owned" : state;
  } catch {
    return null;
  }
}

type TrialReservationLease = { id: string; consumedAt: Date };

export type ReserveTrialOutcome =
  | { ok: true; lease: TrialReservationLease | null }
  | { ok: false; kind: "no_key" | "consumed" | "held" | "error" };

/**
 * Kilidi yazar. Bayat kilit sahiplenilir (silinip yeniden yazılır), tüketilmiş hak engellenir.
 * `no_key`: fatura künyesinde VKN/TCKN yok. `held`: taze kilit var (eşzamanlı pencere).
 */
export async function reserveCommerceTrial(
  merchantKey: string | null,
  storeId: string,
  merchantOid: string,
  now: Date = new Date(),
  resume = false,
): Promise<ReserveTrialOutcome> {
  if (!merchantKey) {
    return { ok: false, kind: "no_key" };
  }
  const state = await readTrialReservationState(merchantKey, storeId, now, resume ? merchantOid : undefined);
  if (state === null) {
    return { ok: false, kind: "error" };
  }
  if (state === "consumed") {
    return { ok: false, kind: "consumed" };
  }
  if (state === "held") return { ok: false, kind: "held" };
  if (state === "owned") return { ok: true, lease: null };
  const prisma = getPrisma();
  if (state === "stale") {
    try {
      await prisma.commerceTrialConsumption.deleteMany({
        where: {
          merchantKey,
          sealedAt: null,
          consumedAt: { lte: new Date(now.getTime() - COMMERCE_TRIAL_RESERVATION_TTL_MS) },
        },
      });
    } catch {
      return { ok: false, kind: "error" };
    }
  }
  try {
    // The existing primary key links this lease to the exact checkout. Only a
    // retry with an existing order may reuse it; an unrelated request sees held.
    const lease = await prisma.commerceTrialConsumption.create({
      data: { id: merchantOid, merchantKey, storeId },
      select: { id: true, consumedAt: true },
    });
    return { ok: true, lease };
  } catch (error) {
    if (isPrismaUniqueViolation(error)) {
      const current = await readTrialReservationState(merchantKey, storeId, now);
      return { ok: false, kind: current === "consumed" ? "consumed" : "held" };
    }
    return { ok: false, kind: "error" };
  }
}

/**
 * Ödeme penceresi açılamadı: kilidi serbest bırak.
 * Yalnız bu isteğin aldığı mühürlenmemiş kilit silinir, sonradan alınan kilit korunur.
 */
export async function releaseCommerceTrialReservation(
  lease: TrialReservationLease | null,
  reason: string,
): Promise<void> {
  if (!lease) {
    return;
  }
  try {
    const removed = await getPrisma().commerceTrialConsumption.deleteMany({
      where: { ...lease, sealedAt: null },
    });
    logEvent({
      level: "info",
      event: "commerce.trial.reservation_released",
      reason,
      applied: removed.count === 1,
    });
  } catch {
    // Sessiz: kilit TTL ile kendiliğinden düşer; kullanıcı hakkını kaybetmez.
  }
}

/**
 * CLEARED sonrası tüketim mührü. Kilit TTL içinde silinmiş olsa bile hak kalıcı mühürlenir.
 * İdempotenttir: aynı anahtar ikinci kez mühürlenmez.
 */
export async function sealCommerceTrialConsumption(
  merchantKey: string | null,
  storeId: string,
  now: Date = new Date(),
): Promise<void> {
  if (!merchantKey) {
    return;
  }
  try {
    await getPrisma().commerceTrialConsumption.upsert({
      where: { merchantKey },
      create: { merchantKey, storeId, sealedAt: now },
      update: { storeId, sealedAt: now },
    });
  } catch {
    // Mühür yazılamazsa abonelik `trialEndsAt` izi yine tüketimi kanıtlar.
  }
}

/**
 * Mağaza üzerinden mühür. CLEARED kancası fatura künyesini taşımaz; mühür storeId ile
 * atılır ki terk edilmiş kilit (TTL sonrası) ikinci bir deneme açamasın.
 */
export type CommerceTrialConsumptionWriteDb = Pick<PrismaClient, "commerceTrialConsumption">;

export async function sealCommerceTrialConsumptionForStore(
  storeId: string,
  now: Date = new Date(),
  db?: CommerceTrialConsumptionWriteDb,
): Promise<void> {
  try {
    await (db ?? getPrisma()).commerceTrialConsumption.updateMany({
      where: { storeId, sealedAt: null },
      data: { sealedAt: now },
    });
  } catch {
    // Sessiz: abonelik `trialEndsAt` izi tüketimi kanıtlar.
  }
}

export type CommerceTrialOffer = {
  /** İlk ay tanışma fiyatı bu mağaza için açılabilir mi. */
  eligible: boolean;
  /** Uygunsa bugün çekilecek indirimli ilk ay tutarı (kuruş). */
  initialAmountMinor: number;
  /** Tanışma fiyatı kapalıysa kısa gerekçe; açıksa null. */
  blockedReason: "no_key" | "consumed" | "held" | "open_seat" | "unknown" | null;
};

/**
 * İlk ay tanışma fiyatı üç e-ticaret planında da açılabilir.
 * Plan uygunluğu burada kalır: gelecekte bir plan dışlanırsa yüzeyler değil,
 * bu tek kapı değişir.
 */
export function commerceTrialPlanEligible(planCode: CommercePlanUnit): boolean {
  return planCode === "starter" || planCode === "growth" || planCode === "scale";
}

function introOffer(
  input: { planCode: CommercePlanUnit; listPriceMinor: number },
  blockedReason: CommerceTrialOffer["blockedReason"],
  eligible = false,
): CommerceTrialOffer {
  return {
    eligible,
    initialAmountMinor: commerceIntroAmountMinor(input.planCode, input.listPriceMinor),
    blockedReason,
  };
}

/** Lisans ekranı için ilk ay teklif özeti. Yazmaz. */
export async function readCommerceTrialOffer(input: {
  billing: CheckoutBillingInfo | null;
  storeId: string;
  /** ACTIVE / TRIALING / PAST_DUE koltuk doluysa tanışma fiyatı konuşulmaz. */
  openSeat: boolean;
  /** Teklif edilen plan. */
  planCode: CommercePlanUnit;
  /** Sunucuda çözülen tam aylık yenileme tutarı (kuruş). */
  listPriceMinor: number;
  now?: Date;
  ownedCheckout?: string;
}): Promise<CommerceTrialOffer> {
  if (!commerceTrialPlanEligible(input.planCode)) {
    return introOffer(input, "unknown");
  }
  if (input.openSeat) {
    return introOffer(input, "open_seat");
  }
  const key = input.billing ? trialMerchantKey(input.billing) : null;
  if (!key) {
    return introOffer(input, "no_key");
  }
  const state = await readTrialReservationState(key, input.storeId, input.now ?? new Date(), input.ownedCheckout);
  if (state === null) {
    return introOffer(input, "unknown");
  }
  if (state === "consumed") {
    return introOffer(input, "consumed");
  }
  if (state === "held") {
    return introOffer(input, "held");
  }
  return introOffer(input, null, true);
}

/** Durum adı lisans bandında TRIALING ayrımı için kullanılır. */
export function isTrialingStatus(status: CommerceRenewalStatus | string | null | undefined): boolean {
  return status === "TRIALING";
}
