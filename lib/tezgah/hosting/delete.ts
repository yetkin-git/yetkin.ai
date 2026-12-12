import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { isHostedSiteSlug } from "@/lib/tezgah/hosting/site-gate";

/**
 * Sahibin sitesini kalıcı siler. Satır tamamen düşer; `slug` unique kilidi serbest kalır.
 * Başkasının sitesi 404 (IDOR). Cüzdan ve defter yazılmaz.
 */

export type DeleteHostedSiteInput = {
  userId: string;
  slug: string;
};

export type DeleteHostedSiteResult =
  | { ok: true; slug: string; deleted: true }
  | { ok: false; status: 400 | 404; error: string };

export async function deleteHostedSite(
  input: DeleteHostedSiteInput,
): Promise<DeleteHostedSiteResult> {
  if (!isHostedSiteSlug(input.slug)) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  const prisma = getPrisma();
  const site = await prisma.hostedSite.findFirst({
    where: { slug: input.slug, userId: input.userId },
    select: { id: true, slug: true },
  });
  if (!site) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  await prisma.hostedSite.delete({ where: { id: site.id } });
  return { ok: true, slug: site.slug, deleted: true };
}
