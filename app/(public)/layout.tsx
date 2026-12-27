import type { ReactNode } from "react";
import { PublicTopBar } from "@/components/public/public-top-bar";
import { LegalSiteFooter } from "@/components/legal/legal-site-footer";
import { PublicSemClickTracker } from "@/components/public/public-sem-click-tracker";

/**
 * Kamu kabuğu (M-03).
 *
 * Üst menü **tek yerde**: `PublicTopBar`. Ana sayfa bu bileşeni kullanır ve kendi
 * `<header>`'ını basmaz — böylece çift header doğmaz. Diğer kamu sayfaları
 * (`/fiyatlandirma`, `/kurumsal`, `/rehber`, `/legal`, `/iletisim`, `/hakkimizda`,
 * `/sozluk`, `/tetkik`, `/career/vitrin`) da aynı navigasyonu görür.
 *
 * Üst menü `sticky top-0 z-40`'tır (kaydırmada üstte kalır); alt bilgi akış düzenindedir
 * (sabit katman yoktur), içerik arama motoru için normal akışta kalır.
 */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicTopBar />
      <PublicSemClickTracker />
      {/* P1-04: alt bilgi akış düzeninde (sabit değil); içerik altına boşluk gerekmez. */}
      <main>{children}</main>
      <LegalSiteFooter />
    </>
  );
}
