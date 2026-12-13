import type { ReactNode } from "react";
import { LegalColophonStrip } from "@/components/legal/legal-colophon-strip";
import { SurfaceShell } from "@/components/shell/surface-shell";
import { getSession } from "@/lib/kernel/auth/session";

/**
 * Kariyer kabuğu.
 *
 * Misafir → `SurfaceShell` kamu üst menüsü (`PublicCareerPanel` vitrini).
 * Oturumlu → kabuk `app/career/page.tsx` içinde `AppShell` ile basılır; `yetkin_yuzey=vitrin`
 * çerezi sol menüyü düşürmesin diye burada `SurfaceShell` seçilmez.
 */
export default async function CareerLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (session) {
    return <>{children}</>;
  }
  return (
    <SurfaceShell>
      {children}
      <LegalColophonStrip />
    </SurfaceShell>
  );
}
