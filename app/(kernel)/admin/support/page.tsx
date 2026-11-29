import type { Metadata } from "next";
import { AdminSupportDesk } from "@/components/kernel/admin-support-desk";
import { AuthNeeded } from "@/components/ui/auth-needed";
import { Forbidden } from "@/components/ui/forbidden";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { ADMIN_SEN } from "@/lib/copy/sen-voice/admin";
import { ADMIN_SURFACE_PATH } from "@/lib/kernel/admin/types";
import { resolveSuperAdminAccess } from "@/lib/kernel/auth/session";
import { listSupportQueue } from "@/lib/kernel/support/store";

export const metadata: Metadata = {
  title: "Destek Masası",
  robots: { index: false, follow: false },
};

export default async function AdminSupportPage() {
  const access = await resolveSuperAdminAccess();
  const signedIn = access.kind !== "unauthenticated";
  const isAdmin = access.kind === "ok";
  const copy = ADMIN_SEN.support;

  let queue = null as Awaited<ReturnType<typeof listSupportQueue>> | null;
  let unavailable = false;
  if (access.kind === "ok") {
    try {
      queue = await listSupportQueue({ status: "OPEN", page: 1 });
    } catch {
      unavailable = true;
      queue = { items: [], page: 1, pageSize: 20, total: 0 };
    }
  }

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
      ) : !isAdmin ? (
        <Forbidden message={ADMIN_SEN.forbidden} />
      ) : queue ? (
        <AdminSupportDesk queue={queue} unavailable={unavailable} />
      ) : null}
    </RoomFrame>
  );
}
