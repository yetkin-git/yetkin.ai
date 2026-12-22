/** N11 REST kapısı. Kimlik `appkey` / `appsecret` başlığındadır. Fiyat yoksa fiyat uydurulmaz. */

import type { N11CredentialFields } from "@/lib/commerce/channel-credentials";
import type {
  ConnectionVerifyResult,
  SetupListingSample,
} from "@/lib/commerce/marketplace-types";

export const N11_API_BASE = "https://api.n11.com";

export const N11_INTEGRATOR = "Yetkin";

export const N11_PRODUCT_QUERY_PATH = "/ms/product-query";

export const N11_PRICE_STOCK_PATH = "/ms/product/tasks/price-stock-update";

export const N11_ORDERS_PATH = "/rest/delivery/v1/shipmentPackages";

export const N11_STOCK_URL = `${N11_API_BASE}${N11_PRICE_STOCK_PATH}`;

export const N11_REPLY_URL = `${N11_API_BASE}/ms/product/questions/answer`;

export const N11_ORDER_PAGE_SIZE = 100;

export const N11_ORDER_MAX_PAGES = 20;

export const N11_ORDER_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

const SALE_STATUSES = new Set(["created", "picking", "shipped", "delivered", "invoiced"]);

export class N11RemoteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "N11RemoteError";
  }
}

export type N11Fetch = (url: string, init: RequestInit) => Promise<Response>;

export type N11Broadcast = {
  appKey: string;
  appSecret: string;
  storeId: string;
};

export type N11OrderLine = {
  lineId: string;
  stockCode: string;
  quantity: number;
  status: string | null;
};

export type N11OrderPackage = {
  packageId: string;
  orderNumber: string;
  status: string | null;
  currencyCode: string | null;
  lines: N11OrderLine[];
};

export function formatN11Broadcast(fields: N11CredentialFields): string {
  return JSON.stringify({
    channel: "N11",
    appKey: fields.appKey,
    appSecret: fields.appSecret,
    storeId: fields.storeId ?? "",
  });
}

export function parseN11Broadcast(raw: string): N11Broadcast | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const row = value as Record<string, unknown>;
    if (row.channel !== "N11" || typeof row.appKey !== "string" || typeof row.appSecret !== "string") {
      return null;
    }
    if (row.appKey.length < 4 || row.appSecret.length < 4) {
      return null;
    }
    const storeId = typeof row.storeId === "string" ? row.storeId : "";
    return { appKey: row.appKey, appSecret: row.appSecret, storeId };
  } catch {
    return null;
  }
}

export function n11Headers(appKey: string, appSecret: string): Headers {
  return new Headers({
    appkey: appKey,
    appsecret: appSecret,
    accept: "application/json",
    "content-type": "application/json",
  });
}

export function n11OrderWindow(now: Date): { startDate: number; endDate: number } {
  const endDate = now.getTime();
  return { startDate: endDate - N11_ORDER_WINDOW_MS, endDate };
}

export function n11PushQuantity(onHandQty: number, safetyBuffer: number): number {
  const sellable = Math.max(0, onHandQty - safetyBuffer);
  if (!Number.isSafeInteger(sellable)) {
    throw new N11RemoteError("N11 stok üst limiti aşıldı.");
  }
  return sellable;
}

export function n11AmountToTry(amountMinor: number): number {
  return Number((amountMinor / 100).toFixed(2));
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

function readId(value: unknown, max: number): string | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    const text = String(value);
    return text.length <= max ? text : null;
  }
  return readText(value, max);
}

function readLine(value: unknown): N11OrderLine | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const lineId = readId(row.orderLineId ?? row.lineId ?? row.id, 64);
  const stockCode = readText(row.stockCode, 40) ?? readText(row.barcode, 40);
  const quantity = row.quantity;
  if (!lineId || !stockCode || typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) {
    return null;
  }
  return {
    lineId,
    stockCode,
    quantity,
    status: readText(row.orderItemLineItemStatusName ?? row.status, 40),
  };
}

function readPackage(value: unknown): N11OrderPackage | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const packageId = readId(row.id ?? row.shipmentPackageId ?? row.packageId, 64);
  if (!packageId) {
    return null;
  }
  const rawLines = row.lines ?? row.orderItemList ?? row.items;
  if (!Array.isArray(rawLines)) {
    return null;
  }
  return {
    packageId,
    orderNumber: readId(row.orderNumber, 64) ?? packageId,
    status: readText(row.shipmentPackageStatus ?? row.status, 40),
    currencyCode: readText(row.currencyType ?? row.currencyCode ?? row.currency, 3),
    lines: rawLines.flatMap((line) => {
      const parsed = readLine(line);
      return parsed ? [parsed] : [];
    }),
  };
}

/** Eksik satır düşer. Eksik alan için sipariş uydurulmaz. */
export function readN11OrderPackages(payload: unknown): N11OrderPackage[] {
  if (Array.isArray(payload)) {
    return payload.flatMap((item) => {
      const parsed = readPackage(item);
      return parsed ? [parsed] : [];
    });
  }
  if (payload != null && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    for (const key of ["content", "shipmentPackages", "data"] as const) {
      if (Array.isArray(record[key])) {
        return (record[key] as unknown[]).flatMap((item) => {
          const parsed = readPackage(item);
          return parsed ? [parsed] : [];
        });
      }
    }
  }
  const single = readPackage(payload);
  return single ? [single] : [];
}

export function n11PackageConsumesStock(pkg: Pick<N11OrderPackage, "status">): boolean {
  if (!pkg.status) {
    return false;
  }
  return SALE_STATUSES.has(pkg.status.toLowerCase());
}

export function n11LineConsumesStock(line: N11OrderLine): boolean {
  if (!line.status) {
    return true;
  }
  return SALE_STATUSES.has(line.status.toLowerCase());
}

function assertStockCode(stockCode: string): void {
  if (!stockCode.trim() || stockCode.length > 40 || /[\u0000-\u001f\u007f]/.test(stockCode)) {
    throw new N11RemoteError("N11 stok kodu geçersiz.");
  }
}

function productSampleRow(value: unknown): SetupListingSample | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const name =
    readText(row.title, 200) ??
    readText(row.name, 200) ??
    readText(row.productName, 200) ??
    readText(row.productTitle, 200);
  const barcode =
    readText(row.stockCode, 40) ?? readText(row.barcode, 40) ?? readText(row.sku, 40);
  const rawPrice = row.salePrice ?? row.price ?? row.listPrice;
  const priceMinor =
    typeof rawPrice === "number" && Number.isFinite(rawPrice) && rawPrice >= 0
      ? Math.round(rawPrice * 100)
      : null;
  const rawStock = row.quantity ?? row.stock ?? row.inventory;
  const stock =
    typeof rawStock === "number" && Number.isInteger(rawStock) && rawStock >= 0 ? rawStock : null;
  if (!name && !barcode) {
    return null;
  }
  return { name, barcode, priceMinor, stock };
}

/**
 * product-query yanıtından allowlist ürün özeti. Bilinmeyen alan düşer;
 * sır/token hiçbir zaman örneğe girmez. En fazla 5 satır döner.
 */
export function readN11ProductSamples(payload: unknown): SetupListingSample[] {
  const candidates: unknown[] = [];
  const collect = (value: unknown, depth: number) => {
    if (depth > 2 || value == null || typeof value !== "object") {
      return;
    }
    const record = value as Record<string, unknown>;
    for (const key of ["products", "items", "content", "data", "result"] as const) {
      const inner = record[key];
      if (Array.isArray(inner)) {
        candidates.push(...inner);
      } else if (inner != null && typeof inner === "object") {
        collect(inner, depth + 1);
      }
    }
  };
  collect(payload, 0);
  if (Array.isArray(payload)) {
    candidates.push(...payload);
  }
  const seen = new Set<string>();
  const samples: SetupListingSample[] = [];
  for (const item of candidates) {
    const parsed = productSampleRow(item);
    if (!parsed) {
      continue;
    }
    const key = `${parsed.barcode ?? ""}|${parsed.name ?? ""}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    samples.push(parsed);
    if (samples.length >= 5) {
      break;
    }
  }
  return samples;
}

export async function verifyN11Connection(input: {
  appKey: string;
  appSecret: string;
  fetchImpl?: N11Fetch;
  baseUrl?: string;
  /** true ise doğrulama sonrası aynı yanıttan en fazla 5 ürün özeti çıkarılır. */
  preview?: boolean;
}): Promise<ConnectionVerifyResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? N11_API_BASE).replace(/\/$/, "");
  const query = new URLSearchParams({ page: "0", size: input.preview ? "5" : "1" });
  try {
    const response = await fetchImpl(`${base}${N11_PRODUCT_QUERY_PATH}?${query.toString()}`, {
      method: "GET",
      headers: n11Headers(input.appKey, input.appSecret),
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, error: "N11 API anahtarı veya sırrı geçersiz." };
    }
    if (!response.ok) {
      return { ok: false, error: "N11 bağlantısı doğrulanamadı." };
    }
    if (!input.preview) {
      return { ok: true };
    }
    const json: unknown = await response.json().catch(() => null);
    const sampleListings = readN11ProductSamples(json);
    return sampleListings.length > 0 ? { ok: true, samples: { sampleListings } } : { ok: true };
  } catch {
    return { ok: false, error: "N11 bağlantısı kurulamadı." };
  }
}

export async function pushN11PriceAndStock(input: {
  appKey: string;
  appSecret: string;
  stockCode: string;
  quantity: number;
  salePrice?: number;
  listPrice?: number;
  fetchImpl?: N11Fetch;
  baseUrl?: string;
}): Promise<void> {
  assertStockCode(input.stockCode);
  if (!Number.isInteger(input.quantity) || input.quantity < 0) {
    throw new N11RemoteError("N11 stok adedi geçersiz.");
  }
  const sku: Record<string, unknown> = {
    stockCode: input.stockCode,
    quantity: input.quantity,
  };
  if (typeof input.salePrice === "number") {
    if (!Number.isFinite(input.salePrice) || input.salePrice < 0) {
      throw new N11RemoteError("N11 fiyatı geçersiz.");
    }
    const listPrice = input.listPrice ?? input.salePrice;
    if (!Number.isFinite(listPrice) || listPrice < 0) {
      throw new N11RemoteError("N11 fiyatı geçersiz.");
    }
    sku.salePrice = input.salePrice;
    sku.listPrice = listPrice;
    sku.currencyType = "TL";
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? N11_API_BASE).replace(/\/$/, "");
  const response = await fetchImpl(`${base}${N11_PRICE_STOCK_PATH}`, {
    method: "POST",
    headers: n11Headers(input.appKey, input.appSecret),
    body: JSON.stringify({
      payload: {
        integrator: N11_INTEGRATOR,
        skus: [sku],
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    throw new N11RemoteError(`N11 stok itme ${response.status}`);
  }
}

export async function pullN11OrderPage(input: {
  appKey: string;
  appSecret: string;
  startDate: number;
  endDate: number;
  page: number;
  fetchImpl?: N11Fetch;
  baseUrl?: string;
}): Promise<N11OrderPackage[]> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const base = (input.baseUrl ?? N11_API_BASE).replace(/\/$/, "");
  const query = new URLSearchParams({
    startDate: String(input.startDate),
    endDate: String(input.endDate),
    page: String(input.page),
    size: String(N11_ORDER_PAGE_SIZE),
    orderByDirection: "ASC",
  });
  const response = await fetchImpl(`${base}${N11_ORDERS_PATH}?${query.toString()}`, {
    method: "GET",
    headers: n11Headers(input.appKey, input.appSecret),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    throw new N11RemoteError(`N11 sipariş çekme ${response.status}`);
  }
  const json: unknown = await response.json().catch(() => null);
  return readN11OrderPackages(json);
}
