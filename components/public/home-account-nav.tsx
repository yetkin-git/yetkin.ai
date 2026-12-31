import { Suspense } from "react";
import type { Route } from "next";
import { LinkButton } from "@/components/ui/link-button";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { getSession } from "@/lib/kernel/auth/session";
import {
  AUTH_SIGNUP_FIRST_VALUE_NEXT,
  buildCitizenLoginHref,
  buildCitizenRegisterHref,
  markSignupFirstValueLanding,
} from "@/lib/kernel/auth/redirects";

/**
 * Genel giriş bağlantısı mevcut kullanıcıyı ticari kokpite döndürür.
 * Genel kayıt bağlantısı ise B-03 ilk-değer sözleşmesini izler: yeni hesap
 * boş panele değil Tezgâh'ın ilk üretim akışına iner. Ürün/plan kartlarındaki
 * özel CTA'lar kendi `next` hedeflerini ayrıca taşır.
 */
const PUBLIC_AUTH_LOGIN_NEXT = "/panel/e-ticaret" as const;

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
  const loginHref = buildCitizenLoginHref(PUBLIC_AUTH_LOGIN_NEXT) as Route;
  const registerHref = buildCitizenRegisterHref(
    markSignupFirstValueLanding({ next: AUTH_SIGNUP_FIRST_VALUE_NEXT, type: "signup" }),
  ) as Route;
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
