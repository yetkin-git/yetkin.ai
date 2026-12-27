import { Suspense } from "react";
import type { Route } from "next";
import { LinkButton } from "@/components/ui/link-button";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { getSession } from "@/lib/kernel/auth/session";
import {
  buildCitizenLoginHref,
  buildCitizenRegisterHref,
} from "@/lib/kernel/auth/redirects";

/**
 * Kamu üst menü hesap CTA'ları için varsayılan ilk-değer niyeti.
 * Ana sayfanın ticari önceliği Yetkin Commerce'dir; çıplak login/register
 * boş kokpite düşürmez. Kayıt/giriş dönüşü mağaza panelinin plan seçimine iner.
 */
const PUBLIC_AUTH_FIRST_VALUE_NEXT = "/panel/e-ticaret" as const;

/**
 * Ana sayfa hesap nav’ı — `getSession` HTML kabuğunu (LCP AVIF) bloklamasın.
 * Misafir fallback SpeedVitals/Lighthouse oturumsuz koşusuyla aynı CTA’yı basar.
 */
export function HomeAccountNav() {
  return (
    <Suspense fallback={<HomeAccountNavLinks session={null} />}>
      <HomeAccountNavResolved />
    </Suspense>
  );
}

async function HomeAccountNavResolved() {
  const session = await getSession();
  return <HomeAccountNavLinks session={Boolean(session)} />;
}

function HomeAccountNavLinks({ session }: { session: boolean | null }) {
  const copy = SEN_VOICE.public.home;
  const loginHref = buildCitizenLoginHref(PUBLIC_AUTH_FIRST_VALUE_NEXT) as Route;
  const registerHref = buildCitizenRegisterHref(PUBLIC_AUTH_FIRST_VALUE_NEXT) as Route;
  return (
    <nav
      aria-label="Hesap"
      className="ml-auto flex min-h-11 min-w-0 flex-nowrap items-center justify-end gap-2"
    >
      {session ? (
        <LinkButton href="/dashboard" size="sm" prefetch={false}>
          {copy.cockpitCta}
        </LinkButton>
      ) : (
        <>
          <LinkButton href={loginHref} variant="outline" size="sm" prefetch={false}>
            {copy.loginCta}
          </LinkButton>
          <LinkButton href={registerHref} size="sm" prefetch={false}>
            {copy.registerCta}
          </LinkButton>
        </>
      )}
    </nav>
  );
}
