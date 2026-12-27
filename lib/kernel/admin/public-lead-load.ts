import "server-only";

import { isSupabaseUserId } from "@/lib/kernel/auth/ids";
import { isSuperAdminActor, type SuperAdminActor } from "@/lib/kernel/auth/super-admin";
import { getPrisma } from "@/lib/kernel/db";
import type {
  PublicLeadAdminRow,
  PublicLeadSourceFilter,
  PublicLeadStatusFilter,
} from "@/lib/kernel/admin/public-lead-parse";
import {
  parsePublicLeadSourceFilter,
  parsePublicLeadStatusFilter,
  summarizePublicLeadContext,
} from "@/lib/kernel/admin/public-lead-parse";
import { isPublicLeadSource, isPublicLeadStatus } from "@/lib/kernel/public-lead";

export const PUBLIC_LEAD_ADMIN_PAGE_SIZE = 50 as const;

export type PublicLeadBoardResult =
  | { access: "forbidden" }
  | { access: "unavailable" }
  | {
      access: "ok";
      rows: PublicLeadAdminRow[];
      page: number;
      pageSize: number;
      total: number;
      status: PublicLeadStatusFilter;
      source: PublicLeadSourceFilter;
      query: string;
    };

export async function loadPublicLeadBoard(
  actor: SuperAdminActor,
  input?: { page?: number; status?: PublicLeadStatusFilter; source?: PublicLeadSourceFilter; query?: string },
): Promise<PublicLeadBoardResult> {
  if (!isSupabaseUserId(actor.id) || !isSuperAdminActor(actor)) {
    return { access: "forbidden" };
  }
  const page = Math.max(1, Math.floor(input?.page ?? 1));
  const status = input?.status ?? "ALL";
  const source = input?.source ?? "ALL";
  const query = (input?.query ?? "").trim().slice(0, 160);
  try {
    const where = {
      ...(status === "ALL" ? {} : { status }),
      ...(source === "ALL" ? {} : { source }),
      ...(query ? { email: { contains: query, mode: "insensitive" as const } } : {}),
    };
    const prisma = getPrisma();
    const [total, rows] = await Promise.all([
      prisma.publicLead.count({ where }),
      prisma.publicLead.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PUBLIC_LEAD_ADMIN_PAGE_SIZE,
        take: PUBLIC_LEAD_ADMIN_PAGE_SIZE,
        select: {
          id: true,
          email: true,
          source: true,
          status: true,
          marketingConsent: true,
          contextJson: true,
          createdAt: true,
        },
      }),
    ]);
    return {
      access: "ok",
      page,
      pageSize: PUBLIC_LEAD_ADMIN_PAGE_SIZE,
      total,
      status,
      source,
      query,
      rows: rows.flatMap((row) =>
        isPublicLeadSource(row.source) && isPublicLeadStatus(row.status)
          ? [
              {
                id: row.id,
                email: row.email,
                source: row.source,
                status: row.status,
                marketingConsent: row.marketingConsent,
                contextSummary: summarizePublicLeadContext(row.contextJson),
                createdAt: row.createdAt.toISOString(),
              },
            ]
          : [],
      ),
    };
  } catch {
    return { access: "unavailable" };
  }
}

export { parsePublicLeadSourceFilter, parsePublicLeadStatusFilter };
