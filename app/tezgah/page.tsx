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
          <div className="flex items-end justify-between gap-3 print:hidden">
            <PageHeader
              eyebrow="Tezgâh"
              title={firstVisit ? "Tezgâh — İlk çıktını al, tek alan yeter" : "Tezgâh — Dakikalar içinde kullanıma hazır çıktı"}
              tight
              className="min-w-0"
            />
            <div id="tezgah-header-quota" className="shrink-0" />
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
          Hoş geldin. Site adresini yaz, «Analizi Başlat»a bas: SEO, ikna ve dönüşüm karnesini
          hazır alacaksın. Hiçbir şeyi elle kurman gerekmez.
        </p>
      ) : null}
      <Suspense
        fallback={<p className="text-sm text-[var(--muted)] print:hidden">Tezgâh açılıyor</p>}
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
