import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/kernel/db";
import type { CheckoutLegalConsent } from "@/lib/kernel/legal/checkout-consent";
import { logEvent } from "@/lib/kernel/observability/log";
import {
  placeSingleCatalogPurchase,
  type SinglePurchaseResult,
} from "@/lib/kernel/payments/single-purchase-checkout";
import {
  computeHostedSiteGrant,
  HOSTED_SITE_CATALOG_MODULE,
  HOSTED_SITE_PLANS,
  HOSTED_SITE_RETURN_DESK,
  hostedSiteOrderPurpose,
  hostedSiteTierRank,
  parseHostedSiteOrderPurpose,
} from "@/lib/tezgah/hosting/plans";
import {
  isHostedSiteLive,
  isHostedSiteSlug,
  type HostedSiteTier,
} from "@/lib/tezgah/hosting/site-gate";

/**
 * Barındırılan site aylık yayın aboneliği — kasa (PayTR) ve teslim.
 *
 * Akış: `placeHostedSiteCheckout` → `placeSingleCatalogPurchase` (tutar yalnız katalog satırından,
 * `tezgah/hosted-{tier}`; satır yoksa 422) → PayTR CLEARED → `fulfillHostedSiteOrder` (Tezgâh
 * lisans kancası: webhook, Inngest, cron ve ops CLI aynı kancayı çalıştırır).
 *
 * Teslim **atomiktir ve idempotenttir**: site satırı `FOR UPDATE` ile kilitlenir; durum, katman,
 * bitiş ve revizyon hakkı tek `UPDATE` ile yazılır; sipariş `applied_merchant_oids` listesine aynı
 * işlemde eklenir. Aynı `merchantOid` ikinci kez süre veya hak açmaz.
 */

export { HOSTED_SITE_RETURN_DESK };

export type HostedSiteCheckoutInput = {
  userId: string;
  email: string;
  slug: string;
  tier: HostedSiteTier;
  idempotencyKey: string;
  userIp: string;
  consent: CheckoutLegalConsent;
};

export type HostedSiteCheckoutResult =
  | SinglePurchaseResult
  | { ok: false; status: 403 | 404 | 409 | 422; error: string };

/**
 * Sahiplik (IDOR) kapısı site satırında: başkasının sitesi için ödeme açılmaz (404).
 * Askıdaki site 403. Yayında iken daha düşük pakete geçiş 409 (üst paket düşürülmez).
 */
export async function placeHostedSiteCheckout(
  input: HostedSiteCheckoutInput,
  now: Date = new Date(),
): Promise<HostedSiteCheckoutResult> {
  if (!isHostedSiteSlug(input.slug)) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  const site = await getPrisma().hostedSite.findFirst({
    where: { slug: input.slug, userId: input.userId },
    select: {
      id: true,
      status: true,
      tier: true,
      publishedHtml: true,
      subscriptionEndsAt: true,
    },
  });
  if (!site) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  if (site.status === "suspended") {
    return { ok: false, status: 403, error: "Bu site askıya alındı. Destek ile iletişime geç." };
  }
  if (!site.publishedHtml) {
    return { ok: false, status: 422, error: "Yayınlanacak site içeriği yok." };
  }
  if (isHostedSiteLive(site, now) && hostedSiteTierRank(site.tier) > hostedSiteTierRank(input.tier)) {
    return {
      ok: false,
      status: 409,
      error: "Sitende daha üst bir yayın paketi aktif. Aynı pakette yenileyebilir veya yükseltebilirsin.",
    };
  }
  const plan = HOSTED_SITE_PLANS[input.tier];
  return placeSingleCatalogPurchase({
    userId: input.userId,
    email: input.email,
    moduleKey: HOSTED_SITE_CATALOG_MODULE,
    unitKey: plan.unitKey,
    purpose: hostedSiteOrderPurpose(input.tier, site.id),
    basketName: `Tezgâh ${plan.label} (30 gün)`,
    returnDesk: HOSTED_SITE_RETURN_DESK,
    idempotencyKey: input.idempotencyKey,
    userIp: input.userIp,
    consent: input.consent,
  });
}

/* ───────── Teslim ───────── */

export type HostedSiteFulfillOrder = {
  userId: string;
  merchantOid: string;
  purpose: string;
  amountMinor: number;
  currencyCode: string;
  status: string;
};

export type FulfillHostedSiteResult = { applied: boolean; reason: string };

function readOidList(raw: string): string[] {
  if (!raw.trim()) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string" && item.length > 0)
      : [];
  } catch {
    return [];
  }
}

/**
 * CLEARED sipariş → `status = "active"`, `tier`, `subscriptionEndsAt`, `revisionQuotaRemaining`
 * tek işlemde. Süre ve hak hesabı `computeHostedSiteGrant`tadır (uzatma mevcut bitişe +30 gün).
 *
 * Sipariş sahibi site sahibi değilse teslim yok (`site_not_found`). Askıdaki site açılmaz
 * (`suspended`); bu iki durumda para alınmış olur ve lisans-boşluğu taraması
 * (`license-gap`, ürün `hosted`) operatöre alarm verir.
 */
export async function fulfillHostedSiteOrder(
  order: HostedSiteFulfillOrder,
  now: Date = new Date(),
): Promise<FulfillHostedSiteResult> {
  if (order.status !== "CLEARED" || order.currencyCode !== "TRY") {
    return { applied: false, reason: "not_cleared" };
  }
  const intent = parseHostedSiteOrderPurpose(order.purpose);
  if (!intent) {
    return { applied: false, reason: "unparsed_purpose" };
  }
  const result = await getPrisma().$transaction(async (tx): Promise<FulfillHostedSiteResult> => {
    const locked = await tx.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT id FROM hosted_sites WHERE id = ${intent.siteId} AND user_id = ${order.userId} FOR UPDATE`,
    );
    if (locked.length === 0) {
      return { applied: false, reason: "site_not_found" };
    }
    const site = await tx.hostedSite.findUnique({
      where: { id: intent.siteId },
      select: {
        status: true,
        tier: true,
        publishedHtml: true,
        subscriptionEndsAt: true,
        revisionQuotaRemaining: true,
        appliedMerchantOids: true,
      },
    });
    if (!site) {
      return { applied: false, reason: "site_not_found" };
    }
    const applied = readOidList(site.appliedMerchantOids);
    if (applied.includes(order.merchantOid)) {
      return { applied: false, reason: "already_applied" };
    }
    if (site.status === "suspended") {
      return { applied: false, reason: "suspended" };
    }
    if (!site.publishedHtml) {
      return { applied: false, reason: "no_published_html" };
    }
    const grant = computeHostedSiteGrant(site, intent.tier, now);
    await tx.hostedSite.update({
      where: { id: intent.siteId },
      data: {
        status: grant.status,
        tier: grant.tier,
        subscriptionEndsAt: grant.subscriptionEndsAt,
        revisionQuotaRemaining: grant.revisionQuotaRemaining,
        appliedMerchantOids: JSON.stringify([...applied, order.merchantOid]),
      },
    });
    return { applied: true, reason: "subscription_extended" };
  });
  logEvent({
    level: result.applied ? "info" : "warn",
    event: "tezgah.hosted_site.fulfill",
    userId: order.userId,
    merchantOid: order.merchantOid,
    purpose: order.purpose,
    applied: result.applied,
    reason: result.reason,
  });
  return result;
}
