import "server-only";

import { sha256Hex } from "@/lib/kernel/crypto/sha256";
import { getPrisma } from "@/lib/kernel/db";

const BODY_CAP = 280;

function excerpt(value: string): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= BODY_CAP) {
    return clean;
  }
  return `${clean.slice(0, BODY_CAP).trim()}…`;
}

/**
 * Tezgâh çıktısını kamu portföy satırına bağlar.
 * Vize damgası şart değildir. outputHash = sha256(outputContent) dürüstlük mührüdür.
 * Aynı çıktı ikinci kez eklenmez.
 */
export async function attachTezgahOutputToPortfolio(
  userId: string,
  tezgahOutputId: string,
): Promise<boolean> {
  const prisma = getPrisma();
  const output = await prisma.tezgahOutput.findFirst({
    where: { id: tezgahOutputId, userId },
    select: { id: true, title: true, toolKey: true, outputContent: true },
  });
  if (!output) {
    return false;
  }
  const sourceKey = `tezgah:${output.id}`;
  const outputHash = sha256Hex(output.outputContent);
  const existing = await prisma.careerPortfolioItem.findUnique({
    where: { sourceKey },
    select: { id: true, userId: true },
  });
  if (existing) {
    return existing.userId === userId;
  }
  try {
    await prisma.careerPortfolioItem.create({
      data: {
        userId,
        title: output.title,
        body: excerpt(output.outputContent),
        toolKey: output.toolKey,
        sourceKey,
        outputHash,
      },
    });
  } catch (error) {
    const raced = await prisma.careerPortfolioItem.findUnique({
      where: { sourceKey },
      select: { userId: true },
    });
    if (raced?.userId === userId) {
      return true;
    }
    throw error;
  }
  return true;
}

/** Kullanıcının kendi /career ekranında tezgâh kanıtları (O7). */
export async function listTezgahPortfolioForUser(userId: string): Promise<
  {
    id: string;
    title: string;
    body: string;
    outputHash: string | null;
    bodyPublic: boolean;
    createdAt: Date;
  }[]
> {
  return getPrisma().careerPortfolioItem.findMany({
    where: { userId, sourceKey: { startsWith: "tezgah:" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, body: true, outputHash: true, bodyPublic: true, createdAt: true },
  });
}

/** Kamu kartında tezgâh gövdesini açar veya kapatır. Yalnız sahibin tezgâh satırı. */
export async function setTezgahPortfolioBodyPublic(
  userId: string,
  itemId: string,
  bodyPublic: boolean,
): Promise<boolean> {
  const id = itemId.trim();
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) {
    return false;
  }
  const prisma = getPrisma();
  const row = await prisma.careerPortfolioItem.findFirst({
    where: { id, userId, sourceKey: { startsWith: "tezgah:" } },
    select: { id: true },
  });
  if (!row) {
    return false;
  }
  await prisma.careerPortfolioItem.update({
    where: { id: row.id },
    data: { bodyPublic },
  });
  return true;
}

/** Sınav CV özetine taşınacak tezgâh çıktısı. Sahip değilse boş döner. */
export async function loadTezgahOutputExamPrefill(userId: string, outputId: string): Promise<string> {
  const id = outputId.trim();
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) {
    return "";
  }
  const row = await getPrisma().tezgahOutput.findFirst({
    where: { id, userId },
    select: { title: true, outputContent: true },
  });
  if (!row) {
    return "";
  }
  return `${row.title}\n\n${row.outputContent}`.replace(/[ \t]+\n/g, "\n").trim().slice(0, 6000);
}
