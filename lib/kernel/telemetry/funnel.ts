/**
 * GA4 olayları. Kimlik yoksa veya pencere yoksa no-op. PayTR ve defter bu dosyaya girmez.
 *
 * Huni olayları (`view_item`, `purchase`, …) sorgu dizesi taşımaz: kasa pasaportu `?p=`
 * sırdır. `page_view` kampanya parametresini tutar; pasaport ve oturum anahtarları düşer.
 */

import { readClientCookieConsent } from "@/lib/kernel/telemetry/cookie-consent";
import { ga4CampaignQuery, ga4RoutePath, ga4SafeReferrer } from "@/lib/kernel/telemetry/ga4-privacy";
import { readGaMeasurementId } from "@/lib/kernel/telemetry/measurement-id";

export const GA4_FUNNEL_EVENT = {
  viewItem: "view_item",
  playFreePreview: "play_free_preview",
  beginCheckout: "begin_checkout",
  paytrIframeLoaded: "paytr_iframe_loaded",
  purchase: "purchase",
} as const;

export type Ga4FunnelEventName = (typeof GA4_FUNNEL_EVENT)[keyof typeof GA4_FUNNEL_EVENT];

export type Ga4FunnelItem = {
  itemId?: string | null;
  itemName?: string | null;
  valueMinor?: number | null;
  currency?: string | null;
  lessonKey?: string | null;
  /** Defter veya sipariş kimliği. GA4 aynı `transaction_id`yi ikinci kez saymaz. */
  transactionId?: string | null;
};

const DEDUPE_MS = 1_200;
const recent = new Map<string, number>();

type GtagFn = (...args: unknown[]) => void;

function integerMinor(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  return value;
}

export const publicPageQuery = ga4CampaignQuery;

function transactionId(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const id = value.trim();
  if (!/^[A-Za-z0-9_-]{4,80}$/u.test(id)) {
    return null;
  }
  return id;
}

function allow(key: string): boolean {
  const now = Date.now();
  const prev = recent.get(key);
  if (prev != null && now - prev < DEDUPE_MS) {
    return false;
  }
  recent.set(key, now);
  return true;
}

function eventParams(item: Ga4FunnelItem, ecommerce: boolean): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  const itemId = item.itemId?.trim() ?? "";
  if (itemId) {
    params.item_id = itemId;
  }
  const itemName = item.itemName?.trim() ?? "";
  if (itemName) {
    params.item_name = itemName;
  }
  const currency = item.currency?.trim() ?? "";
  if (currency) {
    params.currency = currency;
  }
  const minor = integerMinor(item.valueMinor);
  if (minor != null) {
    params.value_minor = minor;
    params.value = minor / 100;
  }
  const lessonKey = item.lessonKey?.trim() ?? "";
  if (lessonKey) {
    params.lesson_key = lessonKey;
  }
  const txn = transactionId(item.transactionId);
  if (txn) {
    params.transaction_id = txn;
  }
  if (ecommerce && itemId) {
    const entry: Record<string, unknown> = { item_id: itemId, quantity: 1 };
    if (itemName) {
      entry.item_name = itemName;
    }
    if (minor != null) {
      entry.price = minor / 100;
    }
    params.items = [entry];
  }
  return params;
}

/**
 * Kanonik `gtag('event', name, params)`.
 * Düz `{ event }` nesnesi itilmez; o biçim GTM içindir ve bu üründe GTM yoktur.
 */
export function emitGa4Event(name: string, params: Record<string, unknown>): void {
  if (name === GA4_FUNNEL_EVENT.beginCheckout) return; // Yalnız başarılı sunucu kasası.
  emitWithPageContext(name, params);
}

function emitWithPageContext(
  name: string,
  params: Record<string, unknown>,
  pageView?: { pathname: string; search: string },
): void {
  if (typeof window === "undefined" || !readGaMeasurementId() || readClientCookieConsent() !== "analytics") {
    return;
  }
  const livePath = ga4RoutePath(window.location.pathname);
  const path = pageView ? ga4RoutePath(pageView.pathname) : livePath;
  if (!livePath || !path) return;
  const pagePath = `${path}${pageView ? publicPageQuery(pageView.search) : ""}`;
  const origin = window.location.origin;
  // Boş referrer da açıkça yazılır; GA4'ün ham DOM değerine dönmesine izin verilmez.
  const payload: Record<string, unknown> = {
    ...params,
    page_path: pagePath,
    page_location: `${origin}${pagePath}`,
    page_title: `yetkin.ai · ${path}`,
    page_referrer: ga4SafeReferrer(typeof document === "undefined" ? "" : document.referrer, origin),
  };
  const key = [
    name,
    String(payload.item_id ?? payload.itemId ?? ""),
    String(payload.lesson_key ?? ""),
    String(payload.page_path ?? ""),
    String(payload.transaction_id ?? ""),
  ].join(":");
  if (!allow(key)) {
    return;
  }
  // Ölçüm asla çağıran akışı kırmaz: eklenti/vekil `gtag`ı ezmiş veya
  // `dataLayer`ı dondurmuş olabilir. Hata yutulur, olay düşer.
  try {
    const target = window as Window & { dataLayer?: unknown[]; gtag?: GtagFn };
    if (!Array.isArray(target.dataLayer)) {
      target.dataLayer = [];
    }
    const queue = target.dataLayer;
    if (typeof target.gtag !== "function") {
      target.gtag = function gtag(...args: unknown[]) {
        queue.push(args);
      };
    }
    target.gtag("event", name, payload);
  } catch {
    // ölçüm kapalı; kullanıcı akışı devam eder
  }
}

function emit(name: Ga4FunnelEventName, params: Record<string, unknown>): void {
  emitGa4Event(name, params);
}

export function trackViewItem(item: Ga4FunnelItem): void {
  emit(GA4_FUNNEL_EVENT.viewItem, eventParams(item, true));
}

export function trackPlayFreePreview(item: Ga4FunnelItem): void {
  emit(GA4_FUNNEL_EVENT.playFreePreview, eventParams(item, false));
}

export function trackPaytrIframeLoaded(): void {
  emit(GA4_FUNNEL_EVENT.paytrIframeLoaded, {});
}

export function trackPurchase(item: Ga4FunnelItem = {}): void {
  emit(GA4_FUNNEL_EVENT.purchase, eventParams(item, true));
}

/** App Router geçişi; gizli rotalarda ilk belge dahil hiçbir olay çıkmaz. */
export function trackPageView(pathname: string, search = ""): void {
  emitWithPageContext("page_view", {}, { pathname, search });
}
