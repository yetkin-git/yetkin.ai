import type { Metadata } from "next";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { HostedSitesPanel } from "@/components/tezgah/hosted-sites-panel";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { getSession } from "@/lib/kernel/auth/session";
import { buildCitizenLoginHref } from "@/lib/kernel/auth/redirects";
import { loadHostedOwnerBoard } from "@/lib/tezgah/hosting/owner-board";

/**
 * Sitelerim — barındırılan site yönetimi (oturum zorunlu, arama motoruna kapalı).
 * Veri yalnız oturum sahibinin satırlarıdır (`loadHostedOwnerBoard`, `userId` ile sınırlı).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sitelerim",
  robots: { index: false, follow: false },
};

export default async function HostedSitesPage() {
  const session = await getSession();
  if (!session) {
    redirect(buildCitizenLoginHref("/tezgah/sitelerim"));
  }
  const board = await loadHostedOwnerBoard(session.id);
  const nowMs = new Date().getTime();
  return (
    <RoomFrame className="space-y-3">
      <div className="print:hidden">
        <LinkButton
          href={"/tezgah?tool=dukkan" as Route}
          variant="outline"
          size="sm"
          data-tezgah-back-to-dukkan=""
        >
          ← Web Site Oluşturucuya Dön
        </LinkButton>
      </div>
      <PageHeader
        eyebrow="Tezgâh"
        title="Sitelerim"
        description="Sitelerini yayına al, özel alan adı bağla ve sohbetle güncelle."
        tight
      />
      <HostedSitesPanel board={board} nowMs={nowMs} />
    </RoomFrame>
  );
}
