import type { ListingView } from "@/lib/commerce/marketplace-types";

export type CockpitStore = {
  id: string;
  name: string;
  slug: string;
  status: "DRAFT" | "ACTIVE";
  currencyCode: "TRY";
  whatsappE164: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CockpitAttribute = {
  column: string;
  value: string;
};

export type CockpitVariant = {
  id: string;
  productId: string;
  sku: string;
  barcode: string | null;
  amountMinor: number | null;
  onHandQty: number;
  safetyBuffer: number;
  sellableQty: number;
  status: "DRAFT" | "ACTIVE" | "PASSIVE";
  updatedAt: string;
};

export type CockpitProduct = {
  id: string;
  storeId: string;
  title: string;
  description: string;
  category: string;
  attributes: CockpitAttribute[];
  other: string;
  listingMarket: "trendyol" | "hepsiburada" | "amazon" | null;
  source: "MANUAL" | "MANUAL_CSV" | "TEZGAH_PAZARYERI" | "SUPPLIER_FEED";
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  updatedAt: string;
  variants: CockpitVariant[];
};

export type CockpitMovement = {
  id: string;
  type: string;
  direction: string;
  quantity: number;
  onHandAfter: number;
  note: string;
  createdAt: string;
  variant: CockpitVariant;
};

export type CockpitLicense = {
  phase: "absent" | "pending" | "open" | "closed";
  expiresAt: string | null;
  amountMinor: number | null;
  billingReady: boolean;
  cancelAtPeriodEnd: boolean;
  /**
   * Abonelik durumu. `TRIALING` iken ekran "Lisans açık" değil
   * "İlk Ay Tanışması Aktif — Kalan X Gün" basar.
   */
  status: "PENDING" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED" | null;
  /** Deneme bitişi (ISO). Deneme yoksa null. */
  trialEndsAt: string | null;
  /** Denemede kalan tam gün; dönem sonu geçmişse 0. Deneme yoksa null. */
  trialDaysLeft: number | null;
  /** Bu mağaza için ilk ay tanışma fiyatı açılabilir mi (koltuk boş + hak tüketilmemiş). */
  trialEligible: boolean;
  /** Tanışma fiyatı kapalıysa gerekçe: VKN/TCKN eksik, hak tüketilmiş, açık pencere, koltuk dolu. */
  trialBlockedReason: "no_key" | "consumed" | "held" | "open_seat" | "unknown" | null;
  /** TRIALING iken soru / optimizasyon kalan-limit özeti. Diğer durumlarda null. */
  trialQuota: {
    questionsUsed: number;
    questionsLimit: number;
    questionsRemaining: number;
    optimizationsUsed: number;
    optimizationsLimit: number;
    optimizationsRemaining: number;
  } | null;
};

export type CockpitCredential = {
  supplierHint: string;
  updatedAt: string;
};

export type CockpitChannel = {
  credential: CockpitCredential | null;
  listings: ListingView[];
};

export type CockpitRead<T> = { kind: "ok"; value: T } | { kind: "missing" } | { kind: "down" };

/**
 * H1: lisans ekranının üç kademeli paket seçicisi. Tutar canlı katalog satırından
 * gelir; satır yoksa `live: false` ve ekran tutar basmaz.
 */
export type CommerceLicensePlanOption = {
  unit: "starter" | "growth" | "scale";
  code: "STARTER" | "GROWTH" | "SCALE";
  title: string;
  summary: string;
  amountMinor: number | null;
  live: boolean;
  lines: readonly string[];
  featured: boolean;
};

export function productCounts(products: readonly CockpitProduct[]): {
  draft: number;
  active: number;
  archived: number;
  tezgah: number;
} {
  let draft = 0;
  let active = 0;
  let archived = 0;
  let tezgah = 0;
  for (const product of products) {
    if (product.status === "DRAFT") {
      draft += 1;
    } else if (product.status === "ACTIVE") {
      active += 1;
    } else if (product.status === "ARCHIVED") {
      archived += 1;
    }
    if (product.source === "TEZGAH_PAZARYERI") {
      tezgah += 1;
    }
  }
  return { draft, active, archived, tezgah };
}
