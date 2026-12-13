import Link from "next/link";
import { BrandIcon } from "@/components/ui/brand-icon";
import { IconHome } from "@/components/ui/icons";
import { HomeAccountNav } from "@/components/public/home-account-nav";
import { SurfaceModeMarker } from "@/components/shell/surface-mode-marker";
import { YETKIN_BRAND } from "@/lib/copy/brand";
import {
  ON_PANEL_NAV_LABEL,
  REHBER_NAV_LABEL,
  TEZGAH_NAV_LABEL,
} from "@/lib/copy/platform-discovery";

/**
 * Kamu sayfalarının ortak üst menüsü (M-03).
 *
 * Sorun: `app/(public)/layout.tsx` hiçbir üst menü basmıyordu. `/fiyatlandirma` →
 * `/hakkimizda` geçen kullanıcı navigasyonu kaybediyor, sayfanın en altına inip
 * 11 px'lik footer bağlarını arıyordu. İç bağlantı değeri (SEO) ve keşif (CRO)
 * aynı anda düşüyordu. Ana sayfa kendi `<header>`'ını taşıyordu — bu bileşen o
 * deseni **ortak** hâle getirir, böylece çift header doğmaz.
 *
 * Tasarım kararları:
 * - `sticky top-0 z-40`: menü kaydırmada ekranın üstünde kalır. `fixed` değil — akıştan
 *   çıkmaz, içeriğe ek üst boşluk gerekmez. Opak `--surface` zemin + alt kenarlık
 *   içerik altından okunabilirliği korur; dar ekranda `flex-wrap` ile taşma olmaz.
 * - `min-h-11` dokunma hedefi — mevcut ana sayfa bağlarıyla aynı erişilebilirlik.
 * - Hesap aksiyonları (`Giriş Yap` / `Ücretsiz Başla`) `HomeAccountNav`'dan gelir:
 *   `getSession()` Suspense içinde okunur, HTML kabuğu bloklanmaz.
 * - "Anasayfa" (`/`) marka bloğunun yanında ayrı, görünür bir bağdır. Kokpit
 *   (`/dashboard`) yalnız `HomeAccountNav` içindeki "Çalışma alanına geç"tir.
 * - "Fiyatlandırma" üst menüde görünür (K1): satın alma niyeti footer'a gömülmez.
 * - Etiketler `lib/copy/platform-discovery.ts` sabitlerinden okunur; rota yolları değişmez.
 * - `flex-wrap` + kompakt `px-2` menü: dar ekranda Fiyatlandırma eklense de taşma olmaz.
 */

export const PUBLIC_TOP_BAR_PATHS = [
  { href: "/e-ticaret", label: "E-Ticaret" },
  { href: "/hibe", label: "YetkinHibe" },
  { href: "/tezgah", label: TEZGAH_NAV_LABEL },
  { href: "/fiyatlandirma", label: "Fiyatlandırma" },
  { href: "/career", label: "Kariyer" },
  { href: "/kurumsal", label: "Kurumsal" },
  { href: "/rehber", label: REHBER_NAV_LABEL },
] as const;

const linkClassName =
  "inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]";

export function PublicTopBar() {
  return (
    <header
      data-public-top-bar=""
      className="sticky top-0 z-40 flex w-full max-w-full shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-[color-mix(in_srgb,var(--surface)_85%,transparent)] sm:px-6"
    >
      <Link
        href="/"
        aria-label={`${YETKIN_BRAND} ana sayfa`}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl pr-1"
      >
        <BrandIcon width={32} height={32} className="h-8 w-8" />
        <span className="text-sm font-semibold tracking-tight text-[var(--foreground)]">
          {YETKIN_BRAND}
        </span>
      </Link>
      <Link
        href="/"
        data-public-home-link=""
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] px-2.5 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
      >
        <IconHome className="h-4 w-4" aria-hidden />
        {ON_PANEL_NAV_LABEL}
      </Link>
      <nav aria-label="Kamu menüsü" className="flex flex-wrap items-center gap-0.5">
        {PUBLIC_TOP_BAR_PATHS.map((item) => (
          <Link key={item.href} href={item.href} className={linkClassName}>
            {item.label}
          </Link>
        ))}
      </nav>
      <HomeAccountNav />
      <SurfaceModeMarker mode="vitrin" />
    </header>
  );
}
