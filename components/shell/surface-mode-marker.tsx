"use client";

import { useEffect } from "react";
import { SURFACE_MODE_COOKIE, type SurfaceMode } from "@/lib/ui/surface-mode";

/**
 * Görünmez işaretçi: hangi kabuk çizildiyse kipi çereze yazar. Böylece oturumlu kullanıcı
 * dış menüden `/tezgah` açınca vitrin kabuğunda kalır; sidebar'dan açınca panelde.
 * Oturumlu `/career` çerezden bağımsız `AppShell` basar.
 */
export function SurfaceModeMarker({ mode }: { mode: SurfaceMode }) {
  useEffect(() => {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${SURFACE_MODE_COOKIE}=${mode}; Path=/; Max-Age=86400; SameSite=Lax${secure}`;
  }, [mode]);
  return null;
}
