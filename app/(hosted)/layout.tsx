import type { ReactNode } from "react";

/**
 * Çerçevesiz yayın kabuğu.
 *
 * Müşteri vitrini (`/v/[slug]` ve özel alan adı) platformun üst menüsünü ve alt bilgisini
 * göstermez: `(public)` layout'u bu grupta yoktur. Burada bilinçli olarak sarmalayıcı,
 * menü veya altlık basılmaz; yalnız çocuğu geçirir.
 */
export default function HostedLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
