import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { isHostedSiteSlug } from "@/lib/tezgah/hosting/site-gate";

/**
 * Barındırılan site okumaları (sunucu, Prisma). Kamu okuması burada, PostgREST'ten değil.
 * Yayın kapısı (`isHostedSiteLive`) çağıranındır; bu modül yalnız satırı getirir.
 */

export type PublicHostedSiteRow = {
  slug: string;
  toolKey: string;
  status: string;
  publishedHtml: string | null;
  subscriptionEndsAt: Date | null;
  siteMeta: unknown;
};

/** Slug biçimi geçersizse DB'ye gidilmez. DB okunamazsa `"unknown"` (sayfa dürüstçe söyler). */
export async function loadPublicHostedSite(
  slug: string,
): Promise<PublicHostedSiteRow | null | "unknown"> {
  if (!isHostedSiteSlug(slug)) {
    return null;
  }
  try {
    return await getPrisma().hostedSite.findUnique({
      where: { slug },
      select: {
        slug: true,
        toolKey: true,
        status: true,
        publishedHtml: true,
        subscriptionEndsAt: true,
        siteMeta: true,
      },
    });
  } catch {
    return "unknown";
  }
}
