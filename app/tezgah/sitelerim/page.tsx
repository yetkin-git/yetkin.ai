import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HostedSitesPanel } from "@/components/tezgah/hosted-sites-panel";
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
  return (
    <RoomFrame className="space-y-3">
      <PageHeader
        eyebrow="Tezgâh"
        title="Sitelerim"
        description="Sitelerini yayına al, özel alan adı bağla ve sohbetle güncelle."
        tight
      />
      <HostedSitesPanel board={board} />
    </RoomFrame>
  );
}
