import "server-only";

import {
  checkoutBillingFormSeed,
  EMPTY_CHECKOUT_BILLING_FORM,
  type CheckoutBillingFormState,
} from "@/lib/kernel/identity/billing-info";
import { readBillingInfo } from "@/lib/kernel/identity/billing-info-write";
import {
  createPrismaBillingInfoStore,
  readUserProfileBillingSeed,
} from "@/lib/kernel/identity/prisma-billing-info-store";

export type KurumsalCheckoutBillingSeed = {
  initialBilling: CheckoutBillingFormState;
  billingHadSaved: boolean;
};

const EMPTY_SEED: KurumsalCheckoutBillingSeed = {
  initialBilling: EMPTY_CHECKOUT_BILLING_FORM,
  billingHadSaved: false,
};

/** Kurumsal paket kasasının ilk künyesi. Okuma hatası satış sayfasını kapatmaz; boş form açılır. */
export async function readKurumsalCheckoutBillingSeed(userId: string): Promise<KurumsalCheckoutBillingSeed> {
  try {
    const billingStore = createPrismaBillingInfoStore();
    const [storedBilling, profileIdentity] = await Promise.all([
      readBillingInfo(billingStore, userId),
      readUserProfileBillingSeed(userId),
    ]);
    const seeded = checkoutBillingFormSeed({
      stored: storedBilling,
      profileFullName: profileIdentity.fullName,
      profilePhone: profileIdentity.phone,
    });
    return { initialBilling: seeded.form, billingHadSaved: seeded.hadSaved };
  } catch {
    return EMPTY_SEED;
  }
}
