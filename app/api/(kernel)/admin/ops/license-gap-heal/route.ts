import { loadLicenseGapSnapshot } from "@/app/api/(kernel)/payments/license-gap-runtime";
import { registerPaytrValorLicenseHooks } from "@/app/api/(kernel)/payments/register-paytr-valor-hooks";
import { parseLicenseGapHealBody, selectLicenseGap } from "@/lib/kernel/admin/ops-desk";
import { bindSuperAdminAuditWriter } from "@/lib/kernel/admin/prisma-super-admin-audit";
import { requireSuperAdmin } from "@/lib/kernel/auth/session";
import { getPrisma } from "@/lib/kernel/db";
import { ConflictError, ServiceUnavailableError } from "@/lib/kernel/http/errors";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { parseCurrencyCode } from "@/lib/kernel/money/currency";
import type { PaymentOrderSnapshot } from "@/lib/kernel/payments/clearing";
import { evaluateClearedLicenseGaps } from "@/lib/kernel/payments/license-gap";
import { healLicenseGapExact } from "@/lib/kernel/payments/license-gap-heal";

export const auth = "admin" as const;

function toOrderSnapshot(row: {
  id: string;
  userId: string | null;
  guestEmail: string | null;
  merchantOid: string;
  amountMinor: number;
  currencyCode: string;
  status: PaymentOrderSnapshot["status"];
  createdAt: Date;
  purpose: string;
  consentVersion: string | null;
  distanceContractAccepted: boolean | null;
  digitalImmediatePerformanceAccepted: boolean | null;
}): PaymentOrderSnapshot {
  return {
    id: row.id,
    userId: row.userId,
    ...(row.guestEmail ? { guestCheckout: true } : {}),
    merchantOid: row.merchantOid,
    amountMinor: row.amountMinor,
    currencyCode: parseCurrencyCode(row.currencyCode),
    status: row.status,
    createdAt: row.createdAt,
    purpose: row.purpose,
    consentVersion: row.consentVersion,
    distanceContractAccepted: row.distanceContractAccepted,
    digitalImmediatePerformanceAccepted: row.digitalImmediatePerformanceAccepted,
  };
}

export async function POST(request: Request) {
  try {
    const session = await requireSuperAdmin(request);
    const body: unknown = await request.json().catch(() => null);
    const parsed = parseLicenseGapHealBody(body);
    if ("error" in parsed) {
      return jsonFail(parsed.error, 400, undefined, request);
    }

    let snapshot;
    try {
      snapshot = await loadLicenseGapSnapshot();
    } catch {
      throw new ServiceUnavailableError("Sapma listesi okunamadı. Onarım başlatılmadı.");
    }
    const gap = selectLicenseGap(evaluateClearedLicenseGaps(snapshot).gaps, parsed.merchantOid);
    if (!gap) {
      throw new ConflictError("Bu sipariş sapma listesinde yok. Onarım serbest bırakılmaz.");
    }

    const prisma = getPrisma();
    const row = await prisma.paymentOrder.findUnique({
      where: { merchantOid: gap.merchantOid },
      select: {
        id: true,
        userId: true,
        guestEmail: true,
        merchantOid: true,
        amountMinor: true,
        currencyCode: true,
        status: true,
        createdAt: true,
        purpose: true,
        consentVersion: true,
        distanceContractAccepted: true,
        digitalImmediatePerformanceAccepted: true,
      },
    });
    if (!row || row.status !== "CLEARED" || row.amountMinor !== gap.amountMinor) {
      throw new ConflictError("Sipariş CLEARED değil veya tutar sapma ile aynı değil. Onarım başlatılmadı.");
    }

    registerPaytrValorLicenseHooks();

    const result = await healLicenseGapExact(
      {
        audit: bindSuperAdminAuditWriter(prisma),
        isStillGapped: async (merchantOid) => {
          const next = await loadLicenseGapSnapshot();
          return selectLicenseGap(evaluateClearedLicenseGaps(next).gaps, merchantOid) != null;
        },
      },
      {
        actorUserId: session.id,
        gap,
        order: toOrderSnapshot(row),
        reason: parsed.reason,
      },
    );

    return jsonOk(
      { outcome: result.outcome, product: result.product },
      200,
      undefined,
      request,
    );
  } catch (error) {
    return jsonFromUnknown(error, 400, undefined, request);
  }
}
