import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/kernel/db";
import {
  hasTezgahAdminBypass,
  sealTezgahHostingAdminAudit,
  TEZGAH_HOSTING_ADMIN_ENDS_AT,
} from "@/lib/tezgah/admin-bypass";
import { inspectHostedHtml } from "@/lib/tezgah/hosting/html-guard";
import {
  HOSTED_SITE_MAX_PER_USER,
  HOSTED_SITE_TOOL_KEYS,
  isHostedSiteLive,
  isHostedSiteSlug,
  isReservedHostedSiteSlug,
  type HostedSiteToolKey,
} from "@/lib/tezgah/hosting/site-gate";
import { extractSiteMetaFromHtml, parseSiteMeta, type SiteMeta } from "@/lib/tezgah/hosting/site-meta";

export { HOSTED_SITE_MAX_PER_USER };

export type PublishHostedSiteInput = {
  userId: string;
  outputId: string;
  slug: string;
  siteMeta?: SiteMeta;
  email?: string | null;
  emailConfirmedAt?: string | null;
};

export type PublishHostedSiteResult =
  | {
      ok: true;
      created: boolean;
      slug: string;
      path: string;
      toolKey: HostedSiteToolKey;
      tier: string;
      status: string;
      live: boolean;
      subscriptionEndsAt: string | null;
      /** Aynı slug ile mevcut kayıt güncellendiğinde `true`. */
      updatedExisting: boolean;
    }
  | { ok: false; status: number; error: string; existingSlug?: string };

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function isHostedToolKey(value: string): value is HostedSiteToolKey {
  return (HOSTED_SITE_TOOL_KEYS as readonly string[]).includes(value);
}

/**
 * Oturumlu kullanıcının kendi arşiv çıktısını (`dukkan` | `mobil`) seçilen slug ile yazar.
 *
 * - Çıktı yalnız sahibine açılır (IDOR: başkasının kaydı "bulunamadı").
 * - Slug başkasındaysa 409; kendindeyse yayındaki HTML güncellenir.
 * - Yeni site `draft` + `basit` doğar. **Yayına alma (`active`) ve abonelik süresi bu
 *   rotada yazılmaz**; ödeme adımı açar. Askıdaki site güncellenemez.
 * - Arşivden (yeniden) yayınlama bekleyen sohbet taslağını (`draft_html`) siler: taslak yalnız
 *   «Sitemi Güncelle» ile doğar ve onay bekleyen değişiklik anlamına gelir.
 * - Para, cüzdan ve defter yazılmaz.
 */
export async function publishHostedSite(
  input: PublishHostedSiteInput,
): Promise<PublishHostedSiteResult> {
  const slug = input.slug;
  if (!isHostedSiteSlug(slug) || isReservedHostedSiteSlug(slug)) {
    return { ok: false, status: 400, error: "Adres geçerli değil. Küçük harf, rakam ve tire kullan." };
  }
  const prisma = getPrisma();
  const output = await prisma.tezgahOutput.findFirst({
    where: { id: input.outputId, userId: input.userId },
    select: { toolKey: true, title: true, outputContent: true },
  });
  if (!output || !isHostedToolKey(output.toolKey)) {
    return { ok: false, status: 404, error: "Yayınlanacak site çıktısı bulunamadı." };
  }
  const verdict = inspectHostedHtml(output.outputContent);
  if (!verdict.ok) {
    return { ok: false, status: 422, error: verdict.reason };
  }
  const meta: SiteMeta = {
    ...extractSiteMetaFromHtml(output.outputContent),
    businessName: output.title.slice(0, 120),
    ...(input.siteMeta ?? {}),
  };
  const siteMeta = meta as Prisma.InputJsonValue;
  const html = output.outputContent;

  const existing = await prisma.hostedSite.findUnique({
    where: { slug },
    select: { id: true, userId: true, status: true },
  });
  if (existing && existing.userId !== input.userId) {
    return { ok: false, status: 409, error: "Bu adres kullanımda. Başka bir adres seç." };
  }
  if (existing && existing.status === "suspended") {
    return { ok: false, status: 403, error: "Bu site askıya alındı. Destek ile iletişime geç." };
  }
  if (!existing) {
    const owned = await prisma.hostedSite.findMany({
      where: { userId: input.userId },
      select: { slug: true, siteMeta: true },
      take: HOSTED_SITE_MAX_PER_USER + 1,
    });
    if (owned.length >= HOSTED_SITE_MAX_PER_USER) {
      return {
        ok: false,
        status: 403,
        error: `Site kotası doldu: en fazla ${HOSTED_SITE_MAX_PER_USER} site ekleyebilirsin. Yeni kopya açılmaz; mevcut bir sitenin adresini kullanarak güncelle.`,
      };
    }
    const businessName = meta.businessName?.trim();
    if (businessName) {
      const sameSource = owned.find((row) => {
        const rowMeta = parseSiteMeta(row.siteMeta);
        return rowMeta.businessName?.trim() === businessName;
      });
      if (sameSource) {
        return {
          ok: false,
          status: 409,
          existingSlug: sameSource.slug,
          error: `Bu işletme için zaten bir site var (yetkin.ai/v/${sameSource.slug}). Yeni kopya açılmaz; mevcut siteyi güncellemek için o adresi kullan.`,
        };
      }
    }
  }

  const adminBypass = hasTezgahAdminBypass({
    userId: input.userId,
    guest: false,
    email: input.email,
    emailConfirmedAt: input.emailConfirmedAt,
  });
  // Super Admin: PayTR satırı uydurulmaz; erişim katmanında active + uzak bitiş yazılır.
  const adminGrant = adminBypass
    ? {
        status: "active" as const,
        subscriptionEndsAt: TEZGAH_HOSTING_ADMIN_ENDS_AT,
        revisionQuotaRemaining: 999_999,
        tier: "kurumsal" as const,
      }
    : null;

  try {
    const row = existing
      ? await prisma.hostedSite.update({
          where: { id: existing.id },
          data: {
            toolKey: output.toolKey,
            publishedHtml: html,
            draftHtml: null,
            siteMeta,
            ...(adminGrant ?? {}),
          },
        })
      : await prisma.hostedSite.create({
          data: {
            userId: input.userId,
            toolKey: output.toolKey,
            slug,
            publishedHtml: html,
            draftHtml: null,
            siteMeta,
            ...(adminGrant ?? {}),
          },
        });
    if (adminGrant) {
      await sealTezgahHostingAdminAudit({
        actorUserId: input.userId,
        action: "tezgah.hosting.publish",
        target: row.slug,
        detail: existing ? "admin_republish_active" : "admin_publish_active",
      });
    }
    return {
      ok: true,
      created: !existing,
      updatedExisting: Boolean(existing),
      slug: row.slug,
      path: `/v/${row.slug}`,
      toolKey: output.toolKey,
      tier: row.tier,
      status: row.status,
      live: isHostedSiteLive(row),
      subscriptionEndsAt: row.subscriptionEndsAt ? row.subscriptionEndsAt.toISOString() : null,
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, status: 409, error: "Bu adres kullanımda. Başka bir adres seç." };
    }
    throw error;
  }
}
