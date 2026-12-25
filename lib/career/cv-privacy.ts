import "server-only";

import { getPrisma } from "@/lib/kernel/db";

const ANON_NAME = "Anonim aday" as const;
const ANON_EMAIL = "anonim@yetkin.local" as const;
const ANON_SUMMARY = "Kişisel veri KVKK talebiyle silindi." as const;

/**
 * KVKK silme / anonimleştirme.
 * CV, mühür, oturum, portföy, rozet (vize damgası), iletişim talepleri ve kariyer
 * çalışma odası görevleri silinir. Çalışma odası görevine bağlı `EXPERT_TASK` gelen
 * kutusu kaydı da silinir; aynı tablodaki ticari sipariş/müşteri kayıtlarına dokunulmaz.
 * Kurumsal başvurulardaki kişisel alanlar anonimleştirilir ve kullanıcı/sertifika
 * bağlantısı koparılır; ilan sahibinin anonim sıralaması bozulmaz. Kullanıcının
 * iletişim isteyen tarafında yazdığı ad/e-posta/mesaj da anonimleştirilir; alıcının
 * gelen kutusu bağlamı korunur ama silinen kişinin kimliği kalmaz.
 */
export async function eraseCareerPersonalData(
  userId: string,
  input: { requesterEmail: string | null },
): Promise<{
  cvDeleted: number;
  sealsDeleted: number;
  sittingsDeleted: number;
  portfolioDeleted: number;
  stampsDeleted: number;
  contactsDeleted: number;
  requesterContactsAnonymized: number;
  deskTasksDeleted: number;
  inboxEntriesDeleted: number;
  applicationsAnonymized: number;
}> {
  const prisma = getPrisma();
  const requesterEmail = input.requesterEmail?.trim().toLowerCase() ?? "";
  const deskTasks = await prisma.careerDeskTask.findMany({
    where: { userId },
    select: { inboxEntryId: true },
  });
  const careerInboxEntryIds = deskTasks.map((row) => row.inboxEntryId);
  const [applications, portfolio, stamps, seals, sittings, cv, contacts, requesterContacts, deletedDeskTasks, inboxEntries] =
    await prisma.$transaction([
      prisma.kurumsalJobApplication.updateMany({
        where: { candidateUserId: userId },
        data: {
          candidateUserId: null,
          candidateName: ANON_NAME,
          candidateEmail: ANON_EMAIL,
          cvSummary: ANON_SUMMARY,
          certificateCode: null,
          sittingId: null,
        },
      }),
      prisma.careerPortfolioItem.deleteMany({ where: { userId } }),
      prisma.careerVisaStamp.deleteMany({ where: { userId } }),
      prisma.yetkinCvSeal.deleteMany({ where: { userId } }),
      prisma.yetkinCvSitting.deleteMany({ where: { userId } }),
      prisma.careerCv.deleteMany({ where: { userId } }),
      prisma.careerContactRequest.deleteMany({ where: { talentUserId: userId } }),
      prisma.careerContactRequest.updateMany({
        where: {
          requesterEmail: { equals: requesterEmail, mode: "insensitive" },
          talentUserId: { not: userId },
        },
        data: {
          requesterName: ANON_NAME,
          requesterEmail: ANON_EMAIL,
          message: ANON_SUMMARY,
        },
      }),
      prisma.careerDeskTask.deleteMany({ where: { userId } }),
      prisma.commerceInboxEntry.deleteMany({
        where: {
          id: { in: careerInboxEntryIds },
          kind: "EXPERT_TASK",
        },
      }),
    ]);
  return {
    cvDeleted: cv.count,
    sealsDeleted: seals.count,
    sittingsDeleted: sittings.count,
    portfolioDeleted: portfolio.count,
    stampsDeleted: stamps.count,
    contactsDeleted: contacts.count,
    requesterContactsAnonymized: requesterContacts.count,
    deskTasksDeleted: deletedDeskTasks.count,
    inboxEntriesDeleted: inboxEntries.count,
    applicationsAnonymized: applications.count,
  };
}
