import { randomBytes } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import {
  buildPublicLeadDuplicateFingerprint,
  sanitizePublicLeadContext,
} from "@/lib/kernel/public-lead-context";
import {
  isPublicLeadSource,
  PUBLIC_LEAD_CONSENT_VERSION,
  type PublicLeadSource,
} from "@/lib/kernel/public-lead";
import {
  applyHttpRateLimit,
  HTTP_RATE_LIMITS,
  rateLimitedJsonResponse,
} from "@/lib/kernel/security/http-rate-limit";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { resolveRequestId } from "@/lib/kernel/http/request-id";
import { getPrisma } from "@/lib/kernel/db";
import { sendPublicLeadResultMail } from "@/lib/kernel/public-lead-mail";

export const auth = "public" as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
// public_leads kilidi; /api/lead'in kurumsal namespace'i (74_210_002) ile çakışmaz.
const PUBLIC_LEAD_LOCK_NAMESPACE = 74_210_003;

function clip(input: unknown, max = 240): string {
  const withoutControlChars = Array.from(String(input ?? ""))
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("");
  return withoutControlChars.replace(/\s+/g, " ").trim().slice(0, max);
}

function hasHoneypot(input: Record<string, unknown>): boolean {
  return Boolean(
    clip(input.website, 200) ||
      clip(input.companyWebsite, 200) ||
      clip(input.homepage, 200),
  );
}

function fakePublicLeadId(): string {
  const body = randomBytes(16)
    .toString("base64url")
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 24)
    .toLowerCase();
  return `c${body.padEnd(24, "0")}`;
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  const limit = await applyHttpRateLimit(request, HTTP_RATE_LIMITS.publicLeadIp);
  if (!limit.allowed) {
    return rateLimitedJsonResponse(limit, request);
  }

  try {
    const rawBody: unknown = await request.json().catch(() => ({}));
    const body =
      rawBody !== null && typeof rawBody === "object" && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};

    if (hasHoneypot(body)) {
      const honeypotSource = isPublicLeadSource(clip(body.source, 40)) ? clip(body.source, 40) : "newsletter";
      return jsonOk(
        {
          received: true,
          duplicate: false,
          emailStatus: "not_sent",
          lead: {
            id: fakePublicLeadId(),
            status: "NEW",
            source: honeypotSource,
          },
        },
        200,
        requestId,
        request,
      );
    }

    const email = clip(body.email, 160).toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return jsonFail("Geçerli bir e-posta adresi gerekli.", 400, requestId, request);
    }

    const sourceInput = clip(body.source, 40);
    if (!isPublicLeadSource(sourceInput)) {
      return jsonFail("Lead kaynağı geçersiz.", 400, requestId, request);
    }
    const source: PublicLeadSource = sourceInput;

    const consentVersion = clip(body.consentVersion, 64);
    const transactionalConsent = body.transactionalConsent === true;
    const marketingConsent = body.marketingConsent === true;
    if (consentVersion !== PUBLIC_LEAD_CONSENT_VERSION || !transactionalConsent) {
      return jsonFail("Araç özeti gönderimi için onay gerekli.", 400, requestId, request);
    }

    const contextInput = body.context !== undefined ? body.context : body.contextJson;
    const sanitizedContext = sanitizePublicLeadContext(contextInput, source);
    if (!sanitizedContext.ok) {
      return jsonFail("Araç özeti okunamadı.", 400, requestId, request);
    }

    const duplicateFingerprint = buildPublicLeadDuplicateFingerprint(email, source);
    const duplicateWindowStart = new Date(Date.now() - DUPLICATE_WINDOW_MS);
    const prisma = getPrisma();

    const result = await prisma.$transaction(async (tx) => {
      // Aynı e-posta+kaynak için paralel POST'larda duplicate penceresi yarışmasın.
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(
          ${PUBLIC_LEAD_LOCK_NAMESPACE}::int,
          hashtext(${`${source}:${email}`})::int
        )
      `;

      const existing = await tx.publicLead.findFirst({
        where: {
          duplicateFingerprint,
          createdAt: { gte: duplicateWindowStart },
        },
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true },
      });

      if (existing) {
        return { duplicate: true as const, lead: existing };
      }

      const created = await tx.publicLead.create({
        data: {
          email,
          source,
          contextJson: sanitizedContext.value as Prisma.InputJsonValue,
          consentVersion,
          transactionalConsentVersion: consentVersion,
          marketingConsentVersion: marketingConsent ? consentVersion : null,
          marketingConsent,
          status: "NEW",
          duplicateFingerprint,
        },
        select: { id: true, status: true },
      });

      return { duplicate: false as const, lead: created };
    });

    // Posta gönderimi DB transaction'ının dışında kalır; SMTP/Resend hatası lead
    // kaydını geri almaz. Durum yanıtta açıkça döner, arayüz vaat üretmez.
    const emailStatus = result.duplicate
      ? ("not_sent" as const)
      : await sendPublicLeadResultMail({
          to: email,
          source,
          context: sanitizedContext.value as Record<string, string | number | boolean | null>,
          requestId,
        });

    return jsonOk(
      {
        received: true,
        duplicate: result.duplicate,
        emailStatus,
        lead: {
          id: result.lead.id,
          status: result.lead.status,
          source,
        },
      },
      200,
      requestId,
      request,
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, requestId, request);
  }
}
