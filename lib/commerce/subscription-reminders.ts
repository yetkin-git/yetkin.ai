import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { formatMinor } from "@/lib/kernel/money/format";
import { lookupCitizenEmail } from "@/lib/kernel/notice/contact";
import { isNoticeMailConfigured, readNoticeMailConfig } from "@/lib/kernel/notice/mail";
import { sendNoticeSmtp, type NoticeSmtpConfig } from "@/lib/kernel/notice/smtp";
import { logEvent } from "@/lib/kernel/observability/log";
import { commercePeriodEnd } from "@/lib/commerce/subscription-lifecycle";

export type CommerceSubscriptionReminderBand = 7 | 3 | 1;
export type CommerceSubscriptionReminderKind = "renewal_charge" | "access_end";
export type CommerceSubscriptionReminderReason = "ok" | "mail-unconfigured" | "no-database";

export type CommerceSubscriptionReminderScanResult = {
  scanned: number;
  notified: number;
  skipped: number;
  reason: CommerceSubscriptionReminderReason;
};

export type CommerceSubscriptionReminderRow = {
  id: string;
  storeId: string;
  ownerUserId: string;
  status: "PENDING" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED";
  listPriceMinor: number;
  expiresAt: Date | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  autoRenewalAccepted: boolean;
  autoRenewalConsentAt: Date | null;
  paytrUtoken: string | null;
  paytrCtoken: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const SCAN_HORIZON_MS = 8 * DAY_MS;
const REMINDER_BANDS = new Set<number>([7, 3, 1]);

function istanbulDayNumber(value: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const year = Number(parts.find((part) => part.type === "year")?.value ?? "0");
  const month = Number(parts.find((part) => part.type === "month")?.value ?? "1");
  const day = Number(parts.find((part) => part.type === "day")?.value ?? "1");
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

export function commerceReminderBandForPeriodEnd(
  periodEnd: Date,
  now: Date,
): CommerceSubscriptionReminderBand | null {
  const diff = istanbulDayNumber(periodEnd) - istanbulDayNumber(now);
  return REMINDER_BANDS.has(diff) ? (diff as CommerceSubscriptionReminderBand) : null;
}

export function commerceSubscriptionReminderKind(
  row: Pick<
    CommerceSubscriptionReminderRow,
    "autoRenewalAccepted" | "autoRenewalConsentAt" | "paytrUtoken" | "paytrCtoken" | "listPriceMinor"
  >,
): CommerceSubscriptionReminderKind {
  const hasStoredCard = Boolean(row.paytrUtoken?.trim()) && Boolean(row.paytrCtoken?.trim());
  const hasAmount = Number.isInteger(row.listPriceMinor) && row.listPriceMinor > 0;
  return row.autoRenewalAccepted === true && row.autoRenewalConsentAt != null && hasStoredCard && hasAmount
    ? "renewal_charge"
    : "access_end";
}

export function commerceReminderIstanbulDateLabel(value: Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(value);
}

export function commerceExpectedRenewalChargeAt(periodEnd: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(periodEnd);
  const year = Number(parts.find((part) => part.type === "year")?.value ?? "0");
  const month = Number(parts.find((part) => part.type === "month")?.value ?? "1");
  const day = Number(parts.find((part) => part.type === "day")?.value ?? "1");
  const sameDayScan = Date.UTC(year, month - 1, day, 1, 15, 0, 0);
  return new Date(periodEnd.getTime() <= sameDayScan ? sameDayScan : sameDayScan + DAY_MS);
}

function appOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://yetkin.ai").replace(/\/$/, "");
}

export function commerceLicensePanelUrl(storeId: string): string {
  return `${appOrigin()}/magazam/${encodeURIComponent(storeId)}/lisans`;
}

export function buildCommerceSubscriptionReminderMail(input: {
  band: CommerceSubscriptionReminderBand;
  kind: CommerceSubscriptionReminderKind;
  status: "TRIALING" | "ACTIVE";
  periodEnd: Date;
  amountMinor: number;
  storeId: string;
}): { subject: string; text: string } {
  const dateLabel = commerceReminderIstanbulDateLabel(input.periodEnd);
  const panelUrl = commerceLicensePanelUrl(input.storeId);
  const periodLabel = input.status === "TRIALING" ? "ilk ay tanışma dönemin" : "abonelik dönemin";
  const subject = `Yetkin Commerce yenileme hatırlatması — ${input.band} gün kaldı`;

  if (input.kind === "renewal_charge") {
    const amountLabel = formatMinor(input.amountMinor, "TRY");
    const chargeDateLabel = commerceReminderIstanbulDateLabel(commerceExpectedRenewalChargeAt(input.periodEnd));
    return {
      subject,
      text: [
        "Merhaba,",
        "",
        `Yetkin Commerce ${periodLabel} ${dateLabel} tarihinde bitiyor.`,
        `Yenileme onayın ve kayıtlı kartın olduğu için ${chargeDateLabel} tarihinde ${amountLabel} aylık lisans ücreti çekilecek.`,
        "",
        "Dönem sonunda yenilemeyi durdurmak istersen lisans panelinden tek tıkla iptal edebilirsin:",
        panelUrl,
        "",
        "Yenileme çekimi başarılı olursa erişimin kesintisiz sürer. Çekim sonucu banka ve kart durumuna bağlıdır.",
      ].join("\n"),
    };
  }

  return {
    subject,
    text: [
      "Merhaba,",
      "",
      `Yetkin Commerce ${periodLabel} ${dateLabel} tarihinde bitiyor.`,
      "Bu kayıtta yenileme onayı veya kayıtlı kart doğrulanamadı. Dönem sonunda erişimin bitebilir.",
      "",
      "Erişimi sürdürmek ya da tercihini kontrol etmek için lisans panelini aç:",
      panelUrl,
      "",
      "Bu ileti otomatik çekim vaadi taşımaz.",
    ].join("\n"),
  };
}

async function sendSubscriptionReminder(input: {
  config: NoticeSmtpConfig;
  row: CommerceSubscriptionReminderRow;
  band: CommerceSubscriptionReminderBand;
  periodEnd: Date;
  email: string;
}): Promise<boolean> {
  if (input.row.status !== "TRIALING" && input.row.status !== "ACTIVE") {
    return false;
  }
  const kind = commerceSubscriptionReminderKind(input.row);
  const status = input.row.status;
  const mail = buildCommerceSubscriptionReminderMail({
    band: input.band,
    kind,
    status,
    periodEnd: input.periodEnd,
    amountMinor: input.row.listPriceMinor,
    storeId: input.row.storeId,
  });
  try {
    await sendNoticeSmtp(input.config, {
      to: input.email,
      subject: mail.subject,
      text: mail.text,
      fromName: "yetkin.ai",
      headers: { "Auto-Submitted": "auto-generated" },
    });
    logEvent({
      level: "info",
      event: "commerce.subscription.reminder",
      userId: input.row.ownerUserId,
      action: `${input.band}d`,
      reason: kind,
      applied: true,
    });
    return true;
  } catch (error) {
    logEvent({
      level: "error",
      event: "commerce.subscription.reminder",
      userId: input.row.ownerUserId,
      action: `${input.band}d`,
      reason: "send_failed",
      errorName: error instanceof Error ? error.name : "unknown",
      applied: false,
    });
    return false;
  }
}

export async function runCommerceSubscriptionReminderScan(
  now = new Date(),
): Promise<CommerceSubscriptionReminderScanResult> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { scanned: 0, notified: 0, skipped: 0, reason: "no-database" };
  }
  if (!isNoticeMailConfigured()) {
    return { scanned: 0, notified: 0, skipped: 0, reason: "mail-unconfigured" };
  }
  const config = readNoticeMailConfig();
  if (!config) {
    return { scanned: 0, notified: 0, skipped: 0, reason: "mail-unconfigured" };
  }

  const horizon = new Date(now.getTime() + SCAN_HORIZON_MS);
  const rows = await getPrisma().commerceSubscription.findMany({
    where: {
      status: { in: ["TRIALING", "ACTIVE"] },
      cancelAtPeriodEnd: false,
      OR: [
        { currentPeriodEnd: { gte: now, lte: horizon } },
        { currentPeriodEnd: null, trialEndsAt: { gte: now, lte: horizon } },
        { currentPeriodEnd: null, trialEndsAt: null, expiresAt: { gte: now, lte: horizon } },
      ],
    },
    select: {
      id: true,
      storeId: true,
      ownerUserId: true,
      status: true,
      listPriceMinor: true,
      expiresAt: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
      autoRenewalAccepted: true,
      autoRenewalConsentAt: true,
      paytrUtoken: true,
      paytrCtoken: true,
    },
    take: 500,
    orderBy: { currentPeriodEnd: "asc" },
  });

  let notified = 0;
  let skipped = 0;
  for (const row of rows) {
    if (
      (row.status !== "TRIALING" && row.status !== "ACTIVE") ||
      row.cancelAtPeriodEnd === true
    ) {
      skipped += 1;
      continue;
    }
    const periodEnd = commercePeriodEnd(row);
    const band = periodEnd ? commerceReminderBandForPeriodEnd(periodEnd, now) : null;
    if (!periodEnd || !band) {
      skipped += 1;
      continue;
    }
    const email = await lookupCitizenEmail(row.ownerUserId);
    if (!email) {
      skipped += 1;
      logEvent({
        level: "warn",
        event: "commerce.subscription.reminder",
        userId: row.ownerUserId,
        action: `${band}d`,
        reason: "owner_email_missing",
        applied: false,
      });
      continue;
    }
    const sent = await sendSubscriptionReminder({ config, row, band, periodEnd, email });
    if (sent) {
      notified += 1;
    } else {
      skipped += 1;
    }
  }
  return { scanned: rows.length, notified, skipped, reason: "ok" };
}
