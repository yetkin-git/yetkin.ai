import type { AmountMinor } from "@/lib/kernel/money/amount-minor";
import type { CurrencyCode } from "@/lib/kernel/money/currency";

export type PriceCatalogUnitType = "MINOR" | "BPS";

/**
 * Faz 3 / tedavi §1 — kamu fiyat yüzeylerinin ortak veri-cache etiketi.
 * `loadPublicPricingVitrine` ve `loadKurumsalOfferPrices` `unstable_cache`
 * kayıtlarını bu etiketle işaretler; Super Admin katalog PATCH'i
 * (`app/api/(kernel)/admin/catalog`) `revalidateTag` ile anında düşürür.
 * TTL yedek süredir: etikete ulaşmayan yazımlar (ops script) en geç TTL'de tazelenir.
 */
export const PRICING_VITRINE_CACHE_TAG = "pricing-vitrine";

export type PriceCatalogEntrySnapshot = {
  id: string;
  moduleKey: string;
  unitKey: string;
  unitType: PriceCatalogUnitType;
  amountMinor: AmountMinor;
  currencyCode: CurrencyCode;
  isActive: boolean;
  minMinor: AmountMinor | null;
  maxMinor: AmountMinor | null;
};

export type PriceCatalogEntryKey = {
  moduleKey: string;
  unitKey: string;
};

export type PriceCatalogStore = {
  findActiveEntry(moduleKey: string, unitKey: string): Promise<PriceCatalogEntrySnapshot | null>;
  /** Tek SELECT — katalog vitrini N+1 `findActiveEntry` açmaz. */
  listActiveEntries(
    moduleKey: string,
    unitKeys?: readonly string[],
  ): Promise<PriceCatalogEntrySnapshot[]>;
  /** Farklı modüllerden istenen aktif satırları tek SELECT'te döndürür. */
  listActiveEntriesByKeys(
    keys: readonly PriceCatalogEntryKey[],
  ): Promise<PriceCatalogEntrySnapshot[]>;
};
