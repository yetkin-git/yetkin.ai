import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { isHostedSiteLive, isHostedSiteSlug } from "@/lib/tezgah/hosting/site-gate";

/**
 * Sahip yayını aç/kapa: `active` ↔ `draft`. Abonelik süresi ve HTML silinmez;
 * yalnız kamu kapısı (`isHostedSiteLive`) kapanır/açılır. Askıdaki siteye dokunulmaz.
 * Başkasının sitesi 404 (IDOR). Cüzdan ve defter yazılmaz.
 */

export type SetHostedSiteVisibilityInput = {
  userId: string;
  slug: string;
  /** `true` → Tekrar Yayına Al; `false` → Yayından Kaldır */
  published: boolean;
};

export type SetHostedSiteVisibilityResult =
  | {
      ok: true;
      slug: string;
      status: string;
      live: boolean;
      published: boolean;
    }
  | { ok: false; status: 400 | 403 | 404 | 422; error: string };

export async function setHostedSiteVisibility(
  input: SetHostedSiteVisibilityInput,
  now: Date = new Date(),
): Promise<SetHostedSiteVisibilityResult> {
  if (!isHostedSiteSlug(input.slug)) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  const prisma = getPrisma();
  const site = await prisma.hostedSite.findFirst({
    where: { slug: input.slug, userId: input.userId },
    select: {
      id: true,
      slug: true,
      status: true,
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

  if (!input.published) {
    if (site.status === "draft") {
      return {
        ok: true,
        slug: site.slug,
        status: "draft",
        live: false,
        published: false,
      };
    }
    const row = await prisma.hostedSite.update({
      where: { id: site.id },
      data: { status: "draft" },
      select: {
        slug: true,
        status: true,
        publishedHtml: true,
        subscriptionEndsAt: true,
      },
    });
    return {
      ok: true,
      slug: row.slug,
      status: row.status,
      live: isHostedSiteLive(row, now),
      published: false,
    };
  }

  if (!site.publishedHtml) {
    return { ok: false, status: 422, error: "Yayınlanacak site içeriği yok." };
  }
  const subscriptionOk =
    site.subscriptionEndsAt !== null && site.subscriptionEndsAt.getTime() > now.getTime();
  if (!subscriptionOk) {
    return {
      ok: false,
      status: 403,
      error: "Abonelik süresi dolmuş. Tekrar yayına almak için önce yayın paketini yenile.",
    };
  }
  if (site.status === "active") {
    return {
      ok: true,
      slug: site.slug,
      status: "active",
      live: isHostedSiteLive(site, now),
      published: true,
    };
  }
  const row = await prisma.hostedSite.update({
    where: { id: site.id },
    data: { status: "active" },
    select: {
      slug: true,
      status: true,
      publishedHtml: true,
      subscriptionEndsAt: true,
    },
  });
  return {
    ok: true,
    slug: row.slug,
    status: row.status,
    live: isHostedSiteLive(row, now),
    published: true,
  };
}
