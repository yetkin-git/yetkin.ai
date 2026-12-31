import type { OsChannelKind } from "@/lib/commerce/os-rules";

export type OsVariantView = {
  id: string;
  sku: string;
  barcode: string | null;
  amountMinor: number | null;
  onHandQty: number;
  safetyBuffer: number;
  status: "DRAFT" | "ACTIVE" | "PASSIVE";
  /** Satılabilir adet (eldeli − güvenlik payı). */
  sellableQty: number;
  /** Birim maliyet kaydedilmiş mi (kâr motorunun ön koşulu). */
  hasEconomics: boolean;
  /** Kayıtlı birim maliyet. Yoksa null; form bu değeri yükler. */
  costMinor: number | null;
  desiGrams: number | null;
  vatBps: number | null;
  /** Maliyet KDV dahil kaydedildiyse true. */
  costIncludesVat: boolean;
};

export type OsProductView = {
  id: string;
  storeId: string;
  title: string;
  sku: string;
  category: string;
  priceMinor: number;
  approvedStockQty: number;
  criticalStockQty: number;
  critical: boolean;
  highStock: boolean;
  adEligible: boolean;
  variantId: string | null;
  /** Üründeki varyant sayısı. Onaylı stok bu varyantların toplamıdır. */
  variantCount: number;
  /** Tüm varyantlar — kâr motoru maliyet/desi girişi bunları listeler. */
  variants: OsVariantView[];
  pendingDraft: { id: string; quantity: number } | null;
};

export type OsChannelView = {
  kind: OsChannelKind;
  label: string;
  needsKey: boolean;
  /** Kanal henüz açılmadı. Bağlama düğmesi kapalı, sunucu 422 döner. */
  comingSoon: boolean;
  /** PAUSED = acil fren: kimlik saklı, giden itme durur. */
  status: "DISCONNECTED" | "CONNECTED" | "PAUSED" | "ERROR";
  hint: string;
  lastError: string;
  lastSyncedAt: string | null;
  /** `syncStatus=FAILED` ilan sayısı — sessiz senkron hatası rozeti. */
  failedListings: number;
};

export type OsInboxView = {
  id: string;
  kind: "ORDER" | "QUESTION" | "EXPERT_TASK" | "STOCK_ALERT" | "CUSTOMER_QUESTION" | "PRODUCT_REVIEW";
  channelLabel: string;
  title: string;
  body: string;
  priority: number;
  orderStatus: "OPEN" | "CANCELLED" | "RETURNED" | null;
  messageStatus: "OPEN" | "DRAFT" | "ANSWERED" | "PENDING_CREDENTIALS" | null;
  productId: string | null;
  productTitle: string | null;
  replyBody: string;
  replySentAt: string | null;
  createdAt: string;
  canSuggest: boolean;
  canSend: boolean;
  deskStatus: "OPEN" | "IN_PROGRESS" | "DELIVERED" | null;
  deskNote: string;
};

export type OsExportSupport = {
  productCount: number;
  approvedUnits: number;
  pricedStockLabel: string | null;
  lines: OsGrantLine[];
  note: string;
};

export type OsGrantLine = {
  title: string;
  source: string;
  remainingDays: number;
  statusLabel: string;
};

export type OsStoreLink = {
  id: string;
  name: string;
  slug: string;
  /** Mağazanın seçili planı (STARTER / GROWTH / SCALE). */
  planCode: "STARTER" | "GROWTH" | "SCALE";
  planTitle: string;
};

export type EcommerceLicenseBand = {
  /** Açık ve süresi dolmamış mağaza lisansı. */
  active: boolean;
  /** Lisanssız olduğu biliniyorsa pazaryeri «Bağla» kapısı açılır. Okunamadıysa kapı susar. */
  gate: boolean;
  /**
   * Üç kademeli güncel fiyat şeridi.
   * Örnek: `Başlangıç ₺1.490 • Büyüme ₺3.490 • E-Ticaret Kurumsal ₺7.490 / Ay`
   * Eski `commerce / monthly` (₺1.490) satırı kullanılmaz.
   */
  priceLabel: string | null;
  /** Seçili / havuz mağazasının plan adı (Başlangıç, Büyüme, E-Ticaret Kurumsal). */
  activePlanTitle: string | null;
  /** Paket seçimi / lisans ekranı. */
  activateHref: string;
  /** Deneme açıkken "Lisans açık" değil kalan gün basılır. */
  trial: {
    active: boolean;
    daysLeft: number | null;
  };
  /**
   * Deneme kotası sayacı (soru / optimizasyon). Yalnız `trial.active` iken dolu;
   * ücretli lisansa geçince null — kota uygulanmaz.
   */
  trialQuota: {
    questionsUsed: number;
    questionsLimit: number;
    questionsRemaining: number;
    optimizationsUsed: number;
    optimizationsLimit: number;
    optimizationsRemaining: number;
  } | null;
  /** Bu mağaza için ilk ay tanışma fiyatı açılabilir mi. */
  trialEligible: boolean;
  /** Tanışma fiyatı kapalıysa gerekçe: VKN/TCKN eksik, hak tüketilmiş, açık pencere, koltuk dolu. */
  trialBlockedReason: "no_key" | "consumed" | "held" | "open_seat" | "unknown" | null;
};

export type OsChannelEconomicsView = {
  commissionBps: number;
  cargoMinorPerOrder: number;
  returnRateBps: number;
  adCostMinorPerOrder: number;
};

export type OsCockpitView = {
  products: OsProductView[];
  channels: OsChannelView[];
  inbox: OsInboxView[];
  stores: OsStoreLink[];
  /** Kokpitin öznesi. `?magaza=` ile seçilir. */
  selectedStoreId: string | null;
  grants: { ok: true; lines: OsGrantLine[] } | { ok: false; message: string };
  exportSupport: OsExportSupport;
  /** Sunucu kampanya simülasyonunun Trendyol kanal girdileri. */
  trendyolEconomics: OsChannelEconomicsView;
};
