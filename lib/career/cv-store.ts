import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import {
  emptyCareerCv,
  type CareerCvDraft,
  type CareerCvView,
} from "@/lib/career/cv-model";
import { isPublicSealVisible, YETKINCV_PASS_SCORE } from "@/lib/career/yetkincv";

function toView(row: {
  fullName: string;
  headline: string;
  city: string;
  summary: string;
  experiences: unknown;
  educations: unknown;
  skills: unknown;
  languages: unknown;
  links: unknown;
  contactOptInAt: Date | null;
  updatedAt: Date;
}): CareerCvView {
  const base = emptyCareerCv();
  return {
    fullName: row.fullName,
    headline: row.headline,
    city: row.city,
    summary: row.summary,
    experiences: Array.isArray(row.experiences) ? (row.experiences as CareerCvView["experiences"]) : base.experiences,
    educations: Array.isArray(row.educations) ? (row.educations as CareerCvView["educations"]) : base.educations,
    skills: Array.isArray(row.skills) ? (row.skills as string[]) : base.skills,
    languages: Array.isArray(row.languages) ? (row.languages as CareerCvView["languages"]) : base.languages,
    links: Array.isArray(row.links) ? (row.links as CareerCvView["links"]) : base.links,
    contactOptIn: row.contactOptInAt != null,
    contactOptInAt: row.contactOptInAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function loadCareerCv(userId: string): Promise<CareerCvView> {
  const row = await getPrisma().careerCv.findUnique({ where: { userId } });
  return row ? toView(row) : emptyCareerCv();
}

export async function upsertCareerCv(userId: string, draft: CareerCvDraft): Promise<CareerCvView> {
  const now = new Date();
  const existing = await getPrisma().careerCv.findUnique({
    where: { userId },
    select: { contactOptInAt: true },
  });
  let contactOptInAt: Date | null = existing?.contactOptInAt ?? null;
  if (draft.contactOptIn && !contactOptInAt) {
    contactOptInAt = now;
  }
  if (!draft.contactOptIn) {
    contactOptInAt = null;
  }
  const row = await getPrisma().careerCv.upsert({
    where: { userId },
    create: {
      userId,
      fullName: draft.fullName,
      headline: draft.headline,
      city: draft.city,
      summary: draft.summary,
      experiences: draft.experiences,
      educations: draft.educations,
      skills: draft.skills,
      languages: draft.languages,
      links: draft.links,
      contactOptInAt,
    },
    update: {
      fullName: draft.fullName,
      headline: draft.headline,
      city: draft.city,
      summary: draft.summary,
      experiences: draft.experiences,
      educations: draft.educations,
      skills: draft.skills,
      languages: draft.languages,
      links: draft.links,
      contactOptInAt,
    },
  });
  return toView(row);
}

export async function deleteCareerCv(userId: string): Promise<void> {
  await getPrisma().careerCv.deleteMany({ where: { userId } });
}

/**
 * Kamuya açık kart ve uzman dizini görünürlük kuralı (tek kaynak).
 * Ana sayfa kanıt sayımları bu kuralı birebir kullanır (P0-02); kural değişirse
 * sayım ve görünürlük birlikte değişir. Kart hash'i mührün kendisidir. Baraj (ANAYASA A4, puan ≥ YETKINCV_PASS_SCORE) bu kuralın parçasıdır.
 */
export const PUBLIC_SEAL_VISIBLE_WHERE = {
  sealedPublication: true,
  certificateHash: { not: "" },
  score: { gte: YETKINCV_PASS_SCORE },
} as const;

/** Yayınlı mühürde iletişim kapısı: açık, kapalı (izin yok) veya formun bağlanacağı kayıt yok. */
export async function loadPublicContactGate(
  certificateHash: string,
): Promise<"open" | "closed" | "unavailable"> {
  try {
    const seal = await getPrisma().yetkinCvSeal.findUnique({
      where: { certificateHash },
      select: { userId: true, sealedPublication: true, score: true },
    });
    if (!seal || !isPublicSealVisible(seal)) {
      return "unavailable";
    }
    const cv = await getPrisma().careerCv.findUnique({
      where: { userId: seal.userId },
      select: { contactOptInAt: true },
    });
    return cv?.contactOptInAt ? "open" : "closed";
  } catch {
    return "unavailable";
  }
}

/** Yayınlı mühür + contactOptInAt açık mı? Kamu vitrin iletişim formu için. */
export async function loadContactOptInForSealHash(certificateHash: string): Promise<boolean> {
  try {
    const seal = await getPrisma().yetkinCvSeal.findUnique({
      where: { certificateHash },
      select: { userId: true, sealedPublication: true, score: true },
    });
    if (!seal || !isPublicSealVisible(seal)) {
      return false;
    }
    const cv = await getPrisma().careerCv.findUnique({
      where: { userId: seal.userId },
      select: { contactOptInAt: true },
    });
    return cv?.contactOptInAt != null;
  } catch {
    return false;
  }
}
