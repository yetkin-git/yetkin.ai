import "server-only";

import { invokeLlm, type InvokeLlmDeps } from "@/lib/kernel/ai/llm-gateway";
import { resolveProductModel } from "@/lib/kernel/ai/product-models";
import { AI_TOKEN_SOURCES } from "@/lib/kernel/ai/sources";
import { getPrisma } from "@/lib/kernel/db";
import { logEvent } from "@/lib/kernel/observability/log";
import { hasTezgahAdminBypass, sealTezgahHostingAdminAudit } from "@/lib/tezgah/admin-bypass";
import {
  HOSTED_REVISE_INPUT_MAX_BYTES,
  hostedReviseSystemPrompt,
  hostedReviseUserPrompt,
  sealRevisedHtml,
} from "@/lib/tezgah/hosting/revise-guard";
import { isHostedSiteSlug } from "@/lib/tezgah/hosting/site-gate";
import { extractSiteMetaFromHtml, parseSiteMeta } from "@/lib/tezgah/hosting/site-meta";

/**
 * Sohbetle canlı güncelleme: Önizle (`reviseHostedSite`) → Onayla ve Yayınla (`approveHostedRevision`).
 *
 * - Yalnız oturum sahibi, yalnız aktif ve süresi dolmamış site. Başkasının sitesi 404.
 * - Revizyon hakkı **önce atomik düşer** (`updateMany ... > 0`); LLM veya güvenlik kapısı
 *   başarısızsa hak geri yazılır. Hak sıfırsa LLM çağrılmaz.
 * - Taslak `draft_html`e yazılır; `published_html` değişmez. Canlı site yalnız onayda değişir.
 * - Taslak, yayın HTML kapısından (`inspectHostedHtml`) geçmeden yazılmaz; onayda **ikinci kez**
 *   geçer (satır sonradan bozulmuş olabilir).
 * - Cüzdan ve defter yazılmaz. Para abonelik adımındadır.
 */

export const HOSTED_REVISE_MAX_OUTPUT_TOKENS = 16_000;
export const HOSTED_REVISE_MODEL_ROLE = "DEEP_RESEARCH" as const;
const HOSTED_REVISE_FAIL_MESSAGE = "Güncelleme şu an hazırlanamadı. Hakkın korundu; biraz sonra yeniden dene.";

export type ReviseHostedSiteInput = {
  userId: string;
  slug: string;
  instruction: string;
  email?: string | null;
  emailConfirmedAt?: string | null;
};

export type ReviseHostedSiteResult =
  | {
      ok: true;
      slug: string;
      draftHtml: string;
      revisionQuotaRemaining: number;
    }
  | { ok: false; status: 402 | 403 | 404 | 422 | 503; error: string };

export type ReviseHostedSiteDeps = InvokeLlmDeps & {
  now?: () => Date;
  invoke?: typeof invokeLlm;
};

export async function reviseHostedSite(
  input: ReviseHostedSiteInput,
  deps: ReviseHostedSiteDeps = {},
): Promise<ReviseHostedSiteResult> {
  if (!isHostedSiteSlug(input.slug)) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  const now = deps.now?.() ?? new Date();
  const prisma = getPrisma();
  const site = await prisma.hostedSite.findFirst({
    where: { slug: input.slug, userId: input.userId },
    select: {
      id: true,
      status: true,
      tier: true,
      publishedHtml: true,
      draftHtml: true,
      subscriptionEndsAt: true,
    },
  });
  if (!site) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  if (site.status === "suspended") {
    return { ok: false, status: 403, error: "Bu site askıya alındı. Destek ile iletişime geç." };
  }
  const adminBypass = hasTezgahAdminBypass({
    userId: input.userId,
    guest: false,
    email: input.email,
    emailConfirmedAt: input.emailConfirmedAt,
  });
  const live =
    site.status === "active" &&
    site.subscriptionEndsAt !== null &&
    site.subscriptionEndsAt.getTime() > now.getTime();
  if (!live && !adminBypass) {
    return {
      ok: false,
      status: 403,
      error: "Sohbetle güncelleme için yayın aboneliğin aktif olmalı. Önce yayın paketi başlat.",
    };
  }
  // Çalışma tabanı: bekleyen taslak varsa onun üstüne, yoksa yayındaki sürümün üstüne.
  const base = site.draftHtml ?? site.publishedHtml;
  if (!base) {
    return { ok: false, status: 422, error: "Düzenlenecek site içeriği yok." };
  }
  if (new TextEncoder().encode(base).length > HOSTED_REVISE_INPUT_MAX_BYTES) {
    return {
      ok: false,
      status: 422,
      error: "Sayfa sohbetle düzenlenemeyecek kadar büyük. Siteyi yeniden oluşturup yayınla.",
    };
  }

  // Hakkı atomik düş. Sıfırsa hiçbir şey düşmez ve LLM çağrılmaz.
  // Super Admin sayaç düşürmez (sınırsız revizyon); IDOR iğnesi üye yolunda korunur.
  let adminSkipQuota = false;
  if (adminBypass) {
    adminSkipQuota = true;
    await sealTezgahHostingAdminAudit({
      actorUserId: input.userId,
      action: "tezgah.hosting.revise",
      target: input.slug,
      detail: "admin_revise_unlimited",
    });
  } else {
    const taken = await prisma.hostedSite.updateMany({
      where: {
        id: site.id,
        userId: input.userId,
        status: "active",
        subscriptionEndsAt: { gt: now },
        revisionQuotaRemaining: { gt: 0 },
      },
      data: { revisionQuotaRemaining: { decrement: 1 } },
    });
    if (taken.count === 0) {
      return {
        ok: false,
        status: 402,
        error: "Bu dönemin sohbet revizyon hakkı bitti. Yayın paketini yenileyince hak yeniden açılır.",
      };
    }
  }

  const refund = async (reason: string): Promise<void> => {
    if (adminSkipQuota) {
      return;
    }
    await prisma.hostedSite
      .updateMany({
        where: { id: site.id, userId: input.userId },
        data: { revisionQuotaRemaining: { increment: 1 } },
      })
      .catch(() => undefined);
    logEvent({
      level: "warn",
      event: "tezgah.hosted_site.revise.refund",
      userId: input.userId,
      reason,
      applied: false,
    });
  };

  const invoke = deps.invoke ?? invokeLlm;
  let llmText: string | null = null;
  try {
    const llm = await invoke(
      {
        role: HOSTED_REVISE_MODEL_ROLE,
        model: await resolveProductModel("textDeep"),
        system: hostedReviseSystemPrompt(site.tier),
        user: hostedReviseUserPrompt(base, input.instruction),
        temperature: 0.3,
        maxOutputTokens: HOSTED_REVISE_MAX_OUTPUT_TOKENS,
        maxAttempts: 1,
        timeoutMs: 90_000,
        rateLimit: {
          identifier: input.userId,
          scope: "tezgah",
          limit: 8,
          windowMs: 60_000,
        },
        billing: {
          userId: input.userId,
          source: AI_TOKEN_SOURCES.TEZGAH,
          recordUsage: true,
        },
      },
      deps,
    );
    llmText = llm?.text ?? null;
  } catch {
    llmText = null;
  }
  if (llmText === null) {
    await refund("llm_unavailable");
    return { ok: false, status: 503, error: HOSTED_REVISE_FAIL_MESSAGE };
  }

  const sealed = sealRevisedHtml(llmText, site.tier);
  if (!sealed.ok) {
    await refund("guard_rejected");
    return { ok: false, status: 422, error: `${sealed.reason} Hakkın korundu; talimatı değiştirip yeniden dene.` };
  }

  // Taslağı yaz. Abonelik bu arada bittiyse veya site askıya alındıysa yazma; hak geri döner.
  // Super Admin abonelik süresine bağlı değildir; askı hariç kendi sitesine yazar.
  const saved = await prisma.hostedSite.updateMany({
    where: adminSkipQuota
      ? {
          id: site.id,
          userId: input.userId,
          status: { not: "suspended" },
        }
      : {
          id: site.id,
          userId: input.userId,
          status: "active",
          subscriptionEndsAt: { gt: deps.now?.() ?? new Date() },
        },
    data: { draftHtml: sealed.html },
  });
  if (saved.count === 0) {
    await refund("site_not_active");
    return { ok: false, status: 403, error: "Site artık aktif değil. Hakkın korundu." };
  }
  const row = await prisma.hostedSite.findUnique({
    where: { id: site.id },
    select: { revisionQuotaRemaining: true },
  });
  logEvent({
    level: "info",
    event: "tezgah.hosted_site.revise",
    userId: input.userId,
    applied: true,
  });
  return {
    ok: true,
    slug: input.slug,
    draftHtml: sealed.html,
    revisionQuotaRemaining: row?.revisionQuotaRemaining ?? 0,
  };
}

/* ───────── Onay ───────── */

export type ApproveHostedRevisionInput = { userId: string; slug: string };

export type ApproveHostedRevisionResult =
  | { ok: true; slug: string; path: string }
  | { ok: false; status: 403 | 404 | 409 | 422; error: string };

/**
 * `draft_html` → `published_html`, ardından `draft_html` temizlenir. Karşılaştır-ve-yaz:
 * güncelleme yalnız satırdaki taslak okunan taslakla aynıysa yazılır; yarış kaybı 409 verir.
 * Canlı site anında yeni haliyle görünür (`/v/[slug]` her istekte okunur).
 * Askıdaki site onaylanamaz. Abonelik bitmişse yayın zaten kapalıdır; yeni sürüm yayın
 * kapısı açıldığında görünür, ek hak düşmez.
 */
export async function approveHostedRevision(
  input: ApproveHostedRevisionInput,
): Promise<ApproveHostedRevisionResult> {
  if (!isHostedSiteSlug(input.slug)) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  const prisma = getPrisma();
  const site = await prisma.hostedSite.findFirst({
    where: { slug: input.slug, userId: input.userId },
    select: { id: true, status: true, tier: true, draftHtml: true, siteMeta: true },
  });
  if (!site) {
    return { ok: false, status: 404, error: "Site bulunamadı." };
  }
  if (site.status === "suspended") {
    return { ok: false, status: 403, error: "Bu site askıya alındı. Destek ile iletişime geç." };
  }
  if (!site.draftHtml) {
    return { ok: false, status: 409, error: "Onaylanacak taslak yok. Önce «Sitemi Güncelle» ile bir değişiklik iste." };
  }
  const sealed = sealRevisedHtml(site.draftHtml, site.tier);
  if (!sealed.ok) {
    return { ok: false, status: 422, error: sealed.reason };
  }
  const meta = { ...parseSiteMeta(site.siteMeta), ...extractSiteMetaFromHtml(sealed.html) };
  const updated = await prisma.hostedSite.updateMany({
    where: {
      id: site.id,
      userId: input.userId,
      status: { not: "suspended" },
      draftHtml: site.draftHtml,
    },
    data: { publishedHtml: sealed.html, draftHtml: null, siteMeta: meta },
  });
  if (updated.count === 0) {
    return { ok: false, status: 409, error: "Taslak bu arada değişti. Önizlemeyi yenile ve yeniden onayla." };
  }
  logEvent({
    level: "info",
    event: "tezgah.hosted_site.revision_approved",
    userId: input.userId,
    applied: true,
  });
  return { ok: true, slug: input.slug, path: `/v/${input.slug}` };
}
