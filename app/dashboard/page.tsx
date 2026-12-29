import type { Metadata } from "next";
import { PublicHomePanel } from "@/components/dashboard/public-home-panel";
import { CommandCenter } from "@/components/dashboard/command-center";
import { NextBestActionCard } from "@/components/dashboard/next-best-action-card";
import { DashboardPulseProvider } from "@/components/dashboard/dashboard-pulse-provider";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { emptyDashboardPulse, loadDashboardPulse } from "@/app/api/dashboard/pulse/load";
import {
  assembleSignedInCommand,
  readMemberKurumsalQuota,
  readMemberTezgahQuota,
} from "@/app/dashboard/load-command";
import { readHibeCommandCounts } from "@/lib/yetkinhibe/os-load";
import { loadOwnerStores } from "@/lib/commerce/cockpit-load";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { getSession, requirePageSession } from "@/lib/kernel/auth/session";
import { loadIdentityBoard } from "@/lib/kernel/identity/load";

export const metadata: Metadata = {
  title: "Çalışma Alanım",
  description: "Oturum sahibinin kişisel çalışma paneli; arama dizinine eklenmez.",
  robots: { index: false, follow: false },
};

/** RSC nabız+kimlik; Hobby 10s tavanı bağlar. */
export const maxDuration = 15;

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    return <PublicHomePanel />;
  }
  return <SignedInDashboard />;
}

async function SignedInDashboard() {
  const copy = SEN_VOICE.dashboard;
  const session = await requirePageSession();
  const pulse = await loadDashboardPulse(session.id).catch(() => emptyDashboardPulse());
  const [board, stores, quota, hibe, kurumsal] = await Promise.all([
    loadIdentityBoard(session.id),
    loadOwnerStores(session.id).catch(() => ({ kind: "down" as const })),
    readMemberTezgahQuota(session.id),
    readHibeCommandCounts(session.id),
    readMemberKurumsalQuota(session.id),
  ]);
  const command = assembleSignedInCommand({ pulse, stores, quota, hibe, kurumsal });
  const title = copy.welcomeTitle({
    signedIn: true,
    displayName: board?.user?.displayName,
  });

  return (
    <DashboardPulseProvider initialPulse={command.pulse}>
      <RoomFrame className="space-y-3">
        <div className="space-y-2">
          <PageHeader compact eyebrow={copy.eyebrow} title={title} description={copy.welcomeLead} />
          <NextBestActionCard />
        </div>
        <CommandCenter model={command.model} />
      </RoomFrame>
    </DashboardPulseProvider>
  );
}
