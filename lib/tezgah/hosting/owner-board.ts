import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { readBillingInfo } from "@/lib/kernel/identity/billing-info-write";
import { createPrismaBillingInfoStore } from "@/lib/kernel/identity/prisma-billing-info-store";
import { formatAmountMinorAsWholeTry } from "@/lib/yetkinhibe/format-amount";
import {
  HOSTED_SITE_PLANS,
  tierAllowsCustomDomain,
} from "@/lib/tezgah/hosting/plans";
import {
  HOSTED_SITE_MAX_PER_USER,
  HOSTED_SITE_TIERS,
  type HostedSiteTier,
} from "@/lib/tezgah/hosting/site-gate";
import { parseSiteMeta } from "@/lib/tezgah/hosting/site-meta";
import { readTezgahCatalogAmount } from "@/lib/tezgah/paid-lane";

/**
 * Site sahibinin yönetim panosu verisi (sunucu, Prisma). Yalnız oturum sahibinin satırları:
 * her sorgu `userId` ile sınırlıdır (IDOR). Fiyat yalnız katalogdan okunur; satır yoksa
 * paket «kapalı» görünür ve tutar basılmaz.
 */

export type OwnerSiteView = {
  id: string;
  slug: string;
  title: string;
  /** SEO sayfa başlığı (`site_meta.title`). */
  seoTitle: string;
  /** SEO meta açıklama (`site_meta.description`). */
  seoDescription: string;
  toolKey: string;
  tier: string;
  status: string;
  live: boolean;
  subscriptionEndsAt: string | null;
  revisionQuotaRemaining: number;
  customDomain: string | null;
  domainVerified: boolean;
  /** Bu paket özel alan adı bağlayabilir mi (statik paket kuralı). */
  domainAllowedByTier: boolean;
  /** Bekleyen sohbet taslağı (onay bekliyor). Yoksa `null`. */
  draftHtml: string | null;
};

export type OwnerOfferView = {
  tier: HostedSiteTier;
  label: string;
  features: readonly string[];
  open: boolean;
  priceLabel: string | null;
};

export type OwnerArchiveOutputView = { id: string; title: string; toolKey: string };

export type OwnerSiteQuota = {
  used: number;
  max: number;
};

export type OwnerBoard = {
  sites: OwnerSiteView[];
  offers: OwnerOfferView[];
  archive: OwnerArchiveOutputView[];
  billingReady: boolean;
  /** Hesap başına site kotası (mükerrer şişmeyi keser). */
  siteQuota: OwnerSiteQuota;
};

export async function loadHostedOwnerBoard(userId: string, now: Date = new Date()): Promise<OwnerBoard> {
  const prisma = getPrisma();
  const [rows, amounts, archive, billing] = await Promise.all([
    prisma.hostedSite.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        slug: true,
        toolKey: true,
        tier: true,
        status: true,
        draftHtml: true,
        siteMeta: true,
        subscriptionEndsAt: true,
        revisionQuotaRemaining: true,
        customDomain: true,
        domainVerified: true,
      },
    }),
    Promise.all(HOSTED_SITE_TIERS.map((tier) => readTezgahCatalogAmount(HOSTED_SITE_PLANS[tier].unitKey))),
    prisma.tezgahOutput.findMany({
      where: { userId, toolKey: { in: ["dukkan", "mobil"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, title: true, toolKey: true },
    }),
    readBillingInfo(createPrismaBillingInfoStore(), userId).catch(() => null),
  ]);
  const liveRows =
    rows.length === 0
      ? []
      : await prisma.hostedSite.findMany({
          where: {
            id: { in: rows.map((row) => row.id) },
            status: "active",
            subscriptionEndsAt: { gt: now },
            AND: [{ publishedHtml: { not: null } }, { publishedHtml: { not: "" } }],
          },
          select: { id: true },
        });
  const liveSiteIds = new Set(liveRows.map((row) => row.id));
  return {
    sites: rows.map((row) => {
      const meta = parseSiteMeta(row.siteMeta);
      return {
        id: row.id,
        slug: row.slug,
        title: meta.businessName ?? meta.title ?? row.slug,
        seoTitle: meta.title ?? "",
        seoDescription: meta.description ?? "",
        toolKey: row.toolKey,
        tier: row.tier,
        status: row.status,
        live: liveSiteIds.has(row.id),
        subscriptionEndsAt: row.subscriptionEndsAt ? row.subscriptionEndsAt.toISOString() : null,
        revisionQuotaRemaining: row.revisionQuotaRemaining,
        customDomain: row.customDomain,
        domainVerified: row.domainVerified,
        domainAllowedByTier: tierAllowsCustomDomain(row.tier),
        draftHtml: row.draftHtml,
      };
    }),
    offers: HOSTED_SITE_TIERS.map((tier, index) => {
      const amount = amounts[index];
      const plan = HOSTED_SITE_PLANS[tier];
      return {
        tier,
        label: plan.label,
        features: plan.features,
        open: amount != null,
        priceLabel: amount != null ? formatAmountMinorAsWholeTry(amount) : null,
      };
    }),
    archive,
    billingReady: billing != null,
    siteQuota: {
      used: rows.length,
      max: HOSTED_SITE_MAX_PER_USER,
    },
  };
}
