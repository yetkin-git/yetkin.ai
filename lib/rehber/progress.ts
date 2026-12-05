import "server-only";

import { YETKINCV_PASS_SCORE } from "@/lib/career/yetkincv";
import { commerceLicenseActive } from "@/lib/commerce/subscription";
import { getPrisma } from "@/lib/kernel/db";
import { getSession } from "@/lib/kernel/auth/session";
import { readTezgahCreditRemaining, readTezgahProActive } from "@/lib/tezgah/paid-lane";
import { readHibeCommandCounts } from "@/lib/yetkinhibe/os-load";
import type { WorkflowModuleId, WorkflowProgress } from "@/lib/rehber/workflows";

/**
 * /rehber canlı durum okuyucusu.
 *
 * Kural: **asla fırlatmaz.** Oturum yoksa, veritabanı düşükse, tablo yoksa veya
 * herhangi bir port hata verirse ziyaretçi görünümüne (`completed: []`) düşer.
 * Hiçbir yazma yapmaz; yalnız okur. Bu yüzden kamu sayfası DB'nin sağlığına bağlanmaz.
 *
 * Eşikler gerçek veriden türetilir, tahmin edilmez:
 * - E-Ticaret Adım 1: açık lisans veya deneme varsa.
 * - E-Ticaret Adım 2: en az bir kanal durumu CONNECTED ise. Mağaza açmak kanal bağlamayı
 *   kanıtlamaz.
 * - Tezgâh Adım 1 ve 3: en az bir tezgâh çıktısı varsa.
 * - Tezgâh Adım 2: aktif 30 günlük paket veya açık üretim kredisi varsa.
 * - Hibe Adım 1: kayıtlı işletme profili varsa.
 * - Hibe Adım 2: en az bir açık ve doğrulanmış çağrı eşleştiyse.
 * - Hibe Adım 3: en az bir proje dosyası varsa.
 * - Hibe Adım 4: en az bir başvuru satırı varsa.
 * - Kariyer Adım 1-2: 70 ve üzeri YetkinCV mührü varsa.
 * - Kariyer Adım 3: aynı mührün yayını açıksa.
 * - Kurumsal Adım 1-2: en az bir ilan varsa.
 * - Kurumsal Adım 3-4: başvuruya veya görüşme davetine rastlanırsa.
 * - Kurumsal Adım 5: verifiedEmployerAt doluysa.
 */

const GUEST: WorkflowProgress = { completed: [], note: null };

type Reader = {
  completed: number[];
  note: string | null;
};

function progressFrom(reader: Reader): WorkflowProgress {
  return { completed: [...new Set(reader.completed)].sort((a, b) => a - b), note: reader.note };
}

function hibeProgress(hibe: {
  live: boolean;
  profiles: number;
  dossiers: number;
  openMatches?: number;
  applications?: number;
}): WorkflowProgress {
  if (!hibe.live || hibe.profiles <= 0) {
    return GUEST;
  }
  const completed = [1];
  if ((hibe.openMatches ?? 0) > 0) {
    completed.push(2);
  }
  if (hibe.dossiers > 0) {
    completed.push(3);
  }
  if ((hibe.applications ?? 0) > 0) {
    completed.push(4);
  }
  const note =
    hibe.dossiers > 0
      ? `${hibe.profiles} işletme profili, ${hibe.dossiers} proje dosyası hazır.`
      : (hibe.openMatches ?? 0) > 0
        ? `${hibe.profiles} işletme profili, ${hibe.openMatches} açık çağrı eşleşti.`
        : `${hibe.profiles} işletme profili kayıtlı. Açık çağrı eşleşmesi yok.`;
  return progressFrom({ completed, note });
}

export async function readWorkflowProgress(): Promise<
  Partial<Record<WorkflowModuleId, WorkflowProgress>>
> {
  const empty: Partial<Record<WorkflowModuleId, WorkflowProgress>> = {
    ecommerce: GUEST,
    hibe: GUEST,
    tezgah: GUEST,
    career: GUEST,
    kurumsal: GUEST,
  };

  let session: { id: string } | null = null;
  try {
    session = await getSession();
  } catch {
    return empty;
  }
  if (!session?.id) {
    return empty;
  }

  const userId = session.id;

  const [ecommerce, tezgah, hibe, career, kurumsal] = await Promise.all([
    readEcommerceProgress(userId).catch(() => GUEST),
    readTezgahProgress(userId).catch(() => GUEST),
    readHibeCommandCounts(userId).catch(() => ({
      live: false,
      profiles: 0,
      dossiers: 0,
      openMatches: 0,
      applications: 0,
    })),
    loadCareerProgress(userId),
    readKurumsalProgress(userId).catch(() => GUEST),
  ]);

  return {
    ecommerce,
    hibe: hibeProgress(hibe),
    tezgah,
    career,
    kurumsal,
  };
}

/**
 * Tezgâh rozeti.
 * Çıktı varsa adım 1 ve 3. 30 günlük paket veya açık kredi paketi varsa adım 2.
 */
async function readTezgahProgress(userId: string): Promise<WorkflowProgress> {
  let outputs = 0;
  let proActive = false;
  let creditActive = false;
  try {
    outputs = await getPrisma().tezgahOutput.count({ where: { userId } });
  } catch {
    outputs = 0;
  }
  try {
    proActive = await readTezgahProActive(userId);
  } catch {
    proActive = false;
  }
  try {
    const credit = await readTezgahCreditRemaining(userId);
    creditActive = credit != null && credit.remaining > 0;
  } catch {
    creditActive = false;
  }
  const completed: number[] = [];
  if (outputs > 0) {
    completed.push(1, 3);
  }
  if (proActive || creditActive) {
    completed.push(2);
  }
  if (completed.length === 0) {
    return GUEST;
  }
  const note = proActive
    ? "30 günlük erişim paketi aktif."
    : creditActive
      ? "Üretim kredisi paketi açık."
      : `${outputs} tezgâh çıktısı kayıtlı.`;
  return progressFrom({ completed, note });
}

/**
 * E-Ticaret rozeti. Adım 1 yalnız açık lisans/deneme, Adım 2 yalnız CONNECTED kanal.
 * Hata sessizce misafir görünümüne düşer.
 */
async function readEcommerceProgress(userId: string): Promise<WorkflowProgress> {
  const db = getPrisma();
  const [subs, connected] = await Promise.all([
    db.commerceSubscription.findMany({
      where: { ownerUserId: userId },
      select: { status: true, expiresAt: true, currentPeriodEnd: true, trialEndsAt: true },
    }),
    db.salesChannel.count({
      where: { status: "CONNECTED", store: { ownerUserId: userId } },
    }),
  ]);
  const now = new Date();
  const licensed = subs.some((row) => commerceLicenseActive(row, now));
  const completed: number[] = [];
  if (licensed) {
    completed.push(1);
  }
  if (connected > 0) {
    completed.push(2);
  }
  if (completed.length === 0) {
    return GUEST;
  }
  return progressFrom({
    completed,
    note: connected > 0 ? `${connected} kanal bağlı.` : "Lisans açık. Kanal henüz bağlanmadı.",
  });
}

/**
 * Kurumsal rozeti ilan, başvuru/davet ve doğrulanmış işveren mühründen okunur.
 * Yazma yok. Hata sessizce misafir görünümüne düşer.
 */
async function readKurumsalProgress(userId: string): Promise<WorkflowProgress> {
  const db = getPrisma();
  const jobs = await db.kurumsalJobPosting.findMany({
    where: { ownerUserId: userId },
    select: {
      verifiedEmployerAt: true,
      _count: { select: { applications: true } },
    },
    take: 40,
  });
  if (jobs.length === 0) {
    return GUEST;
  }
  const completed = [1, 2];
  const applications = jobs.reduce((total, job) => total + job._count.applications, 0);
  let invites = 0;
  if (applications === 0) {
    const owner = await db.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    const email = owner?.email?.trim().toLowerCase() ?? "";
    if (email) {
      invites = await db.careerContactRequest.count({
        where: { requesterEmail: email },
      });
    }
  }
  if (applications > 0 || invites > 0) {
    completed.push(3, 4);
  }
  const verified = jobs.some((job) => job.verifiedEmployerAt != null);
  if (verified) {
    completed.push(5);
  }
  const note = verified
    ? `${jobs.length} ilan, doğrulanmış işveren rozeti açık.`
    : applications > 0
      ? `${jobs.length} ilan, ${applications} başvuru.`
      : invites > 0
        ? `${jobs.length} ilan. Görüşme daveti gönderilmiş.`
        : `${jobs.length} ilan açık. Başvuru henüz yok.`;
  return progressFrom({ completed, note });
}

/**
 * Kariyer ilerlemesi YetkinCV kaydından okunur. Akademi veya hibe damgası adımı kapatmaz.
 * Yazma yok. Hata sessizce misafir görünümüne düşer.
 */
async function loadCareerProgress(userId: string): Promise<WorkflowProgress> {
  try {
    const seal = await getPrisma().yetkinCvSeal.findFirst({
      where: { userId, score: { gte: YETKINCV_PASS_SCORE } },
      orderBy: { issuedAt: "desc" },
      select: { score: true, sealedPublication: true },
    });
    if (!seal) {
      return GUEST;
    }
    const completed = seal.sealedPublication ? [1, 2, 3] : [1, 2];
    return progressFrom({
      completed,
      note: seal.sealedPublication
        ? `YetkinCV rozetin açık (${seal.score}/100) ve kartın yayında.`
        : `YetkinCV rozetin açık (${seal.score}/100). Kartın henüz vitrine çıkmadı.`,
    });
  } catch {
    return GUEST;
  }
}
