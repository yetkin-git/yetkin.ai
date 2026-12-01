import Link from "next/link";
import { ObfuscatedEmailText } from "@/components/legal/obfuscated-email";
import {
  LEGAL_FOOTER_LINKS,
  LEGAL_PAGE_TITLE,
} from "@/lib/copy/legal-launch";
import {
  PLATFORM_DISCOVERY_LINKS,
  PLATFORM_DISCOVERY_NAV_LABEL,
} from "@/lib/copy/platform-discovery";

/**
 * P1-04: dokunma hedefi en az 44px ve okunur metin (`text-sm`). Eski `text-[11px]` ve
 * `py-1` bağlantılar mobilde 24px altında kalıyordu.
 */
const linkClassName =
  "inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-md px-2 text-sm font-medium text-[var(--muted)] transition-colors hover:text-[var(--foreground)] hover:underline sm:px-2.5";

/**
 * Kamu ön sayfaları (/ , /legal/*, /iletisim) alt bilgisi.
 * P1-04: sabit (fixed) değil, normal akışta. Sabit alt bilgi mobilde içeriğin ve
 * sekme çubuğunun üstüne biniyordu; bu yüzden içerik bir boşlukla itilmiyor.
 */
export function LegalSiteFooter() {
  return (
    <footer className="mt-12 border-t border-[var(--border)] bg-[var(--surface)]/60">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        <nav
          aria-label={PLATFORM_DISCOVERY_NAV_LABEL}
          className="flex max-w-full flex-wrap items-center justify-center gap-x-0.5 gap-y-1 sm:gap-x-1"
        >
          {PLATFORM_DISCOVERY_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              title={link.title}
              prefetch={false}
              className={linkClassName}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <nav
          aria-label={LEGAL_PAGE_TITLE}
          className="flex max-w-full flex-wrap items-center justify-center gap-x-0.5 gap-y-1 sm:gap-x-1"
        >
          <Link
            href="/kurumsal"
            title="Kurumsal teklif"
            prefetch={false}
            className={linkClassName}
          >
            Kurumsal
          </Link>
          {LEGAL_FOOTER_LINKS.map((link) => {
            if (link.href.startsWith("mailto:")) {
              return (
                <a
                  key={link.href}
                  href={link.href.replace("@", "%40")}
                  title="Destek"
                  className={linkClassName}
                  suppressHydrationWarning
                >
                  <ObfuscatedEmailText email={link.label} />
                </a>
              );
            }
            return (
              <Link
                key={link.href}
                href={link.href}
                title={link.title}
                prefetch={false}
                className={linkClassName}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </footer>
  );
}
