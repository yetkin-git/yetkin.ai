import type { Metadata } from "next";
import type { Route } from "next";
import { ClaimOrderForm } from "@/components/auth/claim-order-form";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { LegalBackToHome } from "@/components/legal/legal-back-to-home";
import { buildCitizenLoginHref } from "@/lib/kernel/auth/redirects";
import { unindexedPageMetadata } from "@/lib/copy/seo";
import { isClaimTokenShaped, loadClaimOrder } from "@/lib/tezgah/guest-claim";

/**
 * Faz 3 / §4.1 — `/claim/[token]` hesap sahiplenme sayfası.
 *
 * Misafir ödeme onaylandıktan sonra e-postadaki bağlantı buraya iner. Kullanıcı
 * şifresini belirler veya mevcut hesabını doğrular; defter ve Pro erişimi tamamlanır.
 *
 * Dürüstlük: token tek kullanımlık ve sürelidir. Kullanılmış/süresi geçmiş token
 * "geçerli değil" der ve **hesap açmaz**. Ödeme onaylanmamışsa (PENDING) sayfa
 * "biraz sonra tekrar gel" der; uydurma "hazır" mesajı basılmaz.
 *
 * `index: false`: bu sayfa kişisel bir bağdır; arama motoruna girmemeli.
 */
export const metadata: Metadata = {
  ...unindexedPageMetadata({
    title: "Siparişini hesabına bağla",
    description: "Misafir ödemeni hesabına bağla ve Tezgâh Pro'yu aç.",
  }),
  referrer: "no-referrer",
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative mx-auto max-w-xl px-6 pb-20 pt-16">
      <div className="relative space-y-6">
        <LegalBackToHome />
        {children}
      </div>
    </main>
  );
}

export default async function ClaimOrderPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!isClaimTokenShaped(token)) {
    return (
      <Shell>
        <h1 className="text-3xl font-semibold tracking-tight">Bu bağlantı eksik veya bozuk</h1>
        <Card>
          <p className="text-sm leading-6 text-[var(--muted)]">
            Bağlantı eksik veya bozuk. E-postandaki bağlantının tamamını açtığından emin ol.
          </p>
          <div className="mt-4">
            <LinkButton href="/" variant="outline" size="sm">
              Ana sayfa
            </LinkButton>
          </div>
        </Card>
      </Shell>
    );
  }

  const claim = await loadClaimOrder(token);
  if (!claim.ok) {
    return (
      <Shell>
        <h1 className="text-3xl font-semibold tracking-tight">Hesap bağlantısı</h1>
        <Card>
          <p className="text-sm leading-6 text-[var(--muted)]">{claim.message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <LinkButton
              href={buildCitizenLoginHref(`/claim/${token}`) as Route}
              variant="outline"
              size="sm"
            >
              Giriş yap
            </LinkButton>
            <LinkButton href="/iletisim" variant="outline" size="sm">
              Destek
            </LinkButton>
          </div>
        </Card>
      </Shell>
    );
  }

  const email = (claim.order.guestEmail ?? "").trim();
  return (
    <Shell>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--safir-deep)]">
        Misafir ödeme
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">Siparişini hesabına bağla</h1>
      <p className="text-sm leading-6 text-[var(--muted)]">
        Ödemen onaylandı. Yeni hesap için şifre belirle veya mevcut hesabının şifresini kullan.
        Sipariş bağlanınca Tezgâh Pro erişimin açılır.
      </p>
      <Card>
        <ClaimOrderForm token={token} email={email} />
      </Card>
      <p className="text-xs leading-5 text-[var(--muted)]">
        Bağlantı siparişi yalnız bir kez teslim eder. İşlem tamamlanmazsa aynı bağlantı ve
        şifreyle tekrar dene. Başarılı olduktan sonra normal giriş ekranını kullanabilirsin.
      </p>
    </Shell>
  );
}
