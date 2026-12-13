"use client";

import { RoomErrorView } from "@/components/ui/room-error";
import { ANASAYFA_NAV_LABEL } from "@/lib/copy/platform-discovery";
import { PUBLIC_SEN } from "@/lib/copy/sen-voice/public";

export default function DashboardError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <RoomErrorView
      error={error}
      retry={retry}
      eyebrow={ANASAYFA_NAV_LABEL}
      description={PUBLIC_SEN.error.rooms.dashboard}
      backHref="/dashboard"
      backLabel="Çalışma alanıma dön"
    />
  );
}
