/**
 * Satıcı vitrin piksel kimlikleri. Platform GA4 (`NEXT_PUBLIC_GA_ID`) ile karışmaz.
 * Yalnız ölçüm ID; gizli token yok.
 */

const GA4_ID = /^G-[A-Za-z0-9]{4,32}$/;
const META_PIXEL_ID = /^\d{5,20}$/;
const TIKTOK_PIXEL_ID = /^\d{5,20}$/;

export type StorefrontPixelIds = {
  ga4MeasurementId: string;
  metaPixelId: string;
  tiktokPixelId: string;
  enabled: boolean;
};

export type StorefrontPixelValidation =
  | { ok: true; value: StorefrontPixelIds }
  | { ok: false; error: string };

export function normalizePixelField(raw: unknown, max = 32): string {
  if (raw == null) {
    return "";
  }
  if (typeof raw !== "string") {
    return "";
  }
  return raw.replace(/\s+/g, "").trim().slice(0, max);
}

export function isValidGa4MeasurementId(id: string): boolean {
  return id === "" || GA4_ID.test(id);
}

export function isValidMetaPixelId(id: string): boolean {
  return id === "" || META_PIXEL_ID.test(id);
}

export function isValidTiktokPixelId(id: string): boolean {
  return id === "" || TIKTOK_PIXEL_ID.test(id);
}

export function validateStorefrontPixels(raw: unknown): StorefrontPixelValidation {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Piksel gövdesi geçersiz." };
  }
  const body = raw as Record<string, unknown>;
  const ga4MeasurementId = normalizePixelField(body.ga4MeasurementId);
  const metaPixelId = normalizePixelField(body.metaPixelId);
  const tiktokPixelId = normalizePixelField(body.tiktokPixelId);
  if (!isValidGa4MeasurementId(ga4MeasurementId)) {
    return { ok: false, error: "GA4 ölçüm kimliği G- ile başlamalı (ör. G-XXXX)." };
  }
  if (!isValidMetaPixelId(metaPixelId)) {
    return { ok: false, error: "Meta Pixel kimliği yalnız rakam olmalı." };
  }
  if (!isValidTiktokPixelId(tiktokPixelId)) {
    return { ok: false, error: "TikTok Pixel kimliği yalnız rakam olmalı." };
  }
  const enabled = body.enabled === true;
  return {
    ok: true,
    value: { ga4MeasurementId, metaPixelId, tiktokPixelId, enabled },
  };
}

/** Vitrine basılacak aktif kimlikler. `enabled=false` veya geçersiz ID → boş. */
export function activeStorefrontPixels(row: StorefrontPixelIds | null | undefined): {
  ga4MeasurementId: string | null;
  metaPixelId: string | null;
  tiktokPixelId: string | null;
} {
  if (!row || !row.enabled) {
    return { ga4MeasurementId: null, metaPixelId: null, tiktokPixelId: null };
  }
  return {
    ga4MeasurementId:
      row.ga4MeasurementId && isValidGa4MeasurementId(row.ga4MeasurementId)
        ? row.ga4MeasurementId
        : null,
    metaPixelId:
      row.metaPixelId && isValidMetaPixelId(row.metaPixelId) ? row.metaPixelId : null,
    tiktokPixelId:
      row.tiktokPixelId && isValidTiktokPixelId(row.tiktokPixelId) ? row.tiktokPixelId : null,
  };
}

export function hasAnyActivePixel(active: ReturnType<typeof activeStorefrontPixels>): boolean {
  return Boolean(active.ga4MeasurementId || active.metaPixelId || active.tiktokPixelId);
}
