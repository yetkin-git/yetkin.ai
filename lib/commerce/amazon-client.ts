/**
 * Amazon Selling Partner API, EU yüzeyi, Türkiye pazaryeri.
 * Ekim 2023 sonrası çağrı LWA erişim jetonu ile gider. AWS imzası istenmez.
 * Erişim jetonu saklanmaz. Fiyat verilmediyse fiyat alanı yazılmaz.
 */

import { AMAZON_TR_MARKETPLACE_ID, type AmazonCredentialFields } from "@/lib/commerce/channel-credentials";
import type {
  ConnectionVerifyResult,
  SetupOrderSample,
} from "@/lib/commerce/marketplace-types";

export { AMAZON_TR_MARKETPLACE_ID };

export const AMAZON_SP_API_BASE = "https://sellingpartnerapi-eu.amazon.com";

export const AMAZON_LWA_TOKEN_URL = "https://api.amazon.com/auth/o2/token";

export const AMAZON_ORDER_PAGE_SIZE = 100;

export const AMAZON_ORDER_MAX_PAGES = 20;

export const AMAZON_ORDER_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

/** Kısmi stok/fiyat yamasının SP-API şablonu. Katalog türü değildir; red ilanı FAILED bırakır. */
export const AMAZON_PARTIAL_PRODUCT_TYPE = "PRODUCT";

const SALE_STATUSES = new Set(["unshipped", "partiallyshipped", "shipped", "invoiceunconfirmed"]);

export class AmazonRemoteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AmazonRemoteError";
  }
}

export type AmazonFetch = (url: string, init: RequestInit) => Promise<Response>;

export type AmazonBroadcast = {
  sellerId: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  marketplaceId: string;
};

export type AmazonOrder = {
  amazonOrderId: string;
  status: string | null;
  marketplaceId: string | null;
  currencyCode: string | null;
};

export type AmazonOrderPage = {
  orders: AmazonOrder[];
  nextToken: string | null;
};

export type AmazonOrderItem = {
  orderItemId: string;
  sellerSku: string;
  quantity: number;
};

export function formatAmazonBroadcast(fields: AmazonCredentialFields): string {
  return JSON.stringify({
    channel: "AMAZON",
    sellerId: fields.sellerId,
    clientId: fields.clientId,
    clientSecret: fields.clientSecret,
    refreshToken: fields.refreshToken,
    marketplaceId: fields.marketplaceId,
  });
}

export function parseAmazonBroadcast(raw: string): AmazonBroadcast | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const row = value as Record<string, unknown>;
    if (row.channel !== "AMAZON") {
      return null;
    }
    if (
      typeof row.sellerId !== "string" ||
      typeof row.clientId !== "string" ||
      typeof row.clientSecret !== "string" ||
      typeof row.refreshToken !== "string"
    ) {
      return null;
    }
    if (row.sellerId.length < 10 || row.clientId.length < 16 || row.refreshToken.length < 20) {
      return null;
    }
    const marketplaceId = typeof row.marketplaceId === "string" ? row.marketplaceId : AMAZON_TR_MARKETPLACE_ID;
    if (marketplaceId !== AMAZON_TR_MARKETPLACE_ID) {
      return null;
    }
    return {
      sellerId: row.sellerId,
      clientId: row.clientId,
      clientSecret: row.clientSecret,
      refreshToken: row.refreshToken,
      marketplaceId,
    };
  } catch {
    return null;
  }
}

export function amazonOrderWindow(now: Date): { lastUpdatedAfter: string } {
  return { lastUpdatedAfter: new Date(now.getTime() - AMAZON_ORDER_WINDOW_MS).toISOString() };
}

export function amazonPushQuantity(onHandQty: number, safetyBuffer: number): number {
  const sellable = Math.max(0, onHandQty - safetyBuffer);
  if (!Number.isSafeInteger(sellable)) {
    throw new AmazonRemoteError("Amazon stok üst limiti aşıldı.");
  }
  return sellable;
}

export function amazonAmountToTry(amountMinor: number): number {
  return Number((amountMinor / 100).toFixed(2));
}

export function amazonHeaders(accessToken: string): Headers {
  return new Headers({
    "x-amz-access-token": accessToken,
    accept: "application/json",
    "content-type": "application/json",
    "user-agent": "Yetkin/1.0 (Language=TypeScript)",
  });
}

export function amazonListingPatches(input: {
  marketplaceId: string;
  quantity: number;
  salePrice?: number;
}): Array<Record<string, unknown>> {
  const patches: Array<Record<string, unknown>> = [
    {
      op: "replace",
      path: "/attributes/fulfillment_availability",
      value: [{ fulfillment_channel_code: "DEFAULT", quantity: input.quantity }],
    },
  ];
  if (typeof input.salePrice === "number") {
    patches.push({
      op: "replace",
      path: "/attributes/purchasable_offer",
      value: [
        {
          marketplace_id: input.marketplaceId,
          currency: "TRY",
          our_price: [{ schedule: [{ value_with_tax: input.salePrice }] }],
        },
      ],
    });
  }
  return patches;
}

export function amazonListingsFeedDocument(input: {
  sellerId: string;
  marketplaceId: string;
  sku: string;
  quantity: number;
  salePrice?: number;
}): Record<string, unknown> {
  return {
    header: {
      sellerId: input.sellerId,
      version: "2.0",
      issueLocale: "tr_TR",
    },
    messages: [
      {
        messageId: 1,
        sku: input.sku,
        operationType: "PATCH",
        productType: AMAZON_PARTIAL_PRODUCT_TYPE,
        patches: amazonListingPatches(input),
      },
    ],
  };
}

function readText(value: unknown, max: number): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  if (text.length < 1 || text.length > max || /[\u0000-\u001f\u007f]/.test(text)) {
    return null;
  }
  return text;
}

function amazonTokenError(status: number, payload: unknown): string {
  const code =
    payload != null && typeof payload === "object" && typeof (payload as { error?: unknown }).error === "string"
      ? (payload as { error: string }).error
      : "";
  if (code === "invalid_grant") {
    return "Amazon Refresh Token geçersiz.";
  }
  if (code === "invalid_client" || status === 401) {
    return "Amazon Client ID veya Client Secret geçersiz.";
  }
  return "Amazon kimliği doğrulanamadı.";
}

async function requestAmazonAccessToken(input: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  fetchImpl?: AmazonFetch;
  tokenUrl?: string;
}): Promise<{ ok: true; accessToken: string } | { ok: false; error: string }> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: input.refreshToken,
    client_id: input.clientId,
    client_secret: input.clientSecret,
  });
  try {
    const response = await fetchImpl(input.tokenUrl ?? AMAZON_LWA_TOKEN_URL, {
      method: "POST",
      headers: new Headers({
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
        accept: "application/json",
      }),
      body,
      signal: AbortSignal.timeout(8_000),
    });
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      return { ok: false, error: amazonTokenError(response.status, json) };
    }
    const accessToken =
      json != null && typeof json === "object" && typeof (json as { access_token?: unknown }).access_token === "string"
        ? (json as { access_token: string }).access_token
        : "";
    if (!accessToken) {
      return { ok: false, error: "Amazon erişim jetonu alınamadı." };
    }
    return { ok: true, accessToken };
  } catch {
    return { ok: false, error: "Amazon bağlantısı kurulamadı." };
  }
}

export async function exchangeAmazonAccessToken(input: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  fetchImpl?: AmazonFetch;
  tokenUrl?: string;
}): Promise<string> {
  const result = await requestAmazonAccessToken(input);
  if (!result.ok) {
    throw new AmazonRemoteError(result.error);
  }
  return result.accessToken;
}

function readParticipations(payload: unknown): Array<{ id: string; participating: boolean }> {
  const root = payload != null && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  const list = Array.isArray(payload) ? payload : root && Array.isArray(root.payload) ? root.payload : null;
  if (!list) {
    return [];
  }
  const rows: Array<{ id: string; participating: boolean }> = [];
  for (const item of list) {
    if (item == null || typeof item !== "object") {
      continue;
    }
    const row = item as Record<string, unknown>;
    const marketplace = row.marketplace;
    const id =
      marketplace != null && typeof marketplace === "object" && typeof (marketplace as { id?: unknown }).id === "string"
        ? (marketplace as { id: string }).id
        : typeof row.marketplaceId === "string"
          ? row.marketplaceId
          : "";
    if (!id) {
      continue;
    }
    const participation = row.participation;
    const participating =
      participation != null && typeof participation === "object"
        ? (participation as { isParticipating?: unknown }).isParticipating === true
        : row.isParticipating === true;
    rows.push({ id, participating });
  }
  return rows;
}

/**
 * Önizleme sipariş çekimi. Doğrulama zaten LWA jetonu aldı; ikinci GET
 * yalnızca son 14 günün ilk 5 siparişini allowlist özetine çevirir.
 * Örnek hatası doğrulamayı düşürmez — boş liste döner.
 */
async function fetchAmazonOrderPreview(input: {
  accessToken: string;
  marketplaceId: string;
  fetchImpl?: AmazonFetch;
  baseUrl?: string;
}): Promise<SetupOrderSample[]> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? AMAZON_SP_API_BASE).replace(/\/$/, "");
  const query = new URLSearchParams({
    MarketplaceIds: input.marketplaceId,
    LastUpdatedAfter: amazonOrderWindow(new Date()).lastUpdatedAfter,
    MaxResultsPerPage: "5",
  });
  try {
    const response = await fetchImpl(`${base}/orders/v0/orders?${query.toString()}`, {
      method: "GET",
      headers: amazonHeaders(input.accessToken),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      return [];
    }
    const json: unknown = await response.json().catch(() => null);
    return readAmazonOrderPage(json)
      .orders.slice(0, 3)
      .map((order) => ({
        orderNumber: order.amazonOrderId,
        status: order.status,
        placedAt: null,
      }));
  } catch {
    return [];
  }
}

export async function verifyAmazonConnection(input: {
  sellerId: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  marketplaceId?: string;
  fetchImpl?: AmazonFetch;
  tokenUrl?: string;
  baseUrl?: string;
  /** true ise doğrulama sonrası son siparişlerden en fazla 3 özet çıkarılır. */
  preview?: boolean;
}): Promise<ConnectionVerifyResult> {
  const marketplaceId = input.marketplaceId ?? AMAZON_TR_MARKETPLACE_ID;
  if (!input.sellerId.trim()) {
    return { ok: false, error: "Amazon satıcı ID'si 10–16 haneli büyük harf ve rakam olmalıdır." };
  }
  if (marketplaceId !== AMAZON_TR_MARKETPLACE_ID) {
    return { ok: false, error: "Amazon pazaryeri Türkiye olmalıdır." };
  }
  const token = await requestAmazonAccessToken(input);
  if (!token.ok) {
    return token;
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? AMAZON_SP_API_BASE).replace(/\/$/, "");
  try {
    const response = await fetchImpl(`${base}/sellers/v1/marketplaceParticipations`, {
      method: "GET",
      headers: amazonHeaders(token.accessToken),
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, error: "Amazon satıcı API'si bu jetonu reddetti." };
    }
    if (!response.ok) {
      return { ok: false, error: "Amazon bağlantısı doğrulanamadı." };
    }
    const json: unknown = await response.json().catch(() => null);
    const rows = readParticipations(json);
    if (rows.length === 0) {
      return { ok: false, error: "Amazon satıcı yanıtı okunamadı." };
    }
    const turkey = rows.some((row) => row.id === AMAZON_TR_MARKETPLACE_ID && row.participating);
    if (!turkey) {
      return { ok: false, error: "Bu satıcı Türkiye pazarında yetkili görünmüyor." };
    }
    if (!input.preview) {
      return { ok: true };
    }
    const sampleOrders = await fetchAmazonOrderPreview({
      accessToken: token.accessToken,
      marketplaceId,
      fetchImpl,
      baseUrl: input.baseUrl,
    });
    return sampleOrders.length > 0 ? { ok: true, samples: { sampleOrders } } : { ok: true };
  } catch {
    return { ok: false, error: "Amazon bağlantısı kurulamadı." };
  }
}

function assertSku(sku: string): void {
  if (!sku.trim() || sku.length > 40 || /[\u0000-\u001f\u007f]/.test(sku)) {
    throw new AmazonRemoteError("Amazon SKU geçersiz.");
  }
}

export async function patchAmazonListingItem(input: {
  accessToken: string;
  sellerId: string;
  marketplaceId: string;
  sku: string;
  quantity: number;
  salePrice?: number;
  fetchImpl?: AmazonFetch;
  baseUrl?: string;
}): Promise<void> {
  assertSku(input.sku);
  if (!Number.isInteger(input.quantity) || input.quantity < 0) {
    throw new AmazonRemoteError("Amazon stok adedi geçersiz.");
  }
  if (typeof input.salePrice === "number" && (!Number.isFinite(input.salePrice) || input.salePrice < 0)) {
    throw new AmazonRemoteError("Amazon fiyatı geçersiz.");
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? AMAZON_SP_API_BASE).replace(/\/$/, "");
  const query = new URLSearchParams({ marketplaceIds: input.marketplaceId });
  const response = await fetchImpl(
    `${base}/listings/2021-08-01/items/${encodeURIComponent(input.sellerId)}/${encodeURIComponent(input.sku)}?${query.toString()}`,
    {
      method: "PATCH",
      headers: amazonHeaders(input.accessToken),
      body: JSON.stringify({
        productType: AMAZON_PARTIAL_PRODUCT_TYPE,
        patches: amazonListingPatches(input),
      }),
      signal: AbortSignal.timeout(8_000),
    },
  );
  if (!response.ok) {
    throw new AmazonRemoteError(`Amazon stok itme ${response.status}`);
  }
}

function readFeedCreated(payload: unknown): { feedDocumentId: string; url: string } | null {
  if (payload == null || typeof payload !== "object") {
    return null;
  }
  const row = payload as Record<string, unknown>;
  const feedDocumentId = readText(row.feedDocumentId, 128);
  const url = readText(row.url, 2000);
  if (!feedDocumentId || !url || !/^https:\/\//.test(url)) {
    return null;
  }
  return { feedDocumentId, url };
}

/**
 * JSON_LISTINGS_FEED. Kuyruk tek SKU için Listings Items kullanır;
 * bu yol aynı yamayı toplu belge olarak taşır ve ikinci kez stok yazmaz.
 */
export async function submitAmazonListingsFeed(input: {
  accessToken: string;
  sellerId: string;
  marketplaceId: string;
  sku: string;
  quantity: number;
  salePrice?: number;
  fetchImpl?: AmazonFetch;
  baseUrl?: string;
}): Promise<void> {
  assertSku(input.sku);
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? AMAZON_SP_API_BASE).replace(/\/$/, "");
  const created = await fetchImpl(`${base}/feeds/2021-06-30/documents`, {
    method: "POST",
    headers: amazonHeaders(input.accessToken),
    body: JSON.stringify({ contentType: "application/json; charset=UTF-8" }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!created.ok) {
    throw new AmazonRemoteError(`Amazon feed belgesi ${created.status}`);
  }
  const createdJson: unknown = await created.json().catch(() => null);
  const document = readFeedCreated(createdJson);
  if (!document) {
    throw new AmazonRemoteError("Amazon feed belgesi adresi yok.");
  }
  const uploaded = await fetchImpl(document.url, {
    method: "PUT",
    headers: new Headers({ "content-type": "application/json; charset=UTF-8" }),
    body: JSON.stringify(amazonListingsFeedDocument(input)),
    signal: AbortSignal.timeout(8_000),
  });
  if (!uploaded.ok) {
    throw new AmazonRemoteError(`Amazon feed yükleme ${uploaded.status}`);
  }
  const feed = await fetchImpl(`${base}/feeds/2021-06-30/feeds`, {
    method: "POST",
    headers: amazonHeaders(input.accessToken),
    body: JSON.stringify({
      feedType: "JSON_LISTINGS_FEED",
      marketplaceIds: [input.marketplaceId],
      inputFeedDocumentId: document.feedDocumentId,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!feed.ok) {
    throw new AmazonRemoteError(`Amazon feed ${feed.status}`);
  }
}

function readOrder(value: unknown): AmazonOrder | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const amazonOrderId = readText(row.AmazonOrderId, 40);
  if (!amazonOrderId) {
    return null;
  }
  const total = row.OrderTotal;
  const currencyCode =
    total != null && typeof total === "object" ? readText((total as { CurrencyCode?: unknown }).CurrencyCode, 3) : null;
  return {
    amazonOrderId,
    status: readText(row.OrderStatus, 40),
    marketplaceId: readText(row.MarketplaceId, 20),
    currencyCode,
  };
}

export function readAmazonOrderPage(payload: unknown): AmazonOrderPage {
  const root = payload != null && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  const body = root && root.payload != null && typeof root.payload === "object" ? (root.payload as Record<string, unknown>) : root;
  const orders = body && Array.isArray(body.Orders) ? body.Orders : [];
  const nextToken = body ? readText(body.NextToken, 4000) : null;
  return {
    orders: orders.flatMap((item) => {
      const parsed = readOrder(item);
      return parsed ? [parsed] : [];
    }),
    nextToken,
  };
}

function readItem(value: unknown): AmazonOrderItem | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const orderItemId = readText(row.OrderItemId, 64);
  const sellerSku = readText(row.SellerSKU, 40);
  const quantity = row.QuantityOrdered;
  if (!orderItemId || !sellerSku || typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) {
    return null;
  }
  return { orderItemId, sellerSku, quantity };
}

export function readAmazonOrderItems(payload: unknown): { items: AmazonOrderItem[]; nextToken: string | null } {
  const root = payload != null && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  const body = root && root.payload != null && typeof root.payload === "object" ? (root.payload as Record<string, unknown>) : root;
  const items = body && Array.isArray(body.OrderItems) ? body.OrderItems : [];
  return {
    items: items.flatMap((item) => {
      const parsed = readItem(item);
      return parsed ? [parsed] : [];
    }),
    nextToken: body ? readText(body.NextToken, 4000) : null,
  };
}

export function amazonOrderConsumesStock(order: Pick<AmazonOrder, "status">): boolean {
  if (!order.status) {
    return false;
  }
  return SALE_STATUSES.has(order.status.toLowerCase());
}

export async function pullAmazonOrderPage(input: {
  accessToken: string;
  marketplaceId: string;
  lastUpdatedAfter: string;
  nextToken?: string | null;
  fetchImpl?: AmazonFetch;
  baseUrl?: string;
}): Promise<AmazonOrderPage> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? AMAZON_SP_API_BASE).replace(/\/$/, "");
  const query = input.nextToken
    ? new URLSearchParams({ MarketplaceIds: input.marketplaceId, NextToken: input.nextToken })
    : new URLSearchParams({
        MarketplaceIds: input.marketplaceId,
        LastUpdatedAfter: input.lastUpdatedAfter,
        MaxResultsPerPage: String(AMAZON_ORDER_PAGE_SIZE),
      });
  const response = await fetchImpl(`${base}/orders/v0/orders?${query.toString()}`, {
    method: "GET",
    headers: amazonHeaders(input.accessToken),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    throw new AmazonRemoteError(`Amazon sipariş çekme ${response.status}`);
  }
  const json: unknown = await response.json().catch(() => null);
  return readAmazonOrderPage(json);
}

export async function pullAmazonOrderItems(input: {
  accessToken: string;
  amazonOrderId: string;
  fetchImpl?: AmazonFetch;
  baseUrl?: string;
}): Promise<AmazonOrderItem[]> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? AMAZON_SP_API_BASE).replace(/\/$/, "");
  const items: AmazonOrderItem[] = [];
  let nextToken: string | null = null;
  let pages = 0;
  for (;;) {
    const query = nextToken ? `?${new URLSearchParams({ NextToken: nextToken }).toString()}` : "";
    const response = await fetchImpl(
      `${base}/orders/v0/orders/${encodeURIComponent(input.amazonOrderId)}/orderItems${query}`,
      {
        method: "GET",
        headers: amazonHeaders(input.accessToken),
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!response.ok) {
      throw new AmazonRemoteError(`Amazon sipariş kalemi ${response.status}`);
    }
    const json: unknown = await response.json().catch(() => null);
    const page = readAmazonOrderItems(json);
    items.push(...page.items);
    if (!page.nextToken) {
      return items;
    }
    nextToken = page.nextToken;
    pages += 1;
    if (pages >= AMAZON_ORDER_MAX_PAGES) {
      throw new AmazonRemoteError("Amazon sipariş kalemi sayfa üst limitinde.");
    }
  }
}
