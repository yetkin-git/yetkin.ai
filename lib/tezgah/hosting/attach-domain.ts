import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { hasTezgahAdminBypass, sealTezgahHostingAdminAudit } from "@/lib/tezgah/admin-bypass";
import {
  attachDomainToVercel,
  domainDnsTargets,
  verifyDomainDns,
  type DomainDnsTargets,
} from "@/lib/tezgah/hosting/domain";
import { checkHostedSiteDomainGate } from "@/lib/tezgah/hosting/plans";
import { isHostedSiteSlug } from "@/lib/tezgah/hosting/site-gate";

export type AttachCustomDomainInput = {
  userId: string;
  slug: string;
  /** `normalizeCustomDomain` çıktısı. */
  domain: string;
  email?: string | null;
  emailConfirmedAt?: string | null;
};

export type AttachCustomDomainResult =
  | {
      ok: true;
      slug: string;
      domain: string;
      verified: boolean;
      method: "cname" | "a" | null;
      targets: DomainDnsTargets;
      provider: "vercel" | "none" | "failed";
      providerError?: string;
    }
  | { ok: false; status: number; error: string; code?: "not_active" | "upgrade_required" };

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Site sahibinin `custom_domain` kaydını oluşturur ve DNS (CNAME/A) doğrular.
 *
 * - Abonelik kilidi (`checkHostedSiteDomainGate`): yalnız `status = active`, süresi dolmamış ve
 *   `tier` `standart` | `kurumsal`. Aksi 403 (`upgrade_required` | `not_active`); kayıt yazılmaz.
 * - Alan adı başka sitede kayıtlıysa 409 (tekil dizin; sahiplik karışmaz).
 * - Vercel anahtarları (`VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`) varsa alan adı projeye eklenir.
 * - `domain_verified` yalnız DNS doğrulaması geçince true olur; geçmezse kayıt durur,
 *   kullanıcı DNS'i düzeltip aynı rotayı yeniden çağırır (idempotent).
 * - Alan adı değişirse eski doğrulama sıfırlanır.
 */
export async function attachCustomDomain(
  input: AttachCustomDomainInput,
  now: Date = new Date(),
): Promise<AttachCustomDomainResult> {
  if (!isHostedSiteSlug(input.slug)) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  const prisma = getPrisma();
  const site = await prisma.hostedSite.findFirst({
    where: { slug: input.slug, userId: input.userId },
    select: {
      id: true,
      status: true,
      tier: true,
      subscriptionEndsAt: true,
      customDomain: true,
      domainVerified: true,
    },
  });
  if (!site) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  if (site.status === "suspended") {
    return { ok: false, status: 403, error: "Bu site askıya alındı. Destek ile iletişime geç." };
  }
  // Abonelik kilidi: yalnız aktif + standart/kurumsal. Basit paket yükseltme uyarısı alır.
  // Super Admin erişim katmanında bypass (PayTR satırı uydurulmaz).
  const adminBypass = hasTezgahAdminBypass({
    userId: input.userId,
    guest: false,
    email: input.email,
    emailConfirmedAt: input.emailConfirmedAt,
  });
  const gate = checkHostedSiteDomainGate(site, now);
  if (!gate.ok && !adminBypass) {
    return { ok: false, status: 403, error: gate.message, code: gate.reason };
  }
  const taken = await prisma.hostedSite.findFirst({
    where: { customDomain: input.domain, NOT: { id: site.id } },
    select: { id: true },
  });
  if (taken) {
    return { ok: false, status: 409, error: "Bu alan adı başka bir sitede kayıtlı." };
  }

  const provider = await attachDomainToVercel(input.domain);
  const targets = domainDnsTargets();
  const dns = await verifyDomainDns(input.domain, targets);
  const sameDomain = site.customDomain === input.domain;
  // Zaten doğrulanmış aynı alan adı, geçici bir DNS arızasında düşürülmez.
  const keepVerified = sameDomain && site.domainVerified;
  const verified = dns.verified || keepVerified;

  try {
    await prisma.hostedSite.update({
      where: { id: site.id },
      data: {
        customDomain: input.domain,
        domainVerified: verified,
        domainVerifiedAt: verified ? (keepVerified ? undefined : now) : null,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, status: 409, error: "Bu alan adı başka bir sitede kayıtlı." };
    }
    throw error;
  }

  if (adminBypass) {
    await sealTezgahHostingAdminAudit({
      actorUserId: input.userId,
      action: "tezgah.hosting.domain",
      target: input.slug,
      detail: verified ? "admin_domain_verified" : "admin_domain_pending_dns",
    });
  }

  return {
    ok: true,
    slug: input.slug,
    domain: input.domain,
    verified,
    method: dns.verified ? dns.method : null,
    targets,
    provider: !provider.attempted ? "none" : provider.ok ? "vercel" : "failed",
    ...(provider.attempted && !provider.ok ? { providerError: provider.error } : {}),
  };
}
