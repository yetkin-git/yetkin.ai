import type { ReactNode } from "react";
import { SurfaceShell } from "@/components/shell/surface-shell";
import { LegalColophonStrip } from "@/components/legal/legal-colophon-strip";

export default function CareerLayout({ children }: { children: ReactNode }) {
  return (
    <SurfaceShell>
      {children}
      <LegalColophonStrip />
    </SurfaceShell>
  );
}
