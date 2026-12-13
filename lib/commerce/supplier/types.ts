/**
 * Tedarik köprüsü DTO ve enum sabitleri.
 * Para / escrow / PayTR yok; yalnız katalog + taban kilit + ileti iskeleti.
 */

import type { SupplierTrustScoreView } from "@/lib/commerce/supplier/trust-score";

export type {
  SupplierTrustFreshnessLabel,
  SupplierTrustScoreView,
  SupplierTrustTier,
} from "@/lib/commerce/supplier/trust-score";

export const SUPPLIER_FEED_FORMATS = ["XML", "CSV", "MANUAL"] as const;
export type SupplierFeedFormat = (typeof SUPPLIER_FEED_FORMATS)[number];

export const SUPPLIER_LINK_STATUSES = ["PENDING", "ACTIVE", "PAUSED", "REVOKED"] as const;
export type SupplierLinkStatus = (typeof SUPPLIER_LINK_STATUSES)[number];

export const SUPPLIER_CATALOG_ITEM_STATUSES = ["ACTIVE", "STALE", "REMOVED"] as const;
export type SupplierCatalogItemStatus = (typeof SUPPLIER_CATALOG_ITEM_STATUSES)[number];

export const SUPPLIER_ORDER_FORWARD_STATUSES = ["QUEUED", "SENT", "ACKED", "FAILED"] as const;
export type SupplierOrderForwardStatus = (typeof SUPPLIER_ORDER_FORWARD_STATUSES)[number];

export const SUPPLIER_FORWARD_MODES = ["MANUAL_ONE_CLICK", "AUTO_ON_ORDER"] as const;
export type SupplierForwardMode = (typeof SUPPLIER_FORWARD_MODES)[number];

export type SupplierCatalogAttribute = {
  column: string;
  value: string;
};

/** Feed satırı — parse sonrası, upsert öncesi. */
export type SupplierFeedRow = {
  externalSku: string;
  barcode: string | null;
  title: string;
  description: string;
  category: string;
  attributes: SupplierCatalogAttribute[];
  imageUrls: string[];
  wholesaleMinor: number;
  msrpMinor: number | null;
  availableQty: number;
  desiGrams: number;
  vatBps: number;
};

export type SupplierProfileView = {
  id: string;
  displayName: string;
  contactEmail: string;
  contactPhone: string | null;
  feedUrl: string | null;
  feedFormat: SupplierFeedFormat;
  feedAuthHint: string;
  orderNotifyEmail: string | null;
  orderWebhookUrl: string | null;
  isPublicDirectory: boolean;
  categorySummary: string;
  city: string;
  taxVerified: boolean;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
  trustScore: SupplierTrustScoreView;
};

/** Açık dizin özeti — feedUrl / feedAuthSeal / webhook / ham taxId asla dönmez. */
export type SupplierDirectoryEntryView = {
  id: string;
  displayName: string;
  categorySummary: string;
  city: string;
  feedFormat: SupplierFeedFormat;
  activeItemCount: number;
  lastSyncedAt: string | null;
  trustScore: SupplierTrustScoreView;
};

export type SupplierCatalogItemView = {
  id: string;
  supplierId: string;
  externalSku: string;
  barcode: string | null;
  title: string;
  description: string;
  category: string;
  attributes: SupplierCatalogAttribute[];
  imageUrls: string[];
  wholesaleMinor: number;
  msrpMinor: number | null;
  availableQty: number;
  desiGrams: number;
  vatBps: number;
  status: SupplierCatalogItemStatus;
  contentHash: string;
  lastSeenAt: string;
  updatedAt: string;
};

export type StoreSupplierLinkView = {
  id: string;
  storeId: string;
  supplierId: string;
  catalogItemId: string | null;
  commerceProductId: string | null;
  status: SupplierLinkStatus;
  forwardMode: SupplierForwardMode;
  targetMarginBps: number;
  floorLocked: boolean;
  rewrittenHash: string;
  lastStockSyncAt: string | null;
  createdAt: string;
};

/** GROWTH: 1 aktif tedarikçi / mağaza, 500 aktarım SKU. SCALE: sınırsız. */
export const SUPPLIER_BRIDGE_GROWTH_LINK_LIMIT = 1;
export const SUPPLIER_BRIDGE_GROWTH_IMPORT_SKU_LIMIT = 500;
