import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { isPlatformHost, normalizeCustomDomain } from "@/lib/tezgah/hosting/custom-domain";

/**
 * Kenar özel alan adı eşleştirmesi (`proxy.ts`).
 *
 * `Host` platform alan adı değilse ve doğrulanmış bir `custom_domain` ile eşleşirse
 * slug döner; kenar isteği `/v/[slug]` rotasına yeniden yazar. Eşleşme yoksa `null`:
 * istek normal akışına devam eder. DB okunamazsa da `null` (fail-open; platform ayakta kalır).
 * Yayın kapısı (aktif + abonelik) burada değil, sayfadadır: süresi dolmuş siteye
 * ziyaretçi "yayında değil" ekranı görür.
 */
export async function resolveVerifiedCustomDomainSlug(hostname: string): Promise<string | null> {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host || isPlatformHost(host)) {
    return null;
  }
  const domain = normalizeCustomDomain(host);
  if (!domain) {
    return null;
  }
  try {
    const row = await getPrisma().hostedSite.findFirst({
      where: { customDomain: domain, domainVerified: true },
      select: { slug: true },
    });
    return row?.slug ?? null;
  } catch {
    return null;
  }
}
