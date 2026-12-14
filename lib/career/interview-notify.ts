/**
 * Görüşme daveti / kamu kartı mesajı işlem e-postaları.
 * Auth HTML kanalı (Resend → SMTP). Yapılandırma yoksa veya hata olursa
 * nakit yolu bozulmaz; yalnız yapılandırılmış log.
 */

import "server-only";

import { sendAuthHtmlMail } from "@/lib/kernel/auth/confirmation-mail";
import { getPrisma } from "@/lib/kernel/db";
import { logEvent } from "@/lib/kernel/observability/log";

const CAREER_INVITES_PATH = "/career#davetler" as const;
const EMPLOYER_BOARD_PATH = "/kurumsal/ilanlar" as const;

function appOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://yetkin.ai").replace(/\/$/, "");
}

function escapeMail(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function resolveUserEmail(userId: string): Promise<string> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  return user?.email?.trim().toLowerCase() ?? "";
}

async function deliverSafe(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
  event: string;
  route: string;
}): Promise<void> {
  try {
    const status = await sendAuthHtmlMail({
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    logEvent({
      level: status === "sent" ? "info" : "warn",
      event: input.event,
      route: input.route,
      action: status,
      status: status === "sent" ? 200 : 503,
    });
  } catch (error) {
    logEvent({
      level: "error",
      event: input.event,
      route: input.route,
      action: "failed",
      errorName: error instanceof Error ? error.name : "Error",
      status: 500,
    });
  }
}

/** Adaya: yeni görüşme daveti veya kamu kartı mesajı. */
export async function notifyTalentNewInterviewMessage(input: {
  talentUserId: string;
  requesterName: string;
  kind: "invite" | "contact";
}): Promise<void> {
  const to = await resolveUserEmail(input.talentUserId);
  if (!to) {
    logEvent({
      level: "warn",
      event: "career.interview.talent_mail",
      route: "career/interview-notify",
      action: "skipped",
      reason: "missing_email",
    });
    return;
  }
  const name = input.requesterName.trim().slice(0, 120) || "Bir işveren";
  const deepLink = `${appOrigin()}${CAREER_INVITES_PATH}`;
  const isInvite = input.kind === "invite";
  const subject = isInvite
    ? "Yeni görüşme daveti — yetkin.ai"
    : "Yeni görüşme mesajı — yetkin.ai";
  const lead = isInvite
    ? `${name} sana bir görüşme daveti gönderdi.`
    : `${name} kamu kartına bir mesaj bıraktı.`;
  const text = [
    lead,
    "",
    "Davetleri buradan gör:",
    deepLink,
    "",
    "Para platformdan geçmez. Kabul veya ret senin panelinden yapılır.",
  ].join("\n");
  const html = `<p>${escapeMail(lead)}</p><p><a href="${escapeMail(deepLink)}">Davetleri gör</a></p><p>Para platformdan geçmez. Kabul veya ret senin panelinden yapılır.</p>`;
  await deliverSafe({
    to,
    subject,
    text,
    html,
    event: "career.interview.talent_mail",
    route: "career/interview-notify",
  });
}

/**
 * İşverene: aday daveti kabul etti.
 * Vitrin kaynaklı davetlerde (`includeTalentEmail`) aday iletişim adresi mektuba yazılır.
 */
export async function notifyEmployerInterviewAccepted(input: {
  requesterEmail: string;
  requesterName: string;
  talentDisplayName?: string;
  includeTalentEmail: boolean;
  talentUserId: string;
}): Promise<void> {
  const to = input.requesterEmail.trim().toLowerCase();
  if (!to || !to.includes("@")) {
    logEvent({
      level: "warn",
      event: "career.interview.employer_mail",
      route: "career/interview-notify",
      action: "skipped",
      reason: "missing_email",
    });
    return;
  }
  const boardLink = `${appOrigin()}${EMPLOYER_BOARD_PATH}`;
  let talentContact = "";
  if (input.includeTalentEmail) {
    talentContact = await resolveUserEmail(input.talentUserId);
  }
  const who = (input.talentDisplayName ?? "Aday").trim().slice(0, 120) || "Aday";
  const subject = "Aday görüşme davetini kabul etti — yetkin.ai";
  const lines = [
    `${who} görüşme davetini kabul etti.`,
    "",
    talentContact
      ? `İletişim e-postası (rıza sonrası paylaşım): ${talentContact}`
      : "İlan başvurularındaki iletişim bilgisi kurumsal kokpitte durur.",
    "",
    "Kurumsal ilan kokpiti:",
    boardLink,
  ];
  const text = lines.join("\n");
  const htmlParts = [
    `<p>${escapeMail(who)} görüşme davetini kabul etti.</p>`,
    talentContact
      ? `<p>İletişim e-postası (rıza sonrası paylaşım): <strong>${escapeMail(talentContact)}</strong></p>`
      : `<p>İlan başvurularındaki iletişim bilgisi kurumsal kokpitte durur.</p>`,
    `<p><a href="${escapeMail(boardLink)}">Kurumsal ilan kokpitine git</a></p>`,
  ];
  await deliverSafe({
    to,
    subject,
    text,
    html: htmlParts.join(""),
    event: "career.interview.employer_mail",
    route: "career/interview-notify",
  });
}
