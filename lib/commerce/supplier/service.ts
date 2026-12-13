/**
 * Tedarik köprüsü servisleri — sahiplik + plan kapısı.
 * Yetkin ödemeye aracılık etmez; platform kasasına yazma yoktur.
 */

import "server-only";

import { randomUUID } from "node:crypto";
import { parseSupplierCsvFeed } from "@/lib/commerce/supplier/feed-csv";
import { parseSupplierXmlFeed } from "@/lib/commerce/supplier/feed-xml";
import {
  assertSalePriceAboveFloor,
  suggestedSaleFromWholesale,
} from "@/lib/commerce/supplier/floor-lock";
import { upsertSupplierFeedRows } from "@/lib/commerce/supplier/sync";
import {
  SUPPLIER_BRIDGE_GROWTH_IMPORT_SKU_LIMIT,
  SUPPLIER_BRIDGE_GROWTH_LINK_LIMIT,
  SUPPLIER_FORWARD_MODES,
  type SupplierCatalogItemView,
  type SupplierDirectoryEntryView,
  type SupplierFeedFormat,
  type SupplierFeedRow,
  type SupplierForwardMode,
  type SupplierProfileView,
  type StoreSupplierLinkView,
} from "@/lib/commerce/supplier/types";
import { sealSupplierOrderWebhookSecret } from "@/lib/commerce/supplier/forward";
import {
  rewriteSupplierCatalogCopy,
  SUPPLIER_COPY_SIMILARITY_THRESHOLD,
} from "@/lib/commerce/supplier/import-rewrite";
import {
  isSupplierFeedFormat,
  parseCategorySummary,
  parseCity,
  parseContactEmail,
  parseDisplayName,
  parseImportBody,
  parseIsPublicDirectory,
  parseOptionalHttpsUrl,
  parseOptionalPhone,
  parseOptionalTaxId,
} from "@/lib/commerce/supplier/validate";
import {
  computeSupplierTrustScore,
  toSupplierTrustScoreView,
  type SupplierTrustForwardSample,
  type SupplierTrustScoreView,
} from "@/lib/commerce/supplier/trust-score";
import { enforcePlanFeature } from "@/lib/commerce/plan-guard";
import {
  assertCommerceFeature,
  normalizeCommercePlan,
  planGateFailure,
  type CommercePlanCode,
} from "@/lib/commerce/plan-gates";
import { createDraftSku, parseSku } from "@/lib/commerce/validate";
import { commerceFail, type CommerceResult } from "@/lib/commerce/types";
import { getPrisma } from "@/lib/kernel/db";

const MISSING = "Kayıt bulunamadı.";
const MISSING_STORE = "Mağaza bulunamadı.";

type TrustMetrics = {
  activeItemCount: number;
  staleItemCount: number;
  forwards: SupplierTrustForwardSample[];
};

async function loadTrustMetrics(supplierIds: string[]): Promise<Map<string, TrustMetrics>> {
  const map = new Map<string, TrustMetrics>();
  for (const id of supplierIds) {
    map.set(id, { activeItemCount: 0, staleItemCount: 0, forwards: [] });
  }
  if (supplierIds.length === 0) {
    return map;
  }
  const prisma = getPrisma();
  const [itemGroups, forwardRows] = await Promise.all([
    prisma.supplierCatalogItem.groupBy({
      by: ["supplierId", "status"],
      where: {
        supplierId: { in: supplierIds },
        status: { in: ["ACTIVE", "STALE"] },
      },
      _count: { _all: true },
    }),
    prisma.supplierOrderForward.findMany({
      where: { supplierId: { in: supplierIds } },
      select: {
        supplierId: true,
        status: true,
        cargoTrackingCode: true,
        sentAt: true,
        ackedAt: true,
      },
    }),
  ]);
  for (const group of itemGroups) {
    const bucket = map.get(group.supplierId);
    if (!bucket) {
      continue;
    }
    if (group.status === "ACTIVE") {
      bucket.activeItemCount = group._count._all;
    } else if (group.status === "STALE") {
      bucket.staleItemCount = group._count._all;
    }
  }
  for (const row of forwardRows) {
    const bucket = map.get(row.supplierId);
    if (!bucket) {
      continue;
    }
    bucket.forwards.push({
      status: row.status,
      cargoTrackingCode: row.cargoTrackingCode,
      sentAt: row.sentAt,
      ackedAt: row.ackedAt,
    });
  }
  return map;
}

function trustScoreFor(
  taxVerified: boolean,
  lastSyncedAt: Date | null,
  metrics: TrustMetrics | undefined,
): SupplierTrustScoreView {
  const safe = metrics ?? { activeItemCount: 0, staleItemCount: 0, forwards: [] };
  return toSupplierTrustScoreView(
    computeSupplierTrustScore({
      taxVerified,
      lastSyncedAt,
      activeItemCount: safe.activeItemCount,
      staleItemCount: safe.staleItemCount,
      forwards: safe.forwards,
    }),
  );
}

function profileView(
  row: {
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
    lastSyncedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  trustScore: SupplierTrustScoreView,
): SupplierProfileView {
  return {
    id: row.id,
    displayName: row.displayName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    feedUrl: row.feedUrl,
    feedFormat: row.feedFormat,
    feedAuthHint: row.feedAuthHint,
    orderNotifyEmail: row.orderNotifyEmail,
    orderWebhookUrl: row.orderWebhookUrl,
    isPublicDirectory: row.isPublicDirectory,
    categorySummary: row.categorySummary,
    city: row.city,
    taxVerified: row.taxVerified,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    trustScore,
  };
}

function directoryEntryView(row: {
  id: string;
  displayName: string;
  categorySummary: string;
  city: string;
  feedFormat: SupplierFeedFormat;
  lastSyncedAt: Date | null;
  activeItemCount: number;
  trustScore: SupplierTrustScoreView;
}): SupplierDirectoryEntryView {
  return {
    id: row.id,
    displayName: row.displayName,
    categorySummary: row.categorySummary,
    city: row.city,
    feedFormat: row.feedFormat,
    activeItemCount: row.activeItemCount,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    trustScore: row.trustScore,
  };
}

function itemView(row: {
  id: string;
  supplierId: string;
  externalSku: string;
  barcode: string | null;
  title: string;
  description: string;
  category: string;
  attributesJson: unknown;
  imageUrlsJson: unknown;
  wholesaleMinor: number;
  msrpMinor: number | null;
  availableQty: number;
  desiGrams: number;
  vatBps: number;
  status: SupplierCatalogItemView["status"];
  contentHash: string;
  lastSeenAt: Date;
  updatedAt: Date;
}): SupplierCatalogItemView {
  const attributes = Array.isArray(row.attributesJson)
    ? (row.attributesJson as Array<{ column: string; value: string }>)
    : [];
  const imageUrls = Array.isArray(row.imageUrlsJson) ? (row.imageUrlsJson as string[]) : [];
  return {
    id: row.id,
    supplierId: row.supplierId,
    externalSku: row.externalSku,
    barcode: row.barcode,
    title: row.title,
    description: row.description,
    category: row.category,
    attributes,
    imageUrls,
    wholesaleMinor: row.wholesaleMinor,
    msrpMinor: row.msrpMinor,
    availableQty: row.availableQty,
    desiGrams: row.desiGrams,
    vatBps: row.vatBps,
    status: row.status,
    contentHash: row.contentHash,
    lastSeenAt: row.lastSeenAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function linkView(row: {
  id: string;
  storeId: string;
  supplierId: string;
  catalogItemId: string | null;
  commerceProductId: string | null;
  status: StoreSupplierLinkView["status"];
  forwardMode: StoreSupplierLinkView["forwardMode"];
  targetMarginBps: number;
  floorLocked: boolean;
  rewrittenHash: string;
  lastStockSyncAt: Date | null;
  createdAt: Date;
}): StoreSupplierLinkView {
  return {
    id: row.id,
    storeId: row.storeId,
    supplierId: row.supplierId,
    catalogItemId: row.catalogItemId,
    commerceProductId: row.commerceProductId,
    status: row.status,
    forwardMode: row.forwardMode,
    targetMarginBps: row.targetMarginBps,
    floorLocked: row.floorLocked,
    rewrittenHash: row.rewrittenHash,
    lastStockSyncAt: row.lastStockSyncAt ? row.lastStockSyncAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function ownedSupplier(userId: string, supplierId: string) {
  return getPrisma().supplierProfile.findFirst({
    where: { id: supplierId, ownerUserId: userId },
  });
}

async function ownedStore(userId: string, storeId: string) {
  return getPrisma().commerceStore.findFirst({
    where: { id: storeId, ownerUserId: userId },
    select: { id: true, planCode: true, status: true },
  });
}

function assertBridgePlan(planCode: CommercePlanCode) {
  return assertCommerceFeature(planCode, "supplierBridge");
}

async function assertImportSkuCapacity(storeId: string, plan: CommercePlanCode) {
  if (plan === "SCALE") {
    return null;
  }
  if (plan !== "GROWTH") {
    return commerceFail(403, "Tedarik köprüsü Büyüme planında. Planını yükselt, aktarımı aç.");
  }
  const count = await getPrisma().commerceProduct.count({
    where: { storeId, source: "SUPPLIER_FEED" },
  });
  if (count >= SUPPLIER_BRIDGE_GROWTH_IMPORT_SKU_LIMIT) {
    return commerceFail(
      403,
      `Büyüme planında en fazla ${SUPPLIER_BRIDGE_GROWTH_IMPORT_SKU_LIMIT} tedarik aktarımı var. Kurumsal plana geç.`,
    );
  }
  return null;
}

async function assertActiveSupplierLinkCapacity(storeId: string, plan: CommercePlanCode, supplierId: string) {
  if (plan === "SCALE") {
    return null;
  }
  if (plan !== "GROWTH") {
    return commerceFail(403, "Tedarik köprüsü Büyüme planında. Planını yükselt, bağlantıyı aç.");
  }
  const existing = await getPrisma().storeSupplierLink.findMany({
    where: {
      storeId,
      status: "ACTIVE",
      catalogItemId: null,
    },
    select: { supplierId: true },
  });
  const distinct = new Set(existing.map((row) => row.supplierId));
  if (distinct.has(supplierId)) {
    return null;
  }
  if (distinct.size >= SUPPLIER_BRIDGE_GROWTH_LINK_LIMIT) {
    return commerceFail(
      403,
      `Büyüme planında mağaza başına ${SUPPLIER_BRIDGE_GROWTH_LINK_LIMIT} aktif tedarikçi bağlantısı var.`,
    );
  }
  return null;
}

export async function listSupplierProfiles(
  userId: string,
): Promise<CommerceResult<{ suppliers: SupplierProfileView[] }>> {
  const rows = await getPrisma().supplierProfile.findMany({
    where: { ownerUserId: userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const metrics = await loadTrustMetrics(rows.map((row) => row.id));
  return {
    ok: true,
    data: {
      suppliers: rows.map((row) =>
        profileView(row, trustScoreFor(row.taxVerified, row.lastSyncedAt, metrics.get(row.id))),
      ),
    },
  };
}

export async function createSupplierProfile(
  userId: string,
  raw: unknown,
): Promise<CommerceResult<{ supplier: SupplierProfileView }>> {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "İstek geçersiz.");
  }
  const body = raw as Record<string, unknown>;
  const displayName = parseDisplayName(body.displayName);
  const contactEmail = parseContactEmail(body.contactEmail);
  if (!displayName || !contactEmail) {
    return commerceFail(422, "Görünen ad ve e-posta zorunludur.");
  }
  const contactPhone = parseOptionalPhone(body.contactPhone);
  if (contactPhone === undefined) {
    return commerceFail(422, "Telefon geçersiz.");
  }
  const feedUrl = parseOptionalHttpsUrl(body.feedUrl);
  if (feedUrl === undefined) {
    return commerceFail(422, "Feed adresi https olmalıdır.");
  }
  const feedFormat: SupplierFeedFormat = isSupplierFeedFormat(body.feedFormat) ? body.feedFormat : "CSV";
  const orderNotifyEmail =
    body.orderNotifyEmail == null || body.orderNotifyEmail === ""
      ? null
      : parseContactEmail(body.orderNotifyEmail);
  if (body.orderNotifyEmail != null && body.orderNotifyEmail !== "" && !orderNotifyEmail) {
    return commerceFail(422, "Sipariş e-postası geçersiz.");
  }
  const orderWebhookUrl = parseOptionalHttpsUrl(body.orderWebhookUrl);
  if (orderWebhookUrl === undefined) {
    return commerceFail(422, "Webhook adresi https olmalıdır.");
  }
  const isPublicDirectory = parseIsPublicDirectory(body.isPublicDirectory) ?? false;
  const categorySummary = parseCategorySummary(body.categorySummary);
  if (categorySummary == null) {
    return commerceFail(422, "Kategori özeti geçersiz.");
  }
  const city = parseCity(body.city);
  if (city == null) {
    return commerceFail(422, "Şehir geçersiz.");
  }
  const taxParsed = parseOptionalTaxId(body.taxId);
  if (!taxParsed.ok) {
    return commerceFail(422, taxParsed.error);
  }
  let taxIdHash = "";
  let taxIdHint = "";
  let taxVerified = false;
  if (!("omit" in taxParsed) && !taxParsed.clear) {
    taxIdHash = taxParsed.taxIdHash;
    taxIdHint = taxParsed.taxIdHint;
    taxVerified = true;
  }
  const supplierId = randomUUID();
  let orderWebhookSeal = "";
  if (typeof body.orderWebhookSecret === "string" && body.orderWebhookSecret.trim()) {
    const secret = body.orderWebhookSecret.trim().slice(0, 200);
    if (secret.length < 8) {
      return commerceFail(422, "Webhook sırrı en az 8 karakter olmalıdır.");
    }
    orderWebhookSeal = sealSupplierOrderWebhookSecret(supplierId, secret);
  }
  const now = new Date();
  const row = await getPrisma().supplierProfile.create({
    data: {
      id: supplierId,
      ownerUserId: userId,
      displayName,
      contactEmail,
      contactPhone: contactPhone ?? null,
      feedUrl: feedUrl ?? null,
      feedFormat,
      orderNotifyEmail,
      orderWebhookUrl: orderWebhookUrl ?? null,
      orderWebhookSeal,
      isPublicDirectory,
      categorySummary,
      city,
      taxIdHash,
      taxIdHint,
      taxVerified,
      createdAt: now,
      updatedAt: now,
    },
  });
  return {
    ok: true,
    data: {
      supplier: profileView(
        row,
        trustScoreFor(row.taxVerified, row.lastSyncedAt, {
          activeItemCount: 0,
          staleItemCount: 0,
          forwards: [],
        }),
      ),
    },
  };
}

export async function getSupplierProfile(
  userId: string,
  supplierId: string,
): Promise<CommerceResult<{ supplier: SupplierProfileView }>> {
  const row = await ownedSupplier(userId, supplierId);
  if (!row) {
    return commerceFail(404, MISSING);
  }
  const metrics = await loadTrustMetrics([row.id]);
  return {
    ok: true,
    data: {
      supplier: profileView(
        row,
        trustScoreFor(row.taxVerified, row.lastSyncedAt, metrics.get(row.id)),
      ),
    },
  };
}

export async function patchSupplierProfile(
  userId: string,
  supplierId: string,
  raw: unknown,
): Promise<CommerceResult<{ supplier: SupplierProfileView }>> {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "İstek geçersiz.");
  }
  const current = await ownedSupplier(userId, supplierId);
  if (!current) {
    return commerceFail(404, MISSING);
  }
  const body = raw as Record<string, unknown>;
  const displayName =
    body.displayName == null ? current.displayName : parseDisplayName(body.displayName);
  if (!displayName) {
    return commerceFail(422, "Görünen ad geçersiz.");
  }
  const contactEmail =
    body.contactEmail == null ? current.contactEmail : parseContactEmail(body.contactEmail);
  if (!contactEmail) {
    return commerceFail(422, "E-posta geçersiz.");
  }
  let contactPhone = current.contactPhone;
  if ("contactPhone" in body) {
    const parsed = parseOptionalPhone(body.contactPhone);
    if (parsed === undefined) {
      return commerceFail(422, "Telefon geçersiz.");
    }
    contactPhone = parsed;
  }
  let feedUrl = current.feedUrl;
  if ("feedUrl" in body) {
    const parsed = parseOptionalHttpsUrl(body.feedUrl);
    if (parsed === undefined) {
      return commerceFail(422, "Feed adresi https olmalıdır.");
    }
    feedUrl = parsed;
  }
  const feedFormat = isSupplierFeedFormat(body.feedFormat) ? body.feedFormat : current.feedFormat;
  let orderNotifyEmail = current.orderNotifyEmail;
  if ("orderNotifyEmail" in body) {
    if (body.orderNotifyEmail == null || body.orderNotifyEmail === "") {
      orderNotifyEmail = null;
    } else {
      const parsed = parseContactEmail(body.orderNotifyEmail);
      if (!parsed) {
        return commerceFail(422, "Sipariş e-postası geçersiz.");
      }
      orderNotifyEmail = parsed;
    }
  }
  let orderWebhookUrl = current.orderWebhookUrl;
  if ("orderWebhookUrl" in body) {
    const parsed = parseOptionalHttpsUrl(body.orderWebhookUrl);
    if (parsed === undefined) {
      return commerceFail(422, "Webhook adresi https olmalıdır.");
    }
    orderWebhookUrl = parsed;
  }
  let orderWebhookSeal = current.orderWebhookSeal;
  if (typeof body.orderWebhookSecret === "string") {
    const secret = body.orderWebhookSecret.trim().slice(0, 200);
    if (secret.length === 0) {
      orderWebhookSeal = "";
    } else if (secret.length < 8) {
      return commerceFail(422, "Webhook sırrı en az 8 karakter olmalıdır.");
    } else {
      orderWebhookSeal = sealSupplierOrderWebhookSecret(supplierId, secret);
    }
  }
  let isPublicDirectory = current.isPublicDirectory;
  if ("isPublicDirectory" in body) {
    const parsed = parseIsPublicDirectory(body.isPublicDirectory);
    if (parsed === undefined) {
      return commerceFail(422, "Dizin görünürlüğü geçersiz.");
    }
    isPublicDirectory = parsed;
  }
  let categorySummary = current.categorySummary;
  if ("categorySummary" in body) {
    const parsed = parseCategorySummary(body.categorySummary);
    if (parsed == null) {
      return commerceFail(422, "Kategori özeti geçersiz.");
    }
    categorySummary = parsed;
  }
  let city = current.city;
  if ("city" in body) {
    const parsed = parseCity(body.city);
    if (parsed == null) {
      return commerceFail(422, "Şehir geçersiz.");
    }
    city = parsed;
  }
  let taxIdHash = current.taxIdHash;
  let taxIdHint = current.taxIdHint;
  let taxVerified = current.taxVerified;
  if ("taxId" in body) {
    const taxParsed = parseOptionalTaxId(body.taxId);
    if (!taxParsed.ok) {
      return commerceFail(422, taxParsed.error);
    }
    if ("omit" in taxParsed) {
      // no-op
    } else if (taxParsed.clear) {
      taxIdHash = "";
      taxIdHint = "";
      taxVerified = false;
    } else {
      taxIdHash = taxParsed.taxIdHash;
      taxIdHint = taxParsed.taxIdHint;
      taxVerified = true;
    }
  }
  const row = await getPrisma().supplierProfile.update({
    where: { id: supplierId },
    data: {
      displayName,
      contactEmail,
      contactPhone,
      feedUrl,
      feedFormat,
      orderNotifyEmail,
      orderWebhookUrl,
      orderWebhookSeal,
      isPublicDirectory,
      categorySummary,
      city,
      taxIdHash,
      taxIdHint,
      taxVerified,
      updatedAt: new Date(),
    },
  });
  const metrics = await loadTrustMetrics([row.id]);
  return {
    ok: true,
    data: {
      supplier: profileView(
        row,
        trustScoreFor(row.taxVerified, row.lastSyncedAt, metrics.get(row.id)),
      ),
    },
  };
}

export async function listPublicSupplierDirectory(): Promise<
  CommerceResult<{ suppliers: SupplierDirectoryEntryView[] }>
> {
  const rows = await getPrisma().supplierProfile.findMany({
    where: { isPublicDirectory: true },
    orderBy: [{ displayName: "asc" }, { id: "asc" }],
    take: 200,
    select: {
      id: true,
      displayName: true,
      categorySummary: true,
      city: true,
      feedFormat: true,
      lastSyncedAt: true,
      taxVerified: true,
    },
  });
  const metrics = await loadTrustMetrics(rows.map((row) => row.id));
  const suppliers: SupplierDirectoryEntryView[] = [];
  for (const row of rows) {
    const bucket = metrics.get(row.id) ?? {
      activeItemCount: 0,
      staleItemCount: 0,
      forwards: [],
    };
    const scored = computeSupplierTrustScore({
      taxVerified: row.taxVerified,
      lastSyncedAt: row.lastSyncedAt,
      activeItemCount: bucket.activeItemCount,
      staleItemCount: bucket.staleItemCount,
      forwards: bucket.forwards,
    });
    if (scored.autoSuspendedFromDirectory) {
      continue;
    }
    suppliers.push(
      directoryEntryView({
        id: row.id,
        displayName: row.displayName,
        categorySummary: row.categorySummary,
        city: row.city,
        feedFormat: row.feedFormat,
        lastSyncedAt: row.lastSyncedAt,
        activeItemCount: bucket.activeItemCount,
        trustScore: toSupplierTrustScoreView(scored),
      }),
    );
  }
  return { ok: true, data: { suppliers } };
}

async function parseFeedBody(
  format: SupplierFeedFormat,
  raw: unknown,
): Promise<{ ok: true; rows: SupplierFeedRow[] } | { ok: false; error: string }> {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "İstek geçersiz." };
  }
  const body = raw as Record<string, unknown>;
  if (typeof body.text === "string") {
    const parsed =
      format === "XML" || body.format === "XML"
        ? parseSupplierXmlFeed(body.text)
        : parseSupplierCsvFeed(body.text);
    if (!parsed.ok) {
      return parsed;
    }
    return { ok: true, rows: parsed.rows };
  }
  if (Array.isArray(body.rows)) {
    const { parseSupplierFeedRow } = await import("@/lib/commerce/supplier/validate");
    const rows: SupplierFeedRow[] = [];
    for (const item of body.rows) {
      const parsed = parseSupplierFeedRow(item);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      rows.push(parsed.value);
    }
    return { ok: true, rows };
  }
  return { ok: false, error: "Feed metni veya satır listesi gerekli." };
}

export async function syncSupplierFeed(
  userId: string,
  supplierId: string,
  raw: unknown,
): Promise<CommerceResult<{ upserted: number; stale: number; supplier: SupplierProfileView }>> {
  const supplier = await ownedSupplier(userId, supplierId);
  if (!supplier) {
    return commerceFail(404, MISSING);
  }
  // URL çekimi: feedUrl varsa ve body boşsa sunucu çekmez (Sprint 1 iskelet — upload yolu).
  const parsed = await parseFeedBody(supplier.feedFormat, raw ?? { text: "" });
  if (!parsed.ok) {
    // Sync endpoint: body yoksa feedUrl zorunlu uyarısı.
    if (supplier.feedUrl && (raw == null || (typeof raw === "object" && raw !== null && !("text" in (raw as object)) && !("rows" in (raw as object))))) {
      return commerceFail(
        422,
        "Sprint 1 iskeletinde uzak feed çekimi kapalı. feed/upload ile CSV/XML gönder.",
      );
    }
    return commerceFail(422, parsed.error);
  }
  const result = await upsertSupplierFeedRows(supplierId, parsed.rows);
  const fresh = await ownedSupplier(userId, supplierId);
  const row = fresh ?? supplier;
  const metrics = await loadTrustMetrics([row.id]);
  return {
    ok: true,
    data: {
      upserted: result.upserted,
      stale: result.stale,
      supplier: profileView(
        row,
        trustScoreFor(row.taxVerified, row.lastSyncedAt, metrics.get(row.id)),
      ),
    },
  };
}

export async function uploadSupplierFeed(
  userId: string,
  supplierId: string,
  raw: unknown,
): Promise<CommerceResult<{ upserted: number; stale: number; supplier: SupplierProfileView }>> {
  const supplier = await ownedSupplier(userId, supplierId);
  if (!supplier) {
    return commerceFail(404, MISSING);
  }
  const body = raw != null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const format: SupplierFeedFormat =
    body && isSupplierFeedFormat(body.format) ? body.format : supplier.feedFormat;
  const parsed = await parseFeedBody(format, raw);
  if (!parsed.ok) {
    return commerceFail(422, parsed.error);
  }
  const result = await upsertSupplierFeedRows(supplierId, parsed.rows);
  const fresh = await ownedSupplier(userId, supplierId);
  const row = fresh ?? supplier;
  const metrics = await loadTrustMetrics([row.id]);
  return {
    ok: true,
    data: {
      upserted: result.upserted,
      stale: result.stale,
      supplier: profileView(
        row,
        trustScoreFor(row.taxVerified, row.lastSyncedAt, metrics.get(row.id)),
      ),
    },
  };
}

export async function listSupplierCatalog(
  userId: string,
  supplierId: string,
  opts?: { cursor?: string; limit?: number },
): Promise<CommerceResult<{ items: SupplierCatalogItemView[]; nextCursor: string | null }>> {
  const supplier = await ownedSupplier(userId, supplierId);
  if (!supplier) {
    // Bağlı mağaza sahibi de okuyabilir.
    const linked = await getPrisma().storeSupplierLink.findFirst({
      where: {
        supplierId,
        status: { in: ["ACTIVE", "PENDING"] },
        store: { ownerUserId: userId },
      },
      select: { id: true },
    });
    if (!linked) {
      return commerceFail(404, MISSING);
    }
  }
  const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
  const rows = await getPrisma().supplierCatalogItem.findMany({
    where: {
      supplierId,
      ...(opts?.cursor ? { id: { lt: opts.cursor } } : {}),
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const page = rows.slice(0, limit);
  const next = rows.length > limit ? page[page.length - 1]?.id ?? null : null;
  return {
    ok: true,
    data: { items: page.map(itemView), nextCursor: next },
  };
}

export async function linkStoreSupplier(
  userId: string,
  storeId: string,
  raw: unknown,
): Promise<CommerceResult<{ link: StoreSupplierLinkView }>> {
  const denied = await enforcePlanFeature(userId, storeId, "supplierBridge");
  if (denied) {
    return denied;
  }
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING_STORE);
  }
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "İstek geçersiz.");
  }
  const body = raw as Record<string, unknown>;
  const supplierId = typeof body.supplierId === "string" ? body.supplierId.trim() : "";
  if (!supplierId) {
    return commerceFail(422, "Tedarikçi seçilmelidir.");
  }
  const supplier = await getPrisma().supplierProfile.findFirst({
    where: { id: supplierId },
    select: { id: true },
  });
  if (!supplier) {
    return commerceFail(404, "Tedarikçi bulunamadı.");
  }
  const plan = normalizeCommercePlan(store.planCode);
  const capacity = await assertActiveSupplierLinkCapacity(storeId, plan, supplierId);
  if (capacity) {
    return capacity;
  }
  const existing = await getPrisma().storeSupplierLink.findFirst({
    where: { storeId, supplierId, catalogItemId: null },
  });
  const now = new Date();
  if (existing) {
    const row = await getPrisma().storeSupplierLink.update({
      where: { id: existing.id },
      data: { status: "ACTIVE", updatedAt: now },
    });
    return { ok: true, data: { link: linkView(row) } };
  }
  const row = await getPrisma().storeSupplierLink.create({
    data: {
      id: randomUUID(),
      storeId,
      supplierId,
      catalogItemId: null,
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    },
  });
  return { ok: true, data: { link: linkView(row) } };
}

export async function patchStoreSupplierLink(
  userId: string,
  storeId: string,
  linkId: string,
  raw: unknown,
): Promise<CommerceResult<{ link: StoreSupplierLinkView }>> {
  const denied = await enforcePlanFeature(userId, storeId, "supplierBridge");
  if (denied) {
    return denied;
  }
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING_STORE);
  }
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return commerceFail(422, "İstek geçersiz.");
  }
  const body = raw as Record<string, unknown>;
  const forwardModeRaw = typeof body.forwardMode === "string" ? body.forwardMode.trim() : "";
  if (!SUPPLIER_FORWARD_MODES.includes(forwardModeRaw as SupplierForwardMode)) {
    return commerceFail(422, "Sipariş iletim modu geçersiz.");
  }
  const forwardMode = forwardModeRaw as SupplierForwardMode;
  const prisma = getPrisma();
  const existing = await prisma.storeSupplierLink.findFirst({
    where: { id: linkId, storeId },
  });
  if (!existing) {
    return commerceFail(404, "Tedarikçi bağlantısı bulunamadı.");
  }
  const now = new Date();
  // Aynı mağaza+tedarikçi altındaki tüm bağlantılara yay: mağaza tercihi ürün satırlarıyla senkron kalsın.
  await prisma.storeSupplierLink.updateMany({
    where: { storeId, supplierId: existing.supplierId },
    data: { forwardMode, updatedAt: now },
  });
  const row = await prisma.storeSupplierLink.findFirst({
    where: { id: linkId, storeId },
  });
  if (!row) {
    return commerceFail(404, "Tedarikçi bağlantısı bulunamadı.");
  }
  return { ok: true, data: { link: linkView(row) } };
}

export async function listStoreSupplierCatalog(
  userId: string,
  storeId: string,
): Promise<CommerceResult<{ items: SupplierCatalogItemView[]; links: StoreSupplierLinkView[] }>> {
  const denied = await enforcePlanFeature(userId, storeId, "supplierBridge");
  if (denied) {
    return denied;
  }
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING_STORE);
  }
  const links = await getPrisma().storeSupplierLink.findMany({
    where: { storeId, status: { in: ["ACTIVE", "PENDING"] } },
    orderBy: { createdAt: "desc" },
  });
  const supplierIds = [...new Set(links.map((l) => l.supplierId))];
  if (supplierIds.length === 0) {
    return { ok: true, data: { items: [], links: links.map(linkView) } };
  }
  const items = await getPrisma().supplierCatalogItem.findMany({
    where: { supplierId: { in: supplierIds }, status: "ACTIVE" },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return {
    ok: true,
    data: { items: items.map(itemView), links: links.map(linkView) },
  };
}

export async function importSupplierCatalogItem(
  userId: string,
  storeId: string,
  raw: unknown,
): Promise<
  CommerceResult<{
    product: Record<string, unknown>;
    link: StoreSupplierLinkView;
    rewrite: {
      title: string;
      description: string;
      rewrittenHash: string;
      similarityRatio: number;
      isCopy: boolean;
      copyThreshold: number;
    };
  }>
> {
  const denied = await enforcePlanFeature(userId, storeId, "supplierBridge");
  if (denied) {
    return denied;
  }
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING_STORE);
  }
  const plan = normalizeCommercePlan(store.planCode);
  const gate = assertBridgePlan(plan);
  if (!gate.ok) {
    return planGateFailure(gate);
  }
  const parsed = parseImportBody(raw);
  if (!parsed.ok) {
    return commerceFail(422, parsed.error);
  }
  if (parsed.value.floorLocked === false && plan === "STARTER") {
    return commerceFail(403, "Taban kilit kaldırma Büyüme planında.");
  }
  const skuCap = await assertImportSkuCapacity(storeId, plan);
  if (skuCap) {
    return skuCap;
  }

  const prisma = getPrisma();
  const catalogItem = await prisma.supplierCatalogItem.findFirst({
    where: { id: parsed.value.catalogItemId, status: "ACTIVE" },
  });
  if (!catalogItem) {
    return commerceFail(404, "Katalog kalemi bulunamadı.");
  }
  const access = await prisma.storeSupplierLink.findFirst({
    where: {
      storeId,
      supplierId: catalogItem.supplierId,
      status: "ACTIVE",
    },
    select: { id: true, forwardMode: true },
  });
  if (!access) {
    return commerceFail(403, "Önce tedarikçiyi mağazaya bağla.");
  }
  const storePreference = await prisma.storeSupplierLink.findFirst({
    where: {
      storeId,
      supplierId: catalogItem.supplierId,
      catalogItemId: null,
      status: "ACTIVE",
    },
    select: { forwardMode: true },
  });
  const inheritedForwardMode = storePreference?.forwardMode ?? access.forwardMode;
  const already = await prisma.storeSupplierLink.findFirst({
    where: { storeId, catalogItemId: catalogItem.id },
  });
  if (already?.commerceProductId) {
    return commerceFail(409, "Bu kalem mağazaya zaten aktarıldı.");
  }

  const floorMinor = catalogItem.wholesaleMinor;
  const salePriceMinor =
    parsed.value.salePriceMinor ??
    suggestedSaleFromWholesale(catalogItem.wholesaleMinor, parsed.value.targetMarginBps);
  const floorGate = assertSalePriceAboveFloor({
    salePriceMinor,
    floorMinor,
    floorLocked: parsed.value.floorLocked,
  });
  if (!floorGate.ok) {
    return commerceFail(floorGate.status, floorGate.message);
  }

  const rewritten = rewriteSupplierCatalogCopy({
    title: catalogItem.title,
    description: catalogItem.description,
    category: catalogItem.category,
  });

  const now = new Date();
  const linkId = already?.id ?? randomUUID();
  const productId = randomUUID();
  const variantId = randomUUID();
  const sku =
    parseSku(catalogItem.externalSku) ??
    createDraftSku(() => Math.floor(Math.random() * 36));

  const result = await prisma.$transaction(async (tx) => {
    const link = already
      ? await tx.storeSupplierLink.update({
          where: { id: already.id },
          data: {
            status: "ACTIVE",
            forwardMode: inheritedForwardMode,
            targetMarginBps: parsed.value.targetMarginBps,
            floorLocked: parsed.value.floorLocked,
            rewrittenHash: rewritten.rewrittenHash,
            commerceProductId: productId,
            updatedAt: now,
          },
        })
      : await tx.storeSupplierLink.create({
          data: {
            id: linkId,
            storeId,
            supplierId: catalogItem.supplierId,
            catalogItemId: catalogItem.id,
            commerceProductId: productId,
            status: "ACTIVE",
            forwardMode: inheritedForwardMode,
            targetMarginBps: parsed.value.targetMarginBps,
            floorLocked: parsed.value.floorLocked,
            rewrittenHash: rewritten.rewrittenHash,
            createdAt: now,
            updatedAt: now,
          },
        });

    const product = await tx.commerceProduct.create({
      data: {
        id: productId,
        storeId,
        title: rewritten.title,
        description: rewritten.description,
        category: catalogItem.category,
        attributes: Array.isArray(catalogItem.attributesJson) ? catalogItem.attributesJson : [],
        otherNote: "",
        sku,
        basePriceMinor: salePriceMinor,
        approvedStockQty: 0,
        criticalStockQty: 0,
        source: "SUPPLIER_FEED",
        supplierLinkId: link.id,
        status: "DRAFT",
        createdAt: now,
        updatedAt: now,
      },
    });

    await tx.commerceVariant.create({
      data: {
        id: variantId,
        storeId,
        productId: product.id,
        sku,
        barcode: catalogItem.barcode,
        amountMinor: salePriceMinor,
        onHandQty: 0,
        safetyBuffer: 0,
        status: "DRAFT",
        createdAt: now,
        updatedAt: now,
      },
    });

    await tx.commerceUnitEconomics.create({
      data: {
        id: randomUUID(),
        storeId,
        variantId,
        costMinor: catalogItem.wholesaleMinor,
        desiGrams: Math.max(catalogItem.desiGrams, 1),
        vatBps: catalogItem.vatBps,
        costIncludesVat: false,
        updatedAt: now,
      },
    });

    await tx.commerceChannelPriceRule.create({
      data: {
        id: randomUUID(),
        storeId,
        variantId,
        channel: "OWN_STORE",
        basePriceMinor: salePriceMinor,
        minMarginBps: parsed.value.targetMarginBps,
        manualFloorMinor: floorMinor,
        strategy: "FIXED",
        stepMinor: 100,
        autoApply: false,
        activePriceMinor: salePriceMinor,
        computedFloorMinor: floorMinor,
        updatedAt: now,
      },
    });

    return { product, link, variantId };
  });

  return {
    ok: true,
    data: {
      product: {
        id: result.product.id,
        storeId: result.product.storeId,
        title: result.product.title,
        description: result.product.description,
        category: result.product.category,
        source: result.product.source,
        status: result.product.status,
        supplierLinkId: result.product.supplierLinkId,
        basePriceMinor: result.product.basePriceMinor,
        approvedStockQty: result.product.approvedStockQty,
        variantId: result.variantId,
      },
      link: linkView(result.link),
      rewrite: {
        title: rewritten.title,
        description: rewritten.description,
        rewrittenHash: rewritten.rewrittenHash,
        similarityRatio: rewritten.similarityRatio,
        isCopy: rewritten.isCopy,
        copyThreshold: SUPPLIER_COPY_SIMILARITY_THRESHOLD,
      },
    },
  };
}
