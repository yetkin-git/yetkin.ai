import "server-only";

import { YETKIN_BRAND } from "@/lib/copy/brand";
import {
  readAuthMailTransport,
  type AuthMailStatus,
  type AuthMailTransport,
} from "@/lib/kernel/auth/auth-mail-config";
import { sendNoticeSmtp } from "@/lib/kernel/notice/smtp";
import { logEvent } from "@/lib/kernel/observability/log";

const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 8_000;

export function buildSignupVerifyUrl(input: {
  supabaseUrl: string;
  tokenHash: string;
  redirectTo: string;
  type?: string;
}): string | null {
  const base = input.supabaseUrl.trim().replace(/\/$/, "");
  const token = input.tokenHash.trim();
  const type = input.type?.trim() || "signup";
  if (!base || !token) {
    return null;
  }
  const url = new URL(`${base}/auth/v1/verify`);
  url.searchParams.set("token", token);
  url.searchParams.set("type", type);
  if (input.redirectTo.trim()) {
    url.searchParams.set("redirect_to", input.redirectTo);
  }
  return url.toString();
}

async function postResend(
  transport: Extract<AuthMailTransport, { kind: "resend" }>,
  mail: {
    to: string;
    subject: string;
    text: string;
    html: string;
    replyTo?: string;
    headers?: Record<string, string>;
  },
): Promise<void> {
  const payload: Record<string, unknown> = {
    from: transport.from,
    to: [mail.to],
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  };
  if (mail.replyTo?.trim()) {
    payload.reply_to = mail.replyTo.trim();
  }
  if (mail.headers && Object.keys(mail.headers).length > 0) {
    payload.headers = mail.headers;
  }
  const response = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${transport.apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`resend_${response.status}`);
  }
}

export async function sendAuthHtmlMail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  headers?: Record<string, string>;
  env?: Record<string, string | undefined>;
}): Promise<AuthMailStatus> {
  const transport = readAuthMailTransport(input.env);
  if (!transport) {
    return "unconfigured";
  }
  if (transport.kind === "resend") {
    await postResend(transport, input);
    return "sent";
  }
  await sendNoticeSmtp(
    {
      host: transport.host,
      port: transport.port,
      user: transport.user,
      pass: transport.pass,
      from: transport.from,
    },
    {
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
      fromName: YETKIN_BRAND,
      replyTo: input.replyTo,
      headers: input.headers,
    },
  );
  return "sent";
}

export function logConfirmationMail(input: {
  status: AuthMailStatus;
  requestId?: string;
  route?: string;
  reason?: string;
  errorName?: string;
}): void {
  logEvent({
    level: input.status === "sent" ? "info" : input.status === "unconfigured" ? "warn" : "error",
    event: "auth.confirmation.mail",
    requestId: input.requestId,
    route: input.route,
    action: input.status,
    reason: input.reason,
    errorName: input.errorName,
    status: input.status === "sent" ? 200 : 503,
  });
}
