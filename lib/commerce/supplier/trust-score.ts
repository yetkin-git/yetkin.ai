/**
 * Saf tedarikçi güven skoru — deterministik, yan etkisiz.
 * Kimlik (VKN/TCKN) + feed tazeliği + kargo SLA + hata oranı.
 * Finansal aracılık yok; yalnız operasyonel güven özeti.
 */

export const SUPPLIER_TRUST_TIERS = [
  "VERIFIED_TOP",
  "RELIABLE",
  "NEW_SUPPLIER",
  "LOW_SLA",
] as const;
export type SupplierTrustTier = (typeof SUPPLIER_TRUST_TIERS)[number];

export const SUPPLIER_TRUST_FRESHNESS_LABELS = [
  "FRESH_24H",
  "FRESH_72H",
  "WEEK",
  "STALE",
  "NEVER",
] as const;
export type SupplierTrustFreshnessLabel = (typeof SUPPLIER_TRUST_FRESHNESS_LABELS)[number];

export type SupplierTrustForwardSample = {
  status: "QUEUED" | "SENT" | "ACKED" | "FAILED";
  cargoTrackingCode: string;
  sentAt: Date | string | null;
  ackedAt: Date | string | null;
};

export type SupplierTrustScoreInput = {
  taxVerified: boolean;
  lastSyncedAt: Date | string | null;
  activeItemCount: number;
  staleItemCount: number;
  forwards: readonly SupplierTrustForwardSample[];
  /** Testlerde sabit zaman; üretimde Date.now(). */
  now?: Date | string;
};

export type SupplierTrustScoreView = {
  score: number;
  tier: SupplierTrustTier;
  taxVerified: boolean;
  freshnessLabel: SupplierTrustFreshnessLabel;
  avgShipHours: number | null;
  onTimeRatePct: number | null;
  hasEnoughOrderHistory: boolean;
};

export type SupplierTrustScoreResult = SupplierTrustScoreView & {
  autoSuspendedFromDirectory: boolean;
  breakdown: {
    identity: number;
    freshness: number;
    cargoSla: number;
    errorRate: number;
  };
};

const MIN_ORDER_HISTORY = 3;
const FAIL_RATE_SUSPEND = 0.25;
const HOUR_MS = 3_600_000;

function toDate(value: Date | string | null | undefined): Date | null {
  if (value == null) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function clampScore(value: number, max: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (value >= max) {
    return max;
  }
  return Math.round(value);
}

function freshnessParts(
  lastSyncedAt: Date | string | null,
  now: Date,
): { points: number; label: SupplierTrustFreshnessLabel; ageHours: number | null } {
  const synced = toDate(lastSyncedAt);
  if (!synced) {
    return { points: 0, label: "NEVER", ageHours: null };
  }
  const ageHours = Math.max(0, (now.getTime() - synced.getTime()) / HOUR_MS);
  if (ageHours <= 24) {
    return { points: 18, label: "FRESH_24H", ageHours };
  }
  if (ageHours <= 72) {
    return { points: 12, label: "FRESH_72H", ageHours };
  }
  if (ageHours <= 168) {
    return { points: 6, label: "WEEK", ageHours };
  }
  return { points: 0, label: "STALE", ageHours };
}

function activeRatioPoints(activeItemCount: number, staleItemCount: number): number {
  const active = Math.max(0, Math.floor(activeItemCount));
  const stale = Math.max(0, Math.floor(staleItemCount));
  const denom = active + stale;
  if (denom <= 0) {
    return 0;
  }
  return clampScore((active / denom) * 12, 12);
}

function shipHours(forward: SupplierTrustForwardSample): number | null {
  const sent = toDate(forward.sentAt);
  const acked = toDate(forward.ackedAt);
  if (!sent || !acked || acked.getTime() < sent.getTime()) {
    return null;
  }
  return (acked.getTime() - sent.getTime()) / HOUR_MS;
}

function cargoSlaParts(forwards: readonly SupplierTrustForwardSample[]): {
  points: number;
  avgShipHours: number | null;
  onTimeRatePct: number | null;
  hasEnoughOrderHistory: boolean;
} {
  const total = forwards.length;
  const hasEnoughOrderHistory = total >= MIN_ORDER_HISTORY;
  const acked = forwards.filter((row) => row.status === "ACKED");
  const withTracking = acked.filter((row) => row.cargoTrackingCode.trim().length > 0);
  const onTimeRatePct =
    acked.length === 0 ? null : Math.round((withTracking.length / acked.length) * 100);

  const durations: number[] = [];
  for (const row of acked) {
    const hours = shipHours(row);
    if (hours != null) {
      durations.push(hours);
    }
  }
  const avgShipHours =
    durations.length === 0
      ? null
      : Math.round((durations.reduce((sum, value) => sum + value, 0) / durations.length) * 10) / 10;

  if (!hasEnoughOrderHistory) {
    // Nötr band: yetersiz geçmişte haksız ceza yok.
    return { points: 15, avgShipHours, onTimeRatePct, hasEnoughOrderHistory };
  }

  const trackingPoints =
    acked.length === 0 ? 0 : clampScore((withTracking.length / acked.length) * 15, 15);

  let speedPoints = 0;
  if (avgShipHours != null) {
    if (avgShipHours <= 24) {
      speedPoints = 15;
    } else if (avgShipHours <= 48) {
      speedPoints = 10;
    } else if (avgShipHours <= 72) {
      speedPoints = 5;
    } else {
      speedPoints = 0;
    }
  }

  return {
    points: trackingPoints + speedPoints,
    avgShipHours,
    onTimeRatePct,
    hasEnoughOrderHistory,
  };
}

function errorRateParts(forwards: readonly SupplierTrustForwardSample[]): {
  points: number;
  autoSuspendedFromDirectory: boolean;
  failRate: number;
} {
  const total = forwards.length;
  if (total === 0) {
    return { points: 15, autoSuspendedFromDirectory: false, failRate: 0 };
  }
  const failed = forwards.filter((row) => row.status === "FAILED").length;
  const failRate = failed / total;
  const autoSuspendedFromDirectory = failRate > FAIL_RATE_SUSPEND;
  const points = clampScore(15 * (1 - failRate / FAIL_RATE_SUSPEND), 15);
  return { points, autoSuspendedFromDirectory, failRate };
}

function resolveTier(input: {
  score: number;
  taxVerified: boolean;
  hasEnoughOrderHistory: boolean;
  autoSuspendedFromDirectory: boolean;
  cargoPoints: number;
}): SupplierTrustTier {
  if (input.autoSuspendedFromDirectory) {
    return "LOW_SLA";
  }
  if (!input.hasEnoughOrderHistory) {
    return "NEW_SUPPLIER";
  }
  if (input.cargoPoints < 10 || input.score < 40) {
    return "LOW_SLA";
  }
  if (input.taxVerified && input.score >= 80) {
    return "VERIFIED_TOP";
  }
  if (input.score >= 55) {
    return "RELIABLE";
  }
  return "LOW_SLA";
}

/** 0–100 güven skoru + seviye. Saf / deterministik. */
export function computeSupplierTrustScore(input: SupplierTrustScoreInput): SupplierTrustScoreResult {
  const now = toDate(input.now) ?? new Date();
  const identity = input.taxVerified ? 25 : 0;
  const fresh = freshnessParts(input.lastSyncedAt, now);
  const ratioPoints = activeRatioPoints(input.activeItemCount, input.staleItemCount);
  const freshness = clampScore(fresh.points + ratioPoints, 30);
  const cargo = cargoSlaParts(input.forwards);
  const errors = errorRateParts(input.forwards);
  const score = clampScore(identity + freshness + cargo.points + errors.points, 100);
  const tier = resolveTier({
    score,
    taxVerified: input.taxVerified,
    hasEnoughOrderHistory: cargo.hasEnoughOrderHistory,
    autoSuspendedFromDirectory: errors.autoSuspendedFromDirectory,
    cargoPoints: cargo.points,
  });

  return {
    score,
    tier,
    taxVerified: input.taxVerified,
    freshnessLabel: fresh.label,
    avgShipHours: cargo.avgShipHours,
    onTimeRatePct: cargo.onTimeRatePct,
    hasEnoughOrderHistory: cargo.hasEnoughOrderHistory,
    autoSuspendedFromDirectory: errors.autoSuspendedFromDirectory,
    breakdown: {
      identity,
      freshness,
      cargoSla: cargo.points,
      errorRate: errors.points,
    },
  };
}

/** API / UI özeti — autoSuspended bayrağı dışarı sızmaz; dizin zaten gizler. */
export function toSupplierTrustScoreView(result: SupplierTrustScoreResult): SupplierTrustScoreView {
  return {
    score: result.score,
    tier: result.tier,
    taxVerified: result.taxVerified,
    freshnessLabel: result.freshnessLabel,
    avgShipHours: result.avgShipHours,
    onTimeRatePct: result.onTimeRatePct,
    hasEnoughOrderHistory: result.hasEnoughOrderHistory,
  };
}
