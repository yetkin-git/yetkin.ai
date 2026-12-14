import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/kernel/db";
import { isHostedSiteSlug } from "@/lib/tezgah/hosting/site-gate";
import { parseSiteMeta, type SiteMeta } from "@/lib/tezgah/hosting/site-meta";

/**
 * Sahibin SEO başlık/açıklama güncellemesi. Yalnız `userId` + `slug` eşleşen satır
 * (IDOR kapısı). HTML gövdesine dokunmaz; kamu `generateMetadata` + JSON-LD okur.
 */

export type UpdateHostedSiteMetaInput = {
  userId: string;
  slug: string;
  title?: string;
  description?: string;
};

export type UpdateHostedSiteMetaResult =
  | { ok: true; slug: string; siteMeta: SiteMeta }
  | { ok: false; status: 400 | 404; error: string };

export async function updateHostedSiteMeta(
  input: UpdateHostedSiteMetaInput,
): Promise<UpdateHostedSiteMetaResult> {
  if (!isHostedSiteSlug(input.slug)) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  if (input.title === undefined && input.description === undefined) {
    return {
      ok: false,
      status: 400,
      error: "SEO başlığı veya açıklamasından en az birini gönder.",
    };
  }

  const prisma = getPrisma();
  const site = await prisma.hostedSite.findFirst({
    where: { slug: input.slug, userId: input.userId },
    select: { id: true, slug: true, siteMeta: true },
  });
  if (!site) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }

  const next: SiteMeta = { ...parseSiteMeta(site.siteMeta) };
  if (input.title !== undefined) {
    const title = input.title.trim().slice(0, 120);
    if (title.length > 0) {
      next.title = title;
    } else {
      delete next.title;
    }
  }
  if (input.description !== undefined) {
    const description = input.description.trim().slice(0, 300);
    if (description.length > 0) {
      next.description = description;
    } else {
      delete next.description;
    }
  }

  await prisma.hostedSite.update({
    where: { id: site.id },
    data: { siteMeta: next as Prisma.InputJsonValue },
  });

  return { ok: true, slug: site.slug, siteMeta: next };
}
