import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { AppShell } from "@/components/shell/app-shell";
import { BreadcrumbOverrideProvider } from "@/components/shell/header-breadcrumb";
import { PublicTopBar } from "@/components/public/public-top-bar";
import { RoomScope } from "@/components/theme/room-scope";
import { ActionBridgeProvider } from "@/components/ui/action-bridge";
import { getSession } from "@/lib/kernel/auth/session";
import { resolveSurfaceMode, SURFACE_MODE_COOKIE } from "@/lib/ui/surface-mode";

/**
 * Çift kabuklu rota kabuğu (`/tezgah`; misafir `/career` layout'u).
 *
 * `/e-ticaret`, `/hibe`, `/kurumsal` `app/(public)` altında olduğu için hep temiz üst menülü
 * kabuktadır. Tezgâh aynı üst menüden açıldığında aynı kabukta kalmalı; koyu sol Sidebar
 * yalnız oturumlu çalışma modunda (`panel`) devreye girer.
 *
 * Oturumlu `/career` kabuğu burada seçilmez — `app/career/page.tsx` doğrudan `AppShell`
 * basar (`/panel/*` ve `/kurumsal/ilanlar` ile aynı Çalışma Alanı bütünlüğü).
 *
 * - Misafir → `PublicTopBar` kabuğu (oturum yoksa panel yok).
 * - Oturumlu + `vitrin` kipi (dış menüden gelmiş) → `PublicTopBar` kabuğu.
 * - Oturumlu + `panel` kipi (varsayılan; "Çalışma alanına geç" / sidebar) → `AppShell`.
 */
export async function SurfaceShell({ children }: { children: ReactNode }) {
  const session = await getSession();
  const raw = session ? (await cookies()).get(SURFACE_MODE_COOKIE)?.value : null;
  if (resolveSurfaceMode(raw, session != null) === "panel") {
    return <AppShell>{children}</AppShell>;
  }
  return (
    <>
      <PublicTopBar />
      <RoomScope>
        <ActionBridgeProvider>
          <BreadcrumbOverrideProvider>
            <main className="relative px-4 pt-3 pb-4 sm:px-6 lg:px-8">{children}</main>
          </BreadcrumbOverrideProvider>
        </ActionBridgeProvider>
      </RoomScope>
    </>
  );
}
