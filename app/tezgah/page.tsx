import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TezgahWorkbench } from "@/components/tezgah/workbench";
import { TezgahContextualBridges } from "@/components/kernel/contextual-bridge-presets";
import { parseBridgeKaynak } from "@/lib/kernel/contextual-bridge-params";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { getSession } from "@/lib/kernel/auth/session";
import { loadIdentityBoard } from "@/lib/kernel/identity/load";
import { SIGNUP_FIRST_VALUE_PARAM } from "@/lib/kernel/auth/redirects";
import { tezgahRelocatedOsHref } from "@/lib/tezgah/catalog";

export const metadata: Metadata = pageMetadata({
  ...PAGE_SEO.tezgah,
  robots: { index: true, follow: true },
});

export default async function TezgahPage({
  searchParams,
}: {
  searchParams: Promise<{ tool?: string | string[]; kaynak?: string | string[] }>;
}) {
  const query = await searchParams;
  const rawTool = Array.isArray(query.tool) ? query.tool[0] : query.tool;
  // P1-2: `?kaynak=` köprü geri-dönüş koruması için okunur.
  const bridgeCameFrom = parseBridgeKaynak(query.kaynak);
  const moved = tezgahRelocatedOsHref(rawTool);
  if (moved) {
    redirect(moved);
  }
  // Doğrudan araç girişi (`?tool=tetkik` vb.): büyük hero ve Sitelerim satırı
  // kompakt şeritte toplanır; parametresiz hub tam seçim görünümünü korur.
  const focusedToolEntry = typeof rawTool === "string" && rawTool.trim().length > 0;
  // B-03: kayıt doğrulamasından gelen `?ilk=1` işareti. Değer ne olursa olsun
  // varlığı yeterli; sorgu içeriği güvenilmez girdidir, yalnız bayrak okunur.
  const queryBag = query as Record<string, string | string[] | undefined>;
  const rawFirst = queryBag[SIGNUP_FIRST_VALUE_PARAM];
  const firstVisit = (Array.isArray(rawFirst) ? rawFirst[0] : rawFirst) != null;
  const session = await getSession();
  const freelancerName = await loadTezgahFreelancerName(session);
  return (
    <RoomFrame className="space-y-3">
      {focusedToolEntry ? null : (
        <>
          <div className="flex flex-col gap-2 print:hidden sm:flex-row sm:items-end sm:justify-between sm:gap-3">
            <PageHeader
              eyebrow="Tezgâh"
              title={firstVisit ? "Tezgâh — İlk çıktını al, tek alan yeter" : "Tezgâh — Dakikalar içinde kullanıma hazır çıktı"}
              tight
              className="min-w-0"
            />
            <div
              id="tezgah-header-quota"
              className="flex h-5 max-w-full shrink-0 items-center justify-end whitespace-nowrap sm:min-w-52"
            />
          </div>
          {session ? (
            <p className="text-sm print:hidden">
              <Link href="/tezgah/sitelerim" className="font-semibold underline underline-offset-4">
                Sitelerim
              </Link>{" "}
              — yayındaki sitelerini yönet, sohbetle güncelle.
            </p>
          ) : null}
        </>
      )}
      {firstVisit ? (
        <p
          data-tezgah-first-visit=""
          className="rounded-[var(--radius-card)] border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm leading-6 text-emerald-950 print:hidden"
        >
          Hoş geldin. Site adresini yaz, «Analizi Başlat»a bas: SEO ve satış performansını
          hazır alacaksın. Hiçbir şeyi elle kurman gerekmez. Ticari panel için{" "}
          <Link href="/e-ticaret#eticaret-planlar" className="font-semibold underline underline-offset-2">
            e-ticaret planlarını gör
          </Link>{" "}
          veya{" "}
          <Link href="/fiyatlandirma" className="font-semibold underline underline-offset-2">
            tüm fiyatları karşılaştır
          </Link>
          .
        </p>
      ) : null}
      <Suspense
        fallback={
          <div
            aria-busy="true"
            aria-live="polite"
            className="min-h-[34rem] rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 print:hidden sm:min-h-[38rem]"
            data-tezgah-loading-skeleton=""
          >
            <span className="sr-only">Tezgâh açılıyor</span>
            <div className="flex flex-wrap gap-2">
              <div className="h-8 w-32 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              <div className="h-8 w-28 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              <div className="h-8 w-36 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <div className="h-5 w-24 animate-pulse rounded bg-[var(--surface-muted)]" />
                <div className="h-12 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
                <div className="h-24 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
                <div className="h-11 w-40 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              </div>
              <div className="hidden space-y-3 lg:col-span-7 lg:block">
                <div className="h-5 w-32 animate-pulse rounded bg-[var(--surface-muted)]" />
                <div className="h-40 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
                <div className="h-24 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              </div>
            </div>
          </div>
        }
      >
        <TezgahWorkbench freelancerName={freelancerName} signedIn={session != null} />
      </Suspense>
      {/* P1-2: misafir/genel görünümde E-Ticaret + Hibe köprüsü. Üye çalışma
          alanında kokpit köprüleri zaten vardır; burada yalnız misafire basılır. */}
      {session ? null : <TezgahContextualBridges cameFrom={bridgeCameFrom} className="print:hidden" />}
    </RoomFrame>
  );
}

async function loadTezgahFreelancerName(session: Awaited<ReturnType<typeof getSession>>): Promise<string> {
  if (!session) {
    return "";
  }
  const board = await loadIdentityBoard(session.id);
  return (board?.user?.displayName ?? "").trim().slice(0, 80);
}
