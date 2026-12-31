import type { CommerceSubscriptionStatusName } from "@/lib/commerce/subscription";

/** Giden senkron bu metni ilanın `lastError` alanına yazar. HTTP çağrısı yapılmaz. */
export const COMMERCE_LICENSE_ABSENT = "Abonelik yok.";

/** Acil fren (PAUSED) bu metni ilanın `lastError` alanına yazar. İtme yapılmaz, ilan PENDING kalır. */
export const COMMERCE_CHANNEL_PAUSED = "Kanal duraklatıldı.";

export type CommerceOutgoingLicense = {
  allowsOutgoing(storeId: string, now: Date): Promise<boolean>;
  /** Kimlik yazan yolların TRIALING/ACTIVE ayrımı. Senkron yolları bu alanı okumak zorunda değildir. */
  subscriptionStatus?(storeId: string): Promise<CommerceSubscriptionStatusName | null>;
};

/** Lisans kapısı yoksa giden çağrı kapalıdır. Gelen satış bu kapıya bakmaz. */
export async function outgoingSyncAllowed(
  license: CommerceOutgoingLicense | undefined,
  storeId: string,
  now: Date,
): Promise<boolean> {
  if (!license) {
    return false;
  }
  return license.allowsOutgoing(storeId, now);
}
