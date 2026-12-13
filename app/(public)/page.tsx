import type { Metadata } from "next";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import {
  BadgeCheck,
  BookOpen,
  Building2,
  Calculator,
  FileSignature,
  FileText,
  Landmark,
  LayoutTemplate,
  Megaphone,
  ScanSearch,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Table2,
  type LucideIcon,
} from "lucide-react";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { PAGE_SEO, pageMetadata } from "@/lib/copy/seo";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { JsonLd } from "@/components/seo/json-ld";
import { LandingFaq } from "@/components/seo/landing-faq";
import { faqPageJsonLd, jsonLdDocument } from "@/lib/copy/json-ld";
import { HOME_LANDING_FAQ } from "@/lib/copy/sem-keywords";
import { HomeSocialProofStrip } from "@/components/public/home-social-proof-strip";
import { buildHomeProofLines, loadHomeSocialProof } from "@/lib/pricing/home-social-proof";

const GrantEligibilityWidget = dynamic(
  () =>
    import("@/components/hibe/grant-eligibility-widget").then(
      (mod) => mod.GrantEligibilityWidget,
    ),
  {
    loading: () => (
      <section
        id="home-grant"
        className="relative mt-8 min-h-[26rem] scroll-mt-24 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm sm:p-8"
        aria-busy="true"
        data-home-grant=""
      />
    ),
  },
);

/**
 * Marka iniş katmanı — kök adres (`/`).
 * Ticari vitrin: Tezgâh, e-ticaret, hibe ve YetkinCV. Kapalı odalar (Akademi / Junior / Young) basılmaz.
 *
 * M-03: üst menü `app/(public)/layout.tsx` → `PublicTopBar` bileşenindedir.
 * Bu sayfa kendi header öğesini **basmaz**; iki menü üst üste binmez.
 *
 * Ürün keşfi kamu vitrinlerine gider. Hesap gereken adımlar ürün yüzeyinde açıklanır.
 */
export const metadata: Metadata = pageMetadata({
  ...PAGE_SEO.home,
  robots: { index: true, follow: true },
});

/** Sayaçlar kahramanın TTFB'sine girmez; alt şerit kendi sınırında akar. */
async function HomeSocialProofSlot() {
  const proofLines = buildHomeProofLines(await loadHomeSocialProof());
  return <HomeSocialProofStrip lines={proofLines} />;
}

/**
 * Son iki sözcüğü bölünmez boşlukla bağlar; tek sözcük ("al.") alt satıra yalnız düşmez.
 * Kopya metni değişmez, yalnız görüntü katmanında uygulanır.
 */
function glueLastWords(text: string): string {
  const index = text.lastIndexOf(" ");
  return index > 0 ? `${text.slice(0, index)}\u00A0${text.slice(index + 1)}` : text;
}

/**
 * Bütünüyle tıklanabilir kart: kapsayıcı `relative`, ana bağlantı `after:absolute after:inset-0`
 * (stretched link) ile kartın tamamını kaplar; iç içe `<a>` oluşmaz.
 * Tek hareket: hover'da yalnız kartın kenarlık/gölgesi tepki verir; başlık ve düğme ayrı hover vermez.
 */
const CLICKABLE_CARD_CLASS =
  "relative cursor-pointer transition-[border-color,box-shadow] duration-200 hover:border-[var(--safir-deep)] hover:shadow-md focus-within:border-[var(--safir-deep)]";
const STRETCHED_LINK_CLASS =
  "after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-[var(--radius-card)] focus-visible:after:ring-2 focus-visible:after:ring-[var(--safir-deep)]";

/**
 * Görsel rol ayrımı (yalnız renk + ikon; metin ve bağlar kopyadan gelir).
 * Tailwind sınıfları tam yazılır; dinamik birleştirme JIT tarafından görülmez.
 */
type TrackTone = { icon: LucideIcon; strip: string; badge: string; note: string };

const TRACK_TONE_DEFAULT: TrackTone = {
  icon: Sparkles,
  strip: "bg-emerald-500",
  badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  note: "text-emerald-700",
};

/** Tezgâh (varsayılan, zümrüt) · E-Ticaret (safir) · Hibe (amber) · Kurumsal (indigo). */
const TRACK_TONE_BY_HREF: Record<string, TrackTone> = {
  "/e-ticaret": {
    icon: Store,
    strip: "bg-sky-600",
    badge: "bg-sky-50 text-sky-700 ring-sky-200",
    note: "text-sky-700",
  },
  "/hibe#home-grant": {
    icon: Landmark,
    strip: "bg-amber-500",
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    note: "text-amber-700",
  },
  "/kurumsal": {
    icon: Building2,
    strip: "bg-indigo-600",
    badge: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    note: "text-indigo-700",
  },
};

const RESOURCE_ICON_BY_HREF: Record<string, LucideIcon> = {
  "/tetkik": ScanSearch,
  "/pazaryeri-kar-hesaplama": Calculator,
  "/sanal-pos-komisyon-hesaplama": Calculator,
  "/kargo-desi-hesaplama": Calculator,
  "/sozluk": BookOpen,
  "/rehber": FileText,
  "/career/vitrin": BadgeCheck,
};

/**
 * Tezgâh hattı: kart başına işlev ikonu + sıcak vurgu. Sınıflar tam yazılır (JIT).
 * Hover: kart hafif kalkar, kenarlık sıcak/safir vurguya döner, gölge belirginleşir; `motion-reduce` hareketi iptal eder.
 * `!` önekleri `Card` taban sınıfları ve CLICKABLE_CARD_CLASS ile çakışmayı kapatır (cn sınıf birleştirmez).
 */
type BenchTone = { icon: LucideIcon; strip: string; chip: string; station: string; hover: string };

const BENCH_TONE_DEFAULT: BenchTone = {
  icon: Sparkles,
  strip: "bg-amber-500",
  chip: "bg-amber-50 text-amber-700 ring-amber-200",
  station: "text-amber-700",
  hover:
    "hover:!border-amber-400 focus-within:!border-amber-400 hover:!shadow-[0_18px_36px_-14px_rgba(245,158,11,0.55)] focus-within:!shadow-[0_18px_36px_-14px_rgba(245,158,11,0.55)]",
};

const BENCH_TONE_BY_ID: Record<string, BenchTone> = {
  ecommerce: { ...BENCH_TONE_DEFAULT, icon: ShoppingBag },
  proposal: {
    icon: FileSignature,
    strip: "bg-orange-500",
    chip: "bg-orange-50 text-orange-700 ring-orange-200",
    station: "text-orange-700",
    hover:
      "hover:!border-orange-400 focus-within:!border-orange-400 hover:!shadow-[0_18px_36px_-14px_rgba(249,115,22,0.55)] focus-within:!shadow-[0_18px_36px_-14px_rgba(249,115,22,0.55)]",
  },
  tetkik: {
    icon: ScanSearch,
    strip: "bg-sky-600",
    chip: "bg-sky-50 text-sky-700 ring-sky-200",
    station: "text-sky-700",
    hover:
      "hover:!border-sky-500 focus-within:!border-sky-500 hover:!shadow-[0_18px_36px_-14px_rgba(14,116,144,0.55)] focus-within:!shadow-[0_18px_36px_-14px_rgba(14,116,144,0.55)]",
  },
  dukkan: {
    icon: LayoutTemplate,
    strip: "bg-rose-500",
    chip: "bg-rose-50 text-rose-700 ring-rose-200",
    station: "text-rose-700",
    hover:
      "hover:!border-rose-400 focus-within:!border-rose-400 hover:!shadow-[0_18px_36px_-14px_rgba(244,63,94,0.5)] focus-within:!shadow-[0_18px_36px_-14px_rgba(244,63,94,0.5)]",
  },
  pazaryeri: {
    icon: Table2,
    strip: "bg-yellow-500",
    chip: "bg-yellow-50 text-yellow-700 ring-yellow-200",
    station: "text-yellow-700",
    hover:
      "hover:!border-yellow-400 focus-within:!border-yellow-400 hover:!shadow-[0_18px_36px_-14px_rgba(234,179,8,0.55)] focus-within:!shadow-[0_18px_36px_-14px_rgba(234,179,8,0.55)]",
  },
  reklam: {
    icon: Megaphone,
    strip: "bg-red-500",
    chip: "bg-red-50 text-red-700 ring-red-200",
    station: "text-red-700",
    hover:
      "hover:!border-red-400 focus-within:!border-red-400 hover:!shadow-[0_18px_36px_-14px_rgba(239,68,68,0.5)] focus-within:!shadow-[0_18px_36px_-14px_rgba(239,68,68,0.5)]",
  },
  grant: {
    icon: Landmark,
    strip: "bg-blue-600",
    chip: "bg-blue-50 text-blue-700 ring-blue-200",
    station: "text-blue-700",
    hover:
      "hover:!border-blue-500 focus-within:!border-blue-500 hover:!shadow-[0_18px_36px_-14px_rgba(37,99,235,0.55)] focus-within:!shadow-[0_18px_36px_-14px_rgba(37,99,235,0.55)]",
  },
  mobil: {
    icon: Smartphone,
    strip: "bg-teal-600",
    chip: "bg-teal-50 text-teal-700 ring-teal-200",
    station: "text-teal-700",
    hover:
      "hover:!border-teal-500 focus-within:!border-teal-500 hover:!shadow-[0_18px_36px_-14px_rgba(13,148,136,0.55)] focus-within:!shadow-[0_18px_36px_-14px_rgba(13,148,136,0.55)]",
  },
};

const BENCH_CARD_MOTION_CLASS =
  "!transition-[border-color,box-shadow,transform] !duration-300 motion-safe:hover:-translate-y-1 motion-safe:focus-within:-translate-y-1 motion-reduce:!transition-none motion-reduce:hover:translate-y-0 motion-reduce:focus-within:translate-y-0";

/** Vitrin vurgusu (ilk iki istasyon): zarif sıcak halka; hover/odak kenarlık-gölge davranışı korunur. */
const BENCH_FEATURED_CARD_CLASS = "ring-2 ring-amber-300/80";

/** Açık araç: hafif mavi vurgulu çerçeve. Platform rehberi: sakin, kırık beyaz/slate zemin. */
const RESOURCE_CARD_TONE = {
  tool: {
    card: "ring-1 ring-blue-200 bg-gradient-to-br from-blue-50/80 to-white",
    badge: "bg-blue-600 text-white",
  },
  platform: {
    card: "!bg-slate-50",
    badge: "bg-slate-200/80 text-slate-600",
  },
} as const;

export default function PublicHomePage() {
  const copy = SEN_VOICE.public.home;
  return (
    <main className="relative flex min-h-dvh flex-col overflow-x-hidden bg-gradient-to-b from-slate-50 via-blue-50/40 to-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[32rem] bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.16),transparent_62%)]"
      />
      <JsonLd data={jsonLdDocument([faqPageJsonLd(HOME_LANDING_FAQ)])} />
      <div className="relative mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-6 pb-12 pt-4">
        <div
          className="grid shrink-0 items-start gap-6 lg:grid-cols-[1fr_minmax(340px,420px)] lg:gap-8"
          data-home-hero=""
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--safir-deep)]">
              {copy.badge}
            </p>
            <h1 className="mt-2 text-pretty text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
              {copy.title}
            </h1>
            <p className="mt-3 max-w-xl text-pretty text-base leading-7 text-[var(--muted)]">
              {glueLastWords(copy.description)}
            </p>
          </div>
          <aside
            className="relative overflow-hidden rounded-[var(--radius-card)] border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-blue-50/60 p-5 shadow-[0_18px_40px_-20px_rgba(16,185,129,0.45)] ring-1 ring-white/70"
            aria-label={copy.showcaseBadge}
            data-home-hero-showcase=""
          >
            <span
              aria-hidden
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-sky-500 to-blue-600"
            />
            <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-800 ring-1 ring-emerald-200">
              <Star aria-hidden className="size-3 fill-emerald-500 text-emerald-500" strokeWidth={2} />
              {copy.showcaseBadge}
              <span aria-hidden className="text-emerald-400">·</span>
              {copy.showcaseKicker}
            </p>
            <div className="mt-4 space-y-4" data-home-hero-actions="">
              <div>
                <LinkButton
                  href={copy.primaryHref} size="lg" variant="wixBlue"
                  className="w-full"
                >
                  {copy.primaryCta}
                </LinkButton>
                <p className="mt-1.5 text-sm leading-6 text-[var(--muted)]">{copy.primaryHint}</p>
              </div>
              <div>
                <LinkButton
                  href={copy.buildHref} size="lg" variant="wixGreen"
                  className="w-full"
                >
                  {copy.buildCta}
                </LinkButton>
                <p className="mt-1.5 text-sm leading-6 text-[var(--muted)]">{copy.buildHint}</p>
              </div>
            </div>
          </aside>
        </div>
        <section className="relative mt-8 min-h-0" aria-labelledby="home-tracks-heading" data-home-tasks="">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
            {copy.tracksKicker}
          </p>
          <h2
            id="home-tracks-heading"
            className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--foreground)] sm:text-2xl"
          >
            {copy.tracksTitle}
          </h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {copy.tracks.map((track) => {
              const tone = TRACK_TONE_BY_HREF[track.href] ?? TRACK_TONE_DEFAULT;
              const TrackIcon = tone.icon;
              return (
              <li key={track.href}>
                <Card variant="default" className={`flex h-full flex-col p-5 pt-6 ${CLICKABLE_CARD_CLASS}`}>
                  <span
                    aria-hidden
                    className={`absolute inset-x-0 top-0 h-1 rounded-t-[var(--radius-card)] ${tone.strip}`}
                  />
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ${tone.badge}`}
                    >
                      <TrackIcon className="size-5" strokeWidth={2} />
                    </span>
                    <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${tone.note}`}>
                      {track.note}
                    </p>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-[var(--foreground)]">
                    <Link href={track.href} className={STRETCHED_LINK_CLASS}>
                      {track.title}
                    </Link>
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-[var(--muted)]">{track.body}</p>
                  <div className="mt-4">
                    <LinkButton href={track.href} size="sm" variant="outline" className="relative z-10">
                      {track.cta}
                    </LinkButton>
                  </div>
                  {"trialNote" in track && track.trialNote ? (
                    <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
                      {track.trialNote}
                    </p>
                  ) : null}
                  {"quickTry" in track ? (
                    <p className="mt-3 text-sm leading-6">
                      <Link
                        href={track.quickTry.href as Route}
                        className="relative z-10 font-semibold text-[var(--safir-deep)] hover:underline"
                      >
                        {track.quickTry.label}
                      </Link>
                    </p>
                  ) : null}
                </Card>
              </li>
              );
            })}
          </ul>
        </section>
        <section
          className="relative mt-8 min-h-0 rounded-[var(--radius-card)] border border-slate-200/80 bg-slate-100/70 px-5 py-8 sm:px-8"
          aria-labelledby="home-chain-heading"
          data-home-value-chain=""
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
            {copy.chainKicker}
          </p>
          <h2
            id="home-chain-heading"
            className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--foreground)] sm:text-2xl"
          >
            {copy.chainTitle}
          </h2>
          <figure className="mt-5">
            <Image
              src="/home-showcase.svg"
              alt="yetkin.ai akıllı iş araçları ekosistemi: Tezgâh ile üretim, e-ticaret operasyonu, YetkinHibe finansmanı, YetkinCV yetkinlik kanıtı ve kurumsal ekip yönetimi akış diyagramı"
              width={960}
              height={160}
              unoptimized
              className="h-auto w-full rounded-xl"
            />
          </figure>
          {/* Stepper: dairesel rozetler + bağlantı çizgisi. lg altında dikey ray, lg'de yatay akış. */}
          <ol className="mt-6 grid gap-4 lg:grid-cols-5">
            {copy.chain.map((step, index) => (
              <li key={step.step} className="group relative">
                {index < copy.chain.length - 1 ? (
                  <>
                    <span
                      aria-hidden
                      className="absolute -bottom-8 left-9 top-14 w-0.5 -translate-x-1/2 overflow-hidden bg-slate-300 lg:hidden"
                    >
                      <span
                        className="absolute inset-x-0 top-0 h-1/3 -translate-y-full bg-gradient-to-b from-transparent via-cyan-400 to-transparent motion-safe:animate-[chain-flow-y_3.2s_ease-in-out_infinite] motion-reduce:animate-none"
                        style={{ animationDelay: `${index * 0.64}s` }}
                      />
                    </span>
                    <span
                      aria-hidden
                      className="absolute left-1/2 top-9 hidden h-0.5 w-[calc(100%+1rem)] -translate-y-1/2 overflow-hidden bg-slate-300 lg:block"
                    >
                      <span
                        className="absolute inset-y-0 left-0 w-1/3 -translate-x-full bg-gradient-to-r from-transparent via-cyan-400 to-transparent motion-safe:animate-[chain-flow-x_3.2s_ease-in-out_infinite] motion-reduce:animate-none"
                        style={{ animationDelay: `${index * 0.64}s` }}
                      />
                    </span>
                  </>
                ) : null}
                <div
                  className={`flex h-full gap-4 rounded-[var(--radius-card)] border border-transparent p-4 lg:flex-col lg:items-center lg:text-center ${"href" in step ? CLICKABLE_CARD_CLASS : ""}`}
                >
                  <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--safir-deep)] text-sm font-semibold text-white shadow-sm ring-4 ring-slate-100 transition-[box-shadow,filter] duration-300 group-hover:shadow-[0_0_28px_8px_rgba(59,130,246,0.65)] group-hover:ring-blue-400/90 group-hover:brightness-125 group-focus-within:shadow-[0_0_28px_8px_rgba(59,130,246,0.65)] group-focus-within:ring-blue-400/90 group-focus-within:brightness-125 motion-reduce:transition-none">
                    {step.step}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-[var(--foreground)]">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{step.body}</p>
                    {"href" in step ? (
                      <Link
                        href={step.href}
                        className={`mt-3 inline-flex text-sm font-semibold text-[var(--safir-deep)] ${STRETCHED_LINK_CLASS}`}
                      >
                        {"cta" in step && step.cta ? step.cta : copy.tezgahCta}
                      </Link>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section
          className="relative mt-10 w-full overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-slate-950 via-[#0b1d3f] to-[#1c1410] px-6 py-12 text-white"
          aria-labelledby="home-bench-heading"
          data-home-bench=""
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(245,158,11,0.28),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(37,99,235,0.30),transparent_60%)]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/70 to-transparent"
          />
          <div className="relative mx-auto w-full max-w-6xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200">
              {copy.benchKicker}
            </p>
            <h2
              id="home-bench-heading"
              className="mt-1.5 text-xl font-semibold tracking-tight text-white sm:text-2xl"
            >
              {copy.benchTitle}
            </h2>
            <p
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-amber-100 ring-1 ring-amber-300/30"
              data-home-bench-line=""
            >
              <span aria-hidden className="relative flex size-2">
                <span className="absolute inline-flex size-full rounded-full bg-amber-400 opacity-70 motion-safe:animate-ping" />
                <span className="relative inline-flex size-2 rounded-full bg-amber-400" />
              </span>
              {copy.bench.length} aktif üretim istasyonu
            </p>
            {/* 8 istasyon = 4×2 simetrik ızgara (lg). Kart sayısı `copy.bench` uzunluğundan gelir. */}
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-home-bench-grid="">
              {copy.bench.map((item, index) => {
                const tone = BENCH_TONE_BY_ID[item.id] ?? BENCH_TONE_DEFAULT;
                const BenchIcon = tone.icon;
                const featured = "featured" in item && item.featured === true;
                return (
                  <li key={item.href}>
                    <Card
                      variant="default"
                      className={`flex h-full flex-col p-5 pt-6 ${CLICKABLE_CARD_CLASS} ${BENCH_CARD_MOTION_CLASS} ${tone.hover}${featured ? ` ${BENCH_FEATURED_CARD_CLASS}` : ""}`}
                    >
                      <span
                        aria-hidden
                        className={`absolute inset-x-0 top-0 h-1 rounded-t-[var(--radius-card)] ${tone.strip}`}
                      />
                      {featured ? (
                        <span
                          className="absolute right-3 top-3.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-amber-800 ring-1 ring-amber-300"
                          data-home-bench-featured-badge=""
                        >
                          <Star aria-hidden className="size-3 fill-amber-500 text-amber-500" strokeWidth={2} />
                          {copy.benchFeaturedLabel}
                        </span>
                      ) : null}
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden
                          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ${tone.chip}`}
                        >
                          <BenchIcon className="size-5" strokeWidth={2} />
                        </span>
                        <p
                          aria-hidden
                          className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${tone.station}`}
                        >
                          İstasyon {String(index + 1).padStart(2, "0")}
                        </p>
                      </div>
                      <h3 className="mt-3 text-base font-semibold text-[var(--foreground)]">
                        <Link href={item.href} className={STRETCHED_LINK_CLASS}>
                          {item.title}
                        </Link>
                      </h3>
                      <p className="mt-2 flex-1 text-sm leading-6 text-[var(--muted)]">{item.body}</p>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
        <div className="relative mt-0 w-full rounded-[var(--radius-card)] bg-gradient-to-b from-indigo-50 via-white to-white px-6 py-2">
          <div className="mx-auto w-full max-w-6xl">
            <GrantEligibilityWidget dossierHref={SEN_VOICE.public.hibe.dossierVitrineHref} />
          </div>
        </div>
        <Suspense fallback={null}>
          <HomeSocialProofSlot />
        </Suspense>
        <Card variant="ink" title={copy.trustTitle} eyebrow={copy.trustEyebrow} className="mt-8" bodyClassName="text-white/70">
          <ul className="space-y-2 text-sm">
            {copy.trust.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Card>
        <section className="relative mt-10 min-h-0" aria-labelledby="home-resources-heading" data-home-resources="">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
            {copy.resourcesKicker}
          </p>
          <h2
            id="home-resources-heading"
            className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--foreground)] sm:text-2xl"
          >
            {copy.resourcesTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{copy.resourcesLead}</p>
          {(["tool", "platform"] as const).map((kind) => (
            <div key={kind} className="mt-6" data-home-resources-group={kind}>
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                {copy.resourceGroups[kind].title}
              </h3>
              <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{copy.resourceGroups[kind].note}</p>
              <ul
                className={`mt-3 grid gap-4 ${kind === "tool" ? "md:grid-cols-2" : "md:grid-cols-3"}`}
              >
                {copy.resources
                  .filter((resource) => resource.kind === kind)
                  .map((resource) => {
                    const resourceTone = RESOURCE_CARD_TONE[kind];
                    const ResourceIcon = RESOURCE_ICON_BY_HREF[resource.href] ?? FileText;
                    return (
                    <li key={resource.href}>
                      <Card
                        variant="default"
                        className={`flex h-full flex-col p-5 ${resourceTone.card} ${CLICKABLE_CARD_CLASS}`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden
                            className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${resourceTone.badge}`}
                          >
                            <ResourceIcon className="size-[18px]" strokeWidth={2} />
                          </span>
                          <h4 className="pt-1.5 text-base font-semibold text-[var(--foreground)]">
                            <Link href={resource.href as Route} className={STRETCHED_LINK_CLASS}>
                              {resource.title}
                            </Link>
                          </h4>
                        </div>
                        <p className="mt-3 flex-1 text-sm leading-6 text-[var(--muted)]">{resource.body}</p>
                        <span aria-hidden className="mt-4 text-sm font-semibold text-[var(--safir-deep)]">
                          {resource.cta} →
                        </span>
                      </Card>
                    </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </section>
        <LandingFaq heading={copy.faqHeading} items={HOME_LANDING_FAQ} />
      </div>
    </main>
  );
}
