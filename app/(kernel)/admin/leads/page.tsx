import type { Metadata } from "next";
import { AdminPublicLeads } from "@/components/kernel/admin-public-leads";
import { AuthNeeded } from "@/components/ui/auth-needed";
import { Card } from "@/components/ui/card";
import { Forbidden } from "@/components/ui/forbidden";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { ADMIN_SEN } from "@/lib/copy/sen-voice/admin";
import {
  loadPublicLeadBoard,
  parsePublicLeadSourceFilter,
  parsePublicLeadStatusFilter,
} from "@/lib/kernel/admin/public-lead-load";
import { ADMIN_SURFACE_PATH } from "@/lib/kernel/admin/types";
import { resolveSuperAdminAccess } from "@/lib/kernel/auth/session";

export const metadata: Metadata = {
  title: "Leadler",
  robots: { index: false, follow: false },
};

export default async function AdminLeadsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await resolveSuperAdminAccess();
  const signedIn = access.kind !== "unauthenticated";
  const isAdmin = access.kind === "ok";
  const copy = ADMIN_SEN.leads;
  const params = (await searchParams) ?? {};
  const pageRaw = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1;
  const status = parsePublicLeadStatusFilter(
    typeof params.status === "string" ? params.status : "ALL",
  );
  const source = parsePublicLeadSourceFilter(
    typeof params.source === "string" ? params.source : "ALL",
  );
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const board =
    access.kind === "ok" ? await loadPublicLeadBoard(access.user, { page, status, source, query }) : null;

  return (
    <RoomFrame>
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        description={copy.description}
        actions={
          <LinkButton href={ADMIN_SURFACE_PATH} variant="ghost" size="sm">
            {copy.back}
          </LinkButton>
        }
      />
      {!signedIn ? (
        <AuthNeeded message={ADMIN_SEN.auth} />
      ) : !isAdmin || board?.access === "forbidden" ? (
        <Forbidden message={ADMIN_SEN.forbidden} />
      ) : board?.access !== "ok" ? (
        <p className="text-sm text-[var(--muted)]">{copy.unavailable}</p>
      ) : (
        <Card eyebrow={copy.eyebrow} title={copy.title}>
          <AdminPublicLeads
            rows={board.rows}
            page={board.page}
            pageSize={board.pageSize}
            total={board.total}
            status={board.status}
            source={board.source}
            query={board.query}
          />
        </Card>
      )}
    </RoomFrame>
  );
}
