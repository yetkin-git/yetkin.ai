import "server-only";

import { getPrisma } from "@/lib/kernel/db";

export type OpenPaymentOrderPurposeRow = {
  merchantOid: string;
  status: "PENDING" | "PAID" | "CLEARED";
  purpose: string;
};

export async function loadOpenPaymentOrdersForPurposeFamily(input: {
  userId: string;
  purpose: string;
  purposePrefix?: string;
}): Promise<{ rows: OpenPaymentOrderPurposeRow[]; failedAttempts: number }> {
  const prisma = getPrisma();
  const purposeFilter = {
    OR: [
      { purpose: input.purpose },
      ...(input.purposePrefix ? [{ purpose: { startsWith: input.purposePrefix } }] : []),
    ],
  };
  const [rows, failedAttempts] = await Promise.all([
    prisma.paymentOrder.findMany({
      where: {
        userId: input.userId,
        status: { in: ["PENDING", "PAID", "CLEARED"] },
        ...purposeFilter,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { merchantOid: true, status: true, purpose: true },
    }),
    prisma.paymentOrder.count({
      where: {
        userId: input.userId,
        status: "FAILED",
        ...purposeFilter,
      },
    }),
  ]);
  return {
    rows: rows.flatMap((row) =>
      row.status === "PENDING" || row.status === "PAID" || row.status === "CLEARED"
        ? [{ merchantOid: row.merchantOid, status: row.status, purpose: row.purpose }]
        : [],
    ),
    failedAttempts,
  };
}
