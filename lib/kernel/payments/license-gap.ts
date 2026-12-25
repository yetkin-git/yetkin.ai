/**
 * CLEARED lisans siparişi ↔ açılmış lisans.
 * Akademi `academy_purchases`, Junior `junior_subscriptions`.
 * Kernel dikey odayı import etmez; satırlar çağırandan gelir.
 * Sapma cüzdanı düzeltmez ve CREDIT yazmaz.
 */

import { logEvent } from "@/lib/kernel/observability/log";
import {
  HOSTED_SITE_PURPOSE_PREFIX,
  isCareerPublicationPurpose,
} from "@/lib/kernel/payments/order-purpose";
import {
  recordPaymentAnomaly,
  type PaymentAnomalyStore,
} from "@/lib/kernel/payments/anomaly";

/** PayTR akademi kasası. Düz `wallet-top-up` lisans açmaz. */
export const ACADEMY_LICENSE_PURPOSE_PREFIX = "academy-license:" as const;

/** PayTR Junior yıllık paket. */
export const JUNIOR_LICENSE_PURPOSE = "junior-license:yearly" as const;

/** PayTR Commerce aylık mağaza lisansı. */
export const COMMERCE_LICENSE_PURPOSE = "commerce-license:monthly" as const;

/** Faz 3 / §4.3 — YetkinCV kamuya açık yayın mührü (tek seferlik 290 TL). */
export const CAREER_PUBLICATION_PURPOSE = "career-license:yetkincv-publication" as const;

/** PayTR Tezgâh Pro 30 günlük paket. Kernel dikeyi import etmez; dizgi kancayla aynıdır. */
export const TEZGAH_PRO_LICENSE_PURPOSE = "tezgah-license:pro" as const;

/** PayTR Tezgâh üretim kredisi paketi. */
export const TEZGAH_CREDIT_LICENSE_PURPOSE = "tezgah-credit:pack" as const;

/** Tezgâh barındırılan site aboneliği. Niyet `hosted-site:{tier}:{siteId}` (`HOSTED_SITE_PURPOSE_PREFIX`). */
export type LicenseGapProduct = "academy" | "junior" | "commerce" | "career" | "hosted" | "tezgah";

export type LicenseGapReason =
  | "missing_purchase"
  | "unparsed_purpose"
  | "missing_subscription"
  | "subscription_inactive";

export type LicenseGapOrder = {
  id: string;
  userId: string;
  merchantOid: string;
  purpose: string;
  amountMinor: number;
};

export type AcademyLicenseSeat = {
  userId: string;
  courseSlug: string;
};

export type JuniorLicenseSeat = {
  userId: string;
  status: string;
  appliedMerchantOids: readonly string[];
};

export type CommerceLicenseSeat = {
  ownerUserId: string;
  status: string;
  appliedMerchantOids: readonly string[];
};

/** Faz 3 / §4.3 — yayını açan siparişin merchantOid'i. `sealedPublication` true olan satır. */
export type CareerPublicationSeat = {
  merchantOid: string;
};

export type LicenseGapSnapshot = {
  orders: readonly LicenseGapOrder[];
  academySeats: readonly AcademyLicenseSeat[];
  juniorSeats: readonly JuniorLicenseSeat[];
  commerceSeats: readonly CommerceLicenseSeat[];
  /** Opsiyonel: verilmezse kariyer siparişleri taranmaz (eski çağıranlar bozulmaz). */
  careerPublicationSeats?: readonly CareerPublicationSeat[];
  /** Opsiyonel: aboneliği uzatan siparişler (`hosted_sites.applied_merchant_oids`). Verilmezse tüm site siparişleri eksik sayılır. */
  hostedSiteAppliedOids?: readonly string[];
  /**
   * Opsiyonel: Tezgâh Pro (`tezgah_subscriptions.applied_merchant_oids`) ve
   * kredi (`tezgah_credit_balances.applied_merchant_oids`). Verilmezse Pro/kredi siparişleri eksik sayılır.
   */
  tezgahAppliedOids?: readonly string[];
  /** SUCCEEDED kart iadesi. Lisans yok ama para geri dönmüşse alarm sayılmaz. */
  refundedMerchantOids: readonly string[];
};

export type LicenseGap = {
  merchantOid: string;
  orderId: string;
  userId: string;
  purpose: string;
  amountMinor: number;
  product: LicenseGapProduct;
  reason: LicenseGapReason;
};

export type LicenseGapEvaluation = {
  gaps: LicenseGap[];
  compensated: LicenseGap[];
};

export type LicenseGapPorts = {
  loadSnapshot(): Promise<LicenseGapSnapshot>;
  anomalies: PaymentAnomalyStore;
};

export type LicenseGapScanResult = {
  clearedLicenseOrders: number;
  gaps: number;
  compensated: number;
  anomaliesWritten: number;
};

/** Eski aylık niyet ve paket niyetleri (`starter|growth|scale`) aynı lisans boşluğu kovasıdır. */
export function isCommerceLicensePurpose(purpose: string): boolean {
  return (
    purpose === COMMERCE_LICENSE_PURPOSE ||
    purpose === "commerce-license:starter" ||
    purpose === "commerce-license:growth" ||
    purpose === "commerce-license:scale"
  );
}

export function isTezgahLicensePurpose(purpose: string): boolean {
  return (
    purpose === TEZGAH_PRO_LICENSE_PURPOSE ||
    purpose === TEZGAH_CREDIT_LICENSE_PURPOSE ||
    purpose === "TEZGAH_PRO" ||
    purpose === "TEZGAH_CREDIT"
  );
}

export function isClearedLicensePurpose(purpose: string): boolean {
  return (
    purpose.startsWith(ACADEMY_LICENSE_PURPOSE_PREFIX) ||
    purpose === JUNIOR_LICENSE_PURPOSE ||
    isCommerceLicensePurpose(purpose) ||
    isCareerPublicationPurpose(purpose) ||
    purpose.startsWith(HOSTED_SITE_PURPOSE_PREFIX) ||
    isTezgahLicensePurpose(purpose)
  );
}

export function academyLicenseSlugFromPurpose(purpose: string): string | null {
  if (!purpose.startsWith(ACADEMY_LICENSE_PURPOSE_PREFIX)) {
    return null;
  }
  const slug = purpose.slice(ACADEMY_LICENSE_PURPOSE_PREFIX.length).trim();
  if (!slug || /\s/.test(slug)) {
    return null;
  }
  return slug;
}

function seatKey(userId: string, slug: string): string {
  return `${userId}\0${slug}`;
}

function classifyOrder(
  order: LicenseGapOrder,
  academySeats: ReadonlySet<string>,
  juniorByUser: ReadonlyMap<string, readonly JuniorLicenseSeat[]>,
  commerceByOwner: ReadonlyMap<string, readonly CommerceLicenseSeat[]>,
  careerPublishedOids: ReadonlySet<string>,
  hostedAppliedOids: ReadonlySet<string>,
  tezgahAppliedOids: ReadonlySet<string>,
): LicenseGap | null {
  if (isTezgahLicensePurpose(order.purpose)) {
    return tezgahAppliedOids.has(order.merchantOid)
      ? null
      : gap(order, "tezgah", "missing_subscription");
  }
  if (order.purpose.startsWith(HOSTED_SITE_PURPOSE_PREFIX)) {
    // Para alındı ama site aboneliği hiç uzamadı: operatör müdahalesi gerekir.
    return hostedAppliedOids.has(order.merchantOid)
      ? null
      : gap(order, "hosted", "missing_subscription");
  }
  if (order.purpose.startsWith(ACADEMY_LICENSE_PURPOSE_PREFIX)) {
    const slug = academyLicenseSlugFromPurpose(order.purpose);
    if (!slug) {
      return gap(order, "academy", "unparsed_purpose");
    }
    if (!academySeats.has(seatKey(order.userId, slug))) {
      return gap(order, "academy", "missing_purchase");
    }
    return null;
  }
  if (isCommerceLicensePurpose(order.purpose)) {
    return classifyCommerce(order, commerceByOwner);
  }
  if (isCareerPublicationPurpose(order.purpose)) {
    // Para alındı ama `sealedPublication` hiç açılmadı: operatör müdahalesi gerekir.
    return careerPublishedOids.has(order.merchantOid)
      ? null
      : gap(order, "career", "missing_purchase");
  }
  if (order.purpose !== JUNIOR_LICENSE_PURPOSE) {
    return null;
  }
  const seats = juniorByUser.get(order.userId) ?? [];
  const applied = seats.filter((seat) => seat.appliedMerchantOids.includes(order.merchantOid));
  if (applied.length === 0) {
    return gap(order, "junior", "missing_subscription");
  }
  if (!applied.some((seat) => seat.status === "ACTIVE")) {
    return gap(order, "junior", "subscription_inactive");
  }
  return null;
}

function classifyCommerce(
  order: LicenseGapOrder,
  commerceByOwner: ReadonlyMap<string, readonly CommerceLicenseSeat[]>,
): LicenseGap | null {
  const seats = commerceByOwner.get(order.userId) ?? [];
  const applied = seats.filter((seat) => seat.appliedMerchantOids.includes(order.merchantOid));
  if (applied.length === 0) {
    return gap(order, "commerce", "missing_subscription");
  }
  if (!applied.some((seat) => seat.status === "ACTIVE")) {
    return gap(order, "commerce", "subscription_inactive");
  }
  return null;
}

function gap(
  order: LicenseGapOrder,
  product: LicenseGapProduct,
  reason: LicenseGapReason,
): LicenseGap {
  return {
    merchantOid: order.merchantOid,
    orderId: order.id,
    userId: order.userId,
    purpose: order.purpose,
    amountMinor: order.amountMinor,
    product,
    reason,
  };
}

/**
 * CLEARED lisans niyeti ile açık lisans. Cüzdan yüklemesi bu listeye girmez.
 * SUCCEEDED iade, eksik lisansı alarm dışına alır; sayı ayrıca döner.
 */
export function evaluateClearedLicenseGaps(snapshot: LicenseGapSnapshot): LicenseGapEvaluation {
  const academySeats = new Set(
    snapshot.academySeats.map((seat) => seatKey(seat.userId, seat.courseSlug)),
  );
  const juniorByUser = new Map<string, JuniorLicenseSeat[]>();
  for (const seat of snapshot.juniorSeats) {
    const list = juniorByUser.get(seat.userId) ?? [];
    list.push(seat);
    juniorByUser.set(seat.userId, list);
  }
  const commerceByOwner = new Map<string, CommerceLicenseSeat[]>();
  for (const seat of snapshot.commerceSeats) {
    const list = commerceByOwner.get(seat.ownerUserId) ?? [];
    list.push(seat);
    commerceByOwner.set(seat.ownerUserId, list);
  }
  const refunded = new Set(
    snapshot.refundedMerchantOids.map((oid) => oid.trim()).filter((oid) => oid.length > 0),
  );
  const careerPublishedOids = new Set(
    (snapshot.careerPublicationSeats ?? [])
      .map((seat) => seat.merchantOid.trim())
      .filter((oid) => oid.length > 0),
  );
  const hostedAppliedOids = new Set(
    (snapshot.hostedSiteAppliedOids ?? []).map((oid) => oid.trim()).filter((oid) => oid.length > 0),
  );
  const tezgahAppliedOids = new Set(
    (snapshot.tezgahAppliedOids ?? []).map((oid) => oid.trim()).filter((oid) => oid.length > 0),
  );
  const gaps: LicenseGap[] = [];
  const compensated: LicenseGap[] = [];
  for (const order of snapshot.orders) {
    if (!isClearedLicensePurpose(order.purpose)) {
      continue;
    }
    const missing = classifyOrder(
      order,
      academySeats,
      juniorByUser,
      commerceByOwner,
      careerPublishedOids,
      hostedAppliedOids,
      tezgahAppliedOids,
    );
    if (!missing) {
      continue;
    }
    if (refunded.has(order.merchantOid.trim())) {
      compensated.push(missing);
      continue;
    }
    gaps.push(missing);
  }
  return { gaps, compensated };
}

export function logLicenseGapScan(
  evaluation: LicenseGapEvaluation,
  requestId: string,
): void {
  for (const row of evaluation.gaps) {
    logEvent({
      level: "error",
      event: "license.gap",
      requestId,
      userId: row.userId,
      merchantOid: row.merchantOid,
      orderId: row.orderId,
      amountMinor: row.amountMinor,
      purpose: row.purpose,
      reason: row.reason,
      action: row.product,
      applied: false,
    });
  }
  logEvent({
    level: evaluation.gaps.length > 0 ? "error" : "info",
    event: "license.gap.scan",
    requestId,
    reason: evaluation.gaps.length > 0 ? "missing_license" : "matched",
    action: String(evaluation.gaps.length),
    applied: false,
  });
  if (evaluation.compensated.length > 0 && evaluation.gaps.length === 0) {
    logEvent({
      level: "info",
      event: "license.gap.scan",
      requestId,
      reason: "refunded_unlicensed",
      action: String(evaluation.compensated.length),
      applied: false,
    });
  }
}

/**
 * Eksik lisansı `payment_anomalies.kind = license_gap` olarak yazar.
 * Parmak izi aynı siparişi ikinci kez satır yapmaz. Bakiye değişmez.
 */
export async function runLicenseGapScan(
  ports: LicenseGapPorts,
  requestId: string = "license-gap",
): Promise<LicenseGapScanResult> {
  const snapshot = await ports.loadSnapshot();
  const evaluation = evaluateClearedLicenseGaps(snapshot);
  let anomaliesWritten = 0;
  for (const row of evaluation.gaps) {
    const recorded = await recordPaymentAnomaly(ports.anomalies, {
      kind: "license_gap",
      merchantOid: row.merchantOid,
      expectedMinor: row.amountMinor,
      reportedMinor: 0,
      orderId: row.orderId,
      requestId,
      detail: {
        product: row.product,
        reason: row.reason,
        purpose: row.purpose,
      },
    });
    if (recorded.inserted) {
      anomaliesWritten += 1;
    }
  }
  logLicenseGapScan(evaluation, requestId);
  return {
    clearedLicenseOrders: snapshot.orders.filter((order) =>
      isClearedLicensePurpose(order.purpose),
    ).length,
    gaps: evaluation.gaps.length,
    compensated: evaluation.compensated.length,
    anomaliesWritten,
  };
}
