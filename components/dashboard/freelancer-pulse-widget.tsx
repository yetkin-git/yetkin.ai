"use client";

import { formatMinor } from "@/lib/kernel/money/format";
import { PulseCard } from "@/components/ui/pulse-card";
import { useDashboardPulse } from "@/components/dashboard/dashboard-pulse-provider";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { MARKETPLACE_SPLIT_LIVE } from "@/lib/kernel/payments/marketplace-split-live";
import { isFreelancerPublicSurfaceLocked } from "@/lib/kernel/compliance/circuit-breakers";

export function FreelancerPulseWidget() {
  const { freelancer: pulse } = useDashboardPulse();
  if (isFreelancerPublicSurfaceLocked()) {
    return null;
  }
  const copy = SEN_VOICE.dashboard.pulse;
  const activeJobs = pulse.fundedAsClient + pulse.fundedAsFreelancer;
  const escrowLine = MARKETPLACE_SPLIT_LIVE
    ? copy.freelancerEscrow(formatMinor(pulse.pendingEscrowMinor, pulse.currencyCode))
    : copy.freelancerEscrowInactive;

  return (
    <PulseCard
      title={copy.freelancerTitle}
      live={pulse.live}
      liveHint={copy.freelancerLiveHint}
      unavailableHint={copy.unavailable}
      href="/freelancer"
      hrefLabel={copy.freelancerHrefLabel}
      stats={[
        { label: copy.freelancerOpen, value: pulse.live ? pulse.openJobsPosted : "—" },
        { label: copy.freelancerActive, value: pulse.live ? activeJobs : "—" },
      ]}
    >
      {pulse.live ? escrowLine : copy.unavailable}
    </PulseCard>
  );
}
