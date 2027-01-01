/**
 * Plan kapısını canlı mağaza satırından okur.
 *
 * Gelir kapısı iki katmanlıdır:
 * 1. **Lisans/deneme** — aktif lisansı veya geçerli denemesi olmayan mağaza
 *    ücretli özelliği **çağıramaz** (403 + yükseltme mesajı). Bu katman kapının
 *    tek gerçek gelir kalkanıdır; `planCode` tek başına yetki vermez.
 * 2. **Plan seviyesi** — lisans açıksa hangi özellik kümesinin açık olduğunu
 *    `plan-gates` belirler. Plan yalnız PayTR `CLEARED` ödeme/deneme köprüsüyle
 *    yükselir (`paytr-license-bridge.ts` → `stampStorePlan`).
 */

import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import {
  assertCommerceFeature,
  assertStoreCapacity,
  highestCommercePlan,
  normalizeCommercePlan,
  planGateFailure,
  type CommercePlanFeature,
} from "@/lib/commerce/plan-gates";
import { commerceLicenseActive } from "@/lib/commerce/subscription";
import { createPrismaCommerceSubscriptionStore } from "@/lib/commerce/subscription-prisma";
import { commerceFail, type CommerceFailure } from "@/lib/commerce/types";
import { logEvent } from "@/lib/kernel/observability/log";

/** Yükseltme mesajı. Ödeme yolu tek: lisans ekranı → PayTR → CLEARED. */
export const COMMERCE_LICENSE_REQUIRED_MESSAGE =
  "Ücretli özellikler için açık e-ticaret lisansı gerekir. Lisans ekranından paket seçip PayTR ile aç.";

/**
 * Mağazanın lisansı **şu anda** açık mı. Okuma hatası kapıyı kapatır (fail-closed):
 * gelir kapısı belirsizlikte açılmaz.
 */
export async function readStoreLicenseActive(storeId: string, now: Date = new Date()): Promise<boolean> {
  try {
    const row = await createPrismaCommerceSubscriptionStore().findByStoreId(storeId);
    return commerceLicenseActive(row, now);
  } catch (error) {
    logEvent({
      level: "warn",
      event: "commerce.plan_guard.license",
      reason: "subscription_unreadable",
      errorName: error instanceof Error ? error.name : "Error",
    });
    return false;
  }
}

export async function enforcePlanFeature(
  userId: string,
  storeId: string,
  feature: CommercePlanFeature,
): Promise<CommerceFailure | null> {
  const row = await getPrisma().commerceStore.findFirst({
    where: { id: storeId, ownerUserId: userId },
    select: { planCode: true },
  });
  if (!row) {
    return commerceFail(404, "Mağaza bulunamadı.");
  }
  // Kademe 1: lisans/deneme. Plansız mağaza `planCode` değeri ne olursa olsun geçemez.
  if (!(await readStoreLicenseActive(storeId))) {
    return commerceFail(403, COMMERCE_LICENSE_REQUIRED_MESSAGE);
  }
  // Kademe 2: plan özellik kümesi.
  const gate = assertCommerceFeature(normalizeCommercePlan(row.planCode), feature);
  if (!gate.ok) {
    return planGateFailure(gate);
  }
  return null;
}

/**
 * Mağaza açma kapısı. İlk mağaza taslağı lisans satın alma yolunun ön şartıdır;
 * ikinci ve sonraki mağazada sahibin **en yüksek açık lisansı** mağaza sayısını
 * belirler. Lisansı açık mağaza yoksa ek mağaza açılmaz (aksi hâlde "sınırsız
 * mağaza" tek ödeme ile çoğaltılırdı).
 */
export async function guardAdditionalStore(
  userId: string,
  now: Date = new Date(),
): Promise<{ ok: true } | CommerceFailure> {
  const stores = await getPrisma().commerceStore.findMany({
    where: { ownerUserId: userId },
    select: { id: true, planCode: true },
  });
  if (stores.length === 0) {
    return { ok: true };
  }
  const licensed: Array<{ planCode: string | null }> = [];
  for (const store of stores) {
    if (await readStoreLicenseActive(store.id, now)) {
      licensed.push({ planCode: store.planCode });
    }
  }
  if (licensed.length === 0) {
    return commerceFail(403, COMMERCE_LICENSE_REQUIRED_MESSAGE);
  }
  const plan = highestCommercePlan(licensed.map((row) => row.planCode));
  const gate = assertStoreCapacity(plan, stores.length);
  if (!gate.ok) {
    return planGateFailure(gate);
  }
  return { ok: true };
}
