import "server-only";

import {
  parsePublicTalentId,
  toPublicTalentCard,
  type PublicTalentResolution,
} from "@/lib/career/public-talent";
import { isPublicSealVisible } from "@/lib/career/yetkincv";
import { getPrisma } from "@/lib/kernel/db";
import { findPassportStampsForUser } from "@/lib/kernel/passport/load";
import { projectLivePassportStamps } from "@/lib/kernel/passport/live";
import { createPrismaProofReadPort } from "@/lib/kernel/proof/prisma-read";

/**
 * Kamuya açık yetkinlik kartı. Oturum yok.
 * Damga canlı değilse (iptal / düşmüş mühür) missing — varlık sızdırılmaz.
 */
export async function loadPublicTalentCard(rawId: string): Promise<PublicTalentResolution | null> {
  const id = parsePublicTalentId(rawId);
  if (!id) {
    return { status: "invalid-format" };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return null;
  }

  try {
    const prisma = getPrisma();
    const featured = await prisma.careerVisaStamp.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        sourceKind: true,
        sourceId: true,
        visaKey: true,
        moduleId: true,
        title: true,
        certificateHash: true,
        issuedAt: true,
        createdAt: true,
      },
    });
    if (!featured) {
      return { status: "missing" };
    }

    const stamps = await findPassportStampsForUser(featured.userId);
    const live = await projectLivePassportStamps(stamps, createPrismaProofReadPort(), featured.userId);
    const featuredLive = live.find((stamp) => stamp.id === id);
    if (!featuredLive) {
      return { status: "missing" };
    }

    const liveIds = live.map((stamp) => stamp.id);
    const [portfolio, tezgahProofs, cv, publishedSeal] = await Promise.all([
      liveIds.length === 0
        ? Promise.resolve([])
        : prisma.careerPortfolioItem.findMany({
            where: { userId: featured.userId, visaStampId: { in: liveIds } },
            orderBy: { createdAt: "desc" },
            select: { title: true, visaStampId: true },
          }),
      prisma.careerPortfolioItem.findMany({
        where: { userId: featured.userId, sourceKey: { startsWith: "tezgah:" } },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: { title: true, body: true, bodyPublic: true },
      }),
      prisma.careerCv.findUnique({
        where: { userId: featured.userId },
        select: { contactOptInAt: true },
      }),
      prisma.yetkinCvSeal.findFirst({
        where: { userId: featured.userId, sealedPublication: true },
        orderBy: { issuedAt: "desc" },
        select: { certificateHash: true, sealedPublication: true, score: true },
      }),
    ]);

    const card = toPublicTalentCard(
      featuredLive,
      live,
      portfolio.flatMap((item) =>
        item.visaStampId ? [{ title: item.title, visaStampId: item.visaStampId }] : [],
      ),
    );
    const contactSeal =
      publishedSeal && isPublicSealVisible(publishedSeal) ? publishedSeal.certificateHash : null;
    return {
      status: "found",
      card: {
        ...card,
        contactOptIn: cv?.contactOptInAt != null,
        contactSealHash: contactSeal,
        // Y2: tezgâh kanıtı sahte visaStampId bağlamaz. Gövde yalnız açık onayda.
        tezgahProofs: tezgahProofs.map((item) => ({
          title: item.title,
          kind: "tezgah" as const,
          ...(item.bodyPublic && item.body ? { detail: item.body } : {}),
        })),
      },
    };
  } catch {
    return null;
  }
}
