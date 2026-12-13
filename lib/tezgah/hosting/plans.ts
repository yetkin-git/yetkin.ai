/**
 * Barındırılan site yayın paketleri — saf kurallar (DB, ağ, zaman kaynağı ve fiyat yok).
 *
 * Fiyat **burada yoktur**: tutar katalog satırından (`tezgah/hosted-{tier}`) okunur;
 * satır yoksa tahsilat başlamaz (ANAYASA A1: fiyat uydurulmaz). Bu dosya yalnız
 * "pakette ne var" sorusunu cevaplar: aylık revizyon hakkı ve özellik kapıları.
 *
 * Dönem 30 gündür, otomatik yenileme yoktur. Her ödeme bir dönem satın alır.
 */

import { HOSTED_SITE_TIERS, type HostedSiteTier } from "@/lib/tezgah/hosting/site-gate";

/** Bir ödeme = 30 günlük yayın. Uzatma mevcut bitişe eklenir. */
export const HOSTED_SITE_PERIOD_DAYS = 30;
export const HOSTED_SITE_PERIOD_MS = HOSTED_SITE_PERIOD_DAYS * 24 * 60 * 60 * 1000;

/** Katalog modülü ve birim öneki: `tezgah/hosted-basit|standart|kurumsal`. */
export const HOSTED_SITE_CATALOG_MODULE = "tezgah" as const;
export const HOSTED_SITE_CATALOG_UNIT_PREFIX = "hosted-" as const;

/** PayTR tarayıcı dönüşü — yayın tahsilatı Sitelerim masasına iner. */
export const HOSTED_SITE_RETURN_DESK = "sitelerim" as const;

export type HostedSitePlan = {
  tier: HostedSiteTier;
  /** Kullanıcıya görünen ad. */
  label: string;
  /** Katalog birimi. */
  unitKey: string;
  /** Her dönem açılan sohbet revizyon hakkı. */
  monthlyRevisionQuota: number;
  /** Özel alan adı (`custom_domain`) bağlama. */
  customDomain: boolean;
  /** SEO/Schema (JSON-LD) desteği. */
  seoSchema: boolean;
  /** Kısa özellik cümleleri (arayüz). Fiyat içermez. */
  features: readonly string[];
};

export const HOSTED_SITE_PLANS: Readonly<Record<HostedSiteTier, HostedSitePlan>> = {
  basit: {
    tier: "basit",
    label: "Basit Yayın",
    unitKey: "hosted-basit",
    monthlyRevisionQuota: 5,
    customDomain: false,
    seoSchema: false,
    features: ["yetkin.ai/v/adres yayını", "Ayda 5 sohbet revizyonu"],
  },
  standart: {
    tier: "standart",
    label: "Standart Yayın",
    unitKey: "hosted-standart",
    monthlyRevisionQuota: 15,
    customDomain: true,
    seoSchema: false,
    features: ["yetkin.ai/v/adres yayını", "Özel alan adı", "Ayda 15 sohbet revizyonu"],
  },
  kurumsal: {
    tier: "kurumsal",
    label: "Site Yayını Kurumsal",
    unitKey: "hosted-kurumsal",
    monthlyRevisionQuota: 40,
    customDomain: true,
    seoSchema: true,
    features: [
      "yetkin.ai/v/adres yayını",
      "Özel alan adı",
      "SEO ve Schema desteği",
      "Ayda 40 sohbet revizyonu",
    ],
  },
};

const TIER_RANK: Readonly<Record<HostedSiteTier, number>> = { basit: 1, standart: 2, kurumsal: 3 };

export function isHostedSiteTier(value: unknown): value is HostedSiteTier {
  return typeof value === "string" && (HOSTED_SITE_TIERS as readonly string[]).includes(value);
}

export function hostedSitePlan(tier: string): HostedSitePlan | null {
  return isHostedSiteTier(tier) ? HOSTED_SITE_PLANS[tier] : null;
}

export function hostedSiteTierRank(tier: string): number {
  return isHostedSiteTier(tier) ? TIER_RANK[tier] : 0;
}

/** Yalnız `standart` ve `kurumsal` özel alan adı bağlayabilir. */
export function tierAllowsCustomDomain(tier: string): boolean {
  const plan = hostedSitePlan(tier);
  return plan !== null && plan.customDomain;
}

/** Yalnız `kurumsal` JSON-LD (Schema) taşıyabilir. */
export function tierAllowsSeoSchema(tier: string): boolean {
  const plan = hostedSitePlan(tier);
  return plan !== null && plan.seoSchema;
}

/* ───────── Ödeme niyeti: `hosted-site:{tier}:{siteId}` ───────── */

export const HOSTED_SITE_ORDER_PURPOSE_PREFIX = "hosted-site:" as const;

/** Site kimliği `cuid` biçimidir; niyet dizgisi başka karakter taşımaz. */
const SITE_ID_RE = /^[A-Za-z0-9_-]{8,40}$/;

export function hostedSiteOrderPurpose(tier: HostedSiteTier, siteId: string): string {
  return `${HOSTED_SITE_ORDER_PURPOSE_PREFIX}${tier}:${siteId}`;
}

export function parseHostedSiteOrderPurpose(
  purpose: string | null | undefined,
): { tier: HostedSiteTier; siteId: string } | null {
  if (!purpose || !purpose.startsWith(HOSTED_SITE_ORDER_PURPOSE_PREFIX)) {
    return null;
  }
  const rest = purpose.slice(HOSTED_SITE_ORDER_PURPOSE_PREFIX.length);
  const colon = rest.indexOf(":");
  if (colon <= 0) {
    return null;
  }
  const tier = rest.slice(0, colon);
  const siteId = rest.slice(colon + 1);
  if (!isHostedSiteTier(tier) || !SITE_ID_RE.test(siteId)) {
    return null;
  }
  return { tier, siteId };
}

/* ───────── Abonelik hesabı (saf) ───────── */

export type HostedSiteSubscriptionState = {
  status: string;
  tier: string;
  subscriptionEndsAt: Date | null;
  revisionQuotaRemaining: number;
};

export type HostedSiteSubscriptionGrant = {
  status: "active";
  tier: HostedSiteTier;
  subscriptionEndsAt: Date;
  revisionQuotaRemaining: number;
};

/**
 * Bir ödemenin sonucu.
 *
 * - Süre: ilk alım `now + 30 gün`; yayında iken uzatma **mevcut bitişe** +30 gün.
 *   Süresi dolmuş veya hiç açılmamış site `now`dan başlar (geçmiş bitişe eklenmez).
 * - Revizyon hakkı: yayındaki sitede kalan hak **taşınır** ve yeni dönemin hakkı eklenir
 *   (erken yenileme hak yakmaz). Süresi dolmuş sitenin eski hakkı taşınmaz.
 * - Katman: yayındaki sitede daha üst paket **düşürülmez** (ödenen paket daha düşükse
 *   üst katman kalır; kasa bu durumu zaten 409 ile keser, burası ikinci savunmadır).
 */
export function computeHostedSiteGrant(
  current: HostedSiteSubscriptionState,
  purchasedTier: HostedSiteTier,
  now: Date,
): HostedSiteSubscriptionGrant {
  const live =
    current.status === "active" &&
    current.subscriptionEndsAt !== null &&
    current.subscriptionEndsAt.getTime() > now.getTime();
  const base = live && current.subscriptionEndsAt ? current.subscriptionEndsAt : now;
  const tier =
    live && hostedSiteTierRank(current.tier) > hostedSiteTierRank(purchasedTier) && isHostedSiteTier(current.tier)
      ? current.tier
      : purchasedTier;
  const carried = live ? Math.max(0, current.revisionQuotaRemaining) : 0;
  return {
    status: "active",
    tier,
    subscriptionEndsAt: new Date(base.getTime() + HOSTED_SITE_PERIOD_MS),
    revisionQuotaRemaining: carried + HOSTED_SITE_PLANS[purchasedTier].monthlyRevisionQuota,
  };
}

/* ───────── Özel alan adı kapısı ───────── */

export type HostedSiteDomainGate =
  | { ok: true }
  | { ok: false; reason: "not_active" | "upgrade_required"; message: string };

export const HOSTED_SITE_DOMAIN_NOT_ACTIVE_MESSAGE =
  "Özel alan adı için yayın aboneliğin aktif olmalı. Önce yayın paketi başlat.";
export const HOSTED_SITE_DOMAIN_UPGRADE_MESSAGE =
  "Özel alan adı Standart veya Site Yayını Kurumsal paketinde. Basit paketten yükselt.";

/**
 * Özel alan adı bağlama kapısı: yalnız `status === "active"`, abonelik süresi dolmamış
 * ve `tier` `standart` | `kurumsal` olan site. Aboneliği bitmiş aktif görünen satır da
 * geçemez (durum kendiliğinden `draft`e dönmez; süre kapısı burada tekrar okunur).
 */
export function checkHostedSiteDomainGate(
  site: { status: string; tier: string; subscriptionEndsAt: Date | null },
  now: Date = new Date(),
): HostedSiteDomainGate {
  const live =
    site.status === "active" &&
    site.subscriptionEndsAt !== null &&
    site.subscriptionEndsAt.getTime() > now.getTime();
  if (!live) {
    return { ok: false, reason: "not_active", message: HOSTED_SITE_DOMAIN_NOT_ACTIVE_MESSAGE };
  }
  if (!tierAllowsCustomDomain(site.tier)) {
    return { ok: false, reason: "upgrade_required", message: HOSTED_SITE_DOMAIN_UPGRADE_MESSAGE };
  }
  return { ok: true };
}
