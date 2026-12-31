import type { Metadata } from "next";
import { KurumsalOfferForm } from "@/components/kurumsal/offer-form";
import { TrustBadgeList } from "@/components/pricing/trust-badge-list";
import { Card } from "@/components/ui/card";
import { IconCheck } from "@/components/ui/icons";
import { TipPanel } from "@/components/ui/public-hero";
import { PageHeader, RoomFrame } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { buildCitizenLoginHref } from "@/lib/kernel/auth/redirects";
import { getSession } from "@/lib/kernel/auth/session";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { loadKurumsalOfferPrices } from "@/lib/sales/kurumsal-offers";

export const metadata: Metadata = pageMetadata(PAGE_SEO.kurumsal);
export const dynamic = "force-dynamic";

const KURUMSAL_SELF_SERVE_PATH = "/kurumsal/ilanlar#kurumsal-paket" as const;

const VALUE_LINES = [
  "İlanı aç, YetkinCV ağırlıklı testle kısa listeyi dakikalar içinde al.",
  "Her paket ilan kotası verir; kapalı ilanlar kotadan düşmez.",
  "Doğrulanmış işveren rozeti ve CSV dışa aktarma işveren odasında.",
] as const;

function OfferChecks({ lines, featured }: { lines: readonly string[]; featured?: boolean }) {
  return (
    <ul className="mt-4 grid gap-2">
      {lines.map((line) => (
        <li key={line} className="flex items-start gap-2 text-sm leading-6">
          <IconCheck className={cn("mt-1 h-4 w-4 shrink-0", featured ? "text-emerald-300" : "text-emerald-500")} />
          <span className={featured ? "text-slate-100" : "text-[var(--foreground)]"}>{line}</span>
        </li>
      ))}
    </ul>
  );
}

function OfferCta({ featured }: { featured?: boolean }) {
  return (
    <a
      href="#kurumsal-teklif"
      className={cn(
        "mt-5 inline-flex min-h-10 w-full items-center justify-center rounded-xl px-4 text-sm font-semibold",
        featured
          ? "bg-white text-slate-950 shadow-md hover:bg-blue-50"
          : "bg-[var(--safir)] text-white hover:bg-[var(--safir-deep)]",
      )}
    >
      Talebi bırak
    </a>
  );
}

function ScreeningSelfServeCta({ signedIn }: { signedIn: boolean }) {
  const href = signedIn ? KURUMSAL_SELF_SERVE_PATH : buildCitizenLoginHref(KURUMSAL_SELF_SERVE_PATH);
  return (
    <div className="mt-5 grid gap-2">
      <a
        href={href}
        className="inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-white px-4 text-sm font-semibold text-slate-950 shadow-md hover:bg-blue-50"
        data-kurumsal-selfserve-cta=""
      >
        {signedIn ? "Paketi satın al" : "Giriş yap ve paketi aç"}
      </a>
      <a href="#kurumsal-teklif" className="text-center text-xs font-semibold text-blue-100 hover:underline">
        Ön talep bırak
      </a>
    </div>
  );
}

export default async function KurumsalSalesPage() {
  const [prices, session] = await Promise.all([loadKurumsalOfferPrices(), getSession()]);
  const teamPrice = prices.teamSeat;
  const screeningPrice = prices.jobScreening;

  return (
    <RoomFrame className="px-6 pb-16 pt-10">
      <section className="relative overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-slate-50 via-blue-50/80 to-white px-6 py-8 ring-1 ring-blue-100">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.22),transparent_68%)]"
        />
        <PageHeader
          eyebrow="Kurumsal İK & Yetenek Seçme"
          title="Doğru adayı dakikalar içinde seç"
          description="Satış paketini seç veya talebi bırak. İlan açma, eleme ve kısa liste tam operasyon kokpitinde yürür."
        />
        <TrustBadgeList />
        <ul className="mt-5 grid gap-2 sm:grid-cols-3" aria-label="Kurumsal değer">
          {VALUE_LINES.map((line) => (
            <li
              key={line}
              className="rounded-xl bg-white px-3 py-2 text-sm leading-6 text-slate-800 shadow-sm ring-1 ring-slate-200"
            >
              {line}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-3">
          {session ? (
            <a
              href="/kurumsal/ilanlar"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--safir)] px-4 text-sm font-semibold text-white hover:bg-[var(--safir-deep)]"
              data-kurumsal-cockpit-cta=""
            >
              İlan & Eleme Kokpitine Geç
            </a>
          ) : (
            <a href="/kurumsal/ilanlar" className="inline-flex text-sm font-semibold text-[var(--safir)]">
              İlan & Eleme Kokpitini Aç
            </a>
          )}
          <a href="#kurumsal-paketler" className="inline-flex text-sm font-semibold text-slate-700 hover:underline">
            Paketleri gör
          </a>
        </div>
      </section>

      <div id="kurumsal-paketler" className="grid scroll-mt-6 items-stretch gap-4 pt-6 lg:grid-cols-2">
        <article className="relative flex h-full flex-col rounded-[var(--radius-card)] bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 p-6 text-white shadow-xl ring-2 ring-blue-500">
          <span className="absolute -top-3 left-5 rounded-full bg-blue-500 px-3 py-1 text-[11px] font-bold tracking-wide text-white shadow-md">
            İK Paketi
          </span>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-200">
            İlan + otomatik eleme
          </p>
          <h2 className="mt-2 text-lg font-semibold tracking-tight text-white">
            Kurumsal ilan ve aday eleme
          </h2>
          <OfferChecks
            featured
            lines={[
              "Ağırlıklı YetkinCV vaka testi ile kısa liste.",
              "Her paket 3 ilan hakkı; kota dolunca yeni paket.",
              "Doğrulanmış işveren rozeti ve kamu dizininde görünürlük.",
              "CSV dışa aktarma, özet puanla sınırlıdır.",
            ]}
          />
          <p
            className="mt-5 text-3xl font-semibold tracking-tight text-white"
            data-price-honesty={screeningPrice.honesty}
          >
            {screeningPrice.label}
          </p>
          <ScreeningSelfServeCta signedIn={Boolean(session)} />
        </article>
        <article className="flex h-full flex-col rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
            Ekip yetkinliği
          </p>
          <h2 className="mt-2 text-lg font-semibold tracking-tight text-[var(--foreground)]">
            KOBİ ekip rozeti
          </h2>
          <OfferChecks
            lines={[
              "Şirket çalışanları için toplu yetkinlik ölçümü.",
              "Doğrulanabilir yetkinlik sertifikası.",
              "Tek teklif, kurumsal fatura künyesi.",
              "Ekip koltukları teklifle açılır.",
            ]}
          />
          <p
            className="mt-5 text-3xl font-semibold tracking-tight text-[var(--foreground)]"
            data-price-honesty={teamPrice.honesty}
          >
            {teamPrice.label}
          </p>
          <OfferCta />
        </article>
      </div>

      <div
        id="kurumsal-teklif"
        className="mt-4 grid scroll-mt-6 items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.7fr)]"
      >
        <Card title="Kurumsal talep" eyebrow="Kendin başlat">
          <KurumsalOfferForm />
        </Card>
        <TipPanel title="Kendin başlatınca ne olur">
          <p className="text-sm leading-6">
            Talebin kaydedilir; ekibimiz iş günü içinde inceleyip e-posta ile dönüş yapar. Bu formda kart çekilmez. İlan ve eleme işi{" "}
            <a href="/kurumsal/ilanlar" className="font-semibold text-[var(--safir)] hover:underline">
              /kurumsal/ilanlar
            </a>{" "}
            çalışma odasında yürür.
          </p>
        </TipPanel>
      </div>
    </RoomFrame>
  );
}
