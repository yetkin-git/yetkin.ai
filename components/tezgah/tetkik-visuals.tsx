"use client";

import { useEffect, useState } from "react";
import {
  TETKIK_HTML_BUDGET_BYTES,
  TETKIK_SHOP_GATES,
  TETKIK_TTFB_BUDGET_MS,
  type TetkikCheckId,
} from "@/lib/tezgah/tetkik/rubric";
import { scoreTone } from "@/lib/tezgah/tetkik/analysis";
import type { TetkikCheck, TetkikReport } from "@/lib/tezgah/tetkik/types";

export type HealthTone = "good" | "warn" | "bad";

/** 75+ yeşil, 45–74 kehribar, 45 altı kırmızı. `scoreTone` ile aynı tablo. */
export function healthScoreTone(score: number): HealthTone {
  return scoreTone(score);
}

const TONE_STYLES: Record<
  HealthTone,
  {
    stroke: string;
    text: string;
    bg: string;
    softBg: string;
    badge: string;
    label: string;
  }
> = {
  good: {
    stroke: "stroke-[var(--emerald)]",
    text: "text-[var(--emerald)]",
    bg: "bg-[var(--emerald)]",
    softBg: "bg-emerald-50/70 border-emerald-200/80",
    badge: "bg-emerald-100 text-emerald-800 ring-emerald-200",
    label: "Güçlü",
  },
  warn: {
    stroke: "stroke-amber-500",
    text: "text-amber-600",
    bg: "bg-amber-500",
    softBg: "bg-amber-50/70 border-amber-200/80",
    badge: "bg-amber-100 text-amber-900 ring-amber-200",
    label: "İyileştirme Gerekli",
  },
  bad: {
    stroke: "stroke-[var(--rose)]",
    text: "text-[var(--rose)]",
    bg: "bg-[var(--rose)]",
    softBg: "bg-rose-50/70 border-rose-200/80",
    badge: "bg-rose-100 text-rose-800 ring-rose-200",
    label: "Kritik Müdahale",
  },
};

const CRITICAL_CHECK_IDS = new Set<TetkikCheckId>([
  ...TETKIK_SHOP_GATES,
  "whatsappOrPhone",
  "cta",
]);

type CategorySpec = {
  id: "seo_structure" | "speed_size" | "conversion_contact" | "security";
  label: string;
  checkIds: readonly TetkikCheckId[];
};

const MINI_CATEGORIES: readonly CategorySpec[] = [
  {
    id: "seo_structure",
    label: "SEO & Yapı",
    checkIds: ["title", "metaDescription", "h1", "headingOrder", "langTr", "imageAlt"],
  },
  {
    id: "speed_size",
    label: "Hız & Boyut",
    checkIds: ["ttfb", "htmlSize", "viewport"],
  },
  {
    id: "conversion_contact",
    label: "Dönüşüm & İletişim",
    checkIds: ["whatsappOrPhone", "emailOrForm", "cta"],
  },
  {
    id: "security",
    label: "Güvenlik",
    checkIds: ["https"],
  },
];

export type CheckBreakdown = {
  total: number;
  passed: number;
  improvement: number;
  critical: number;
  passedPct: number;
  improvementPct: number;
  criticalPct: number;
};

export function summarizeChecks(checks: readonly TetkikCheck[]): CheckBreakdown {
  let passed = 0;
  let improvement = 0;
  let critical = 0;

  for (const check of checks) {
    if (check.passed) {
      passed += 1;
    } else if (check.earned === 0 && CRITICAL_CHECK_IDS.has(check.id)) {
      critical += 1;
    } else {
      improvement += 1;
    }
  }

  const total = checks.length;
  if (total === 0) {
    return {
      total: 0,
      passed: 0,
      improvement: 0,
      critical: 0,
      passedPct: 0,
      improvementPct: 0,
      criticalPct: 0,
    };
  }

  const passedPct = Math.round((passed / total) * 100);
  const criticalPct = Math.round((critical / total) * 100);
  const improvementPct = Math.max(0, 100 - passedPct - criticalPct);

  return {
    total,
    passed,
    improvement,
    critical,
    passedPct,
    improvementPct,
    criticalPct,
  };
}

export type CategoryProgress = {
  id: CategorySpec["id"];
  label: string;
  earned: number;
  weight: number;
  pct: number;
  tone: HealthTone;
};

export function computeCategoryProgress(checks: readonly TetkikCheck[]): CategoryProgress[] {
  const byId = new Map(checks.map((row) => [row.id, row]));
  return MINI_CATEGORIES.map((spec) => {
    let earned = 0;
    let weight = 0;
    for (const id of spec.checkIds) {
      const found = byId.get(id);
      if (found) {
        earned += found.earned;
        weight += found.weight;
      }
    }
    const pct = weight > 0 ? Math.round((earned / weight) * 100) : 0;
    return {
      id: spec.id,
      label: spec.label,
      earned,
      weight,
      pct,
      tone: healthScoreTone(pct),
    };
  });
}

function AnimatedScoreRing({ score, maxScore }: { score: number; maxScore: number }) {
  const tone = healthScoreTone(score);
  const style = TONE_STYLES[tone];
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(maxScore, score));
  const targetOffset = circumference * (1 - clamped / Math.max(1, maxScore));
  const [animatedOffset, setAnimatedOffset] = useState(circumference);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setAnimatedOffset(targetOffset);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [targetOffset]);

  return (
    <div className="flex flex-col items-center justify-center">
      <div
        className={`relative flex h-44 w-44 items-center justify-center ${style.text}`}
        aria-label={`Dijital sağlık skoru ${score} / ${maxScore}`}
      >
        <svg className="-rotate-90" width="176" height="176" viewBox="0 0 176 176" aria-hidden="true">
          <circle
            cx="88"
            cy="88"
            r={radius + 10}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.08"
            strokeWidth="1.5"
            strokeDasharray="3 5"
          />
          <circle
            cx="88"
            cy="88"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.14"
            strokeWidth="12"
          />
          <circle
            cx="88"
            cy="88"
            r={radius}
            fill="none"
            className={`${style.stroke} transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none`}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={animatedOffset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-4xl font-bold tracking-tight tabular-nums">{score}</span>
          <span className="text-xs font-semibold text-[var(--muted)]">/ {maxScore}</span>
        </div>
      </div>
      <span
        className={`mt-2 inline-flex rounded-full px-3 py-0.5 text-xs font-semibold ring-1 ${style.badge}`}
      >
        {style.label}
      </span>
      <p className="mt-1 text-xs font-medium text-[var(--muted)]">Dijital sağlık skoru</p>
    </div>
  );
}

/**
 * 1. Üst Özet Kartı:
 * - Sol: Animasyonlu SVG dairesel sağlık skoru halkası (80+ yeşil, 50-79 kehribar, <50 kırmızı)
 * - Sağ: Geçti / İyileştirme / Kritik yatay & dikey karşılaştırmalı çubuk grafiği + 4 kategori mini barı
 */
export function TetkikHealthOverview({
  report,
  displayScore,
}: {
  report: TetkikReport;
  displayScore?: number;
}) {
  const score = displayScore ?? report.score;
  const tone = healthScoreTone(score);
  const style = TONE_STYLES[tone];
  const breakdown = summarizeChecks(report.checks);
  const categories = computeCategoryProgress(report.checks);

  const bars = [
    {
      id: "passed",
      label: "Geçti",
      count: breakdown.passed,
      pct: breakdown.passedPct,
      barClass: "bg-[var(--emerald)]",
      textClass: "text-[var(--emerald)]",
      dotClass: "bg-[var(--emerald)]",
    },
    {
      id: "improvement",
      label: "İyileştirme",
      count: breakdown.improvement,
      pct: breakdown.improvementPct,
      barClass: "bg-amber-500",
      textClass: "text-amber-600",
      dotClass: "bg-amber-500",
    },
    {
      id: "critical",
      label: "Kritik",
      count: breakdown.critical,
      pct: breakdown.criticalPct,
      barClass: "bg-[var(--rose)]",
      textClass: "text-[var(--rose)]",
      dotClass: "bg-[var(--rose)]",
    },
  ] as const;

  const maxCount = Math.max(1, breakdown.passed, breakdown.improvement, breakdown.critical);

  return (
    <section
      data-tetkik-health-overview=""
      className="mt-6 rounded-2xl border border-[var(--border)] bg-white/95 p-5 shadow-sm print:shadow-none"
    >
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-center">
        {/* Sol: Dairesel Dijital Sağlık Skoru Halkası */}
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border p-4 ${style.softBg}`}
          data-tetkik-score-ring=""
        >
          <AnimatedScoreRing score={score} maxScore={report.maxScore} />
        </div>

        {/* Sağ: Karşılaştırmalı Çubuk Grafiği + Kategori Mini İlerleme Çubukları */}
        <div className="space-y-5">
          {/* Yatay Yığılmış & Dikey Karşılaştırmalı Grafik */}
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)] sm:items-end">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--foreground)]">
                  Kontrol Dağılımı ({breakdown.total} kriter)
                </h3>
                <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
                  {breakdown.passed}/{breakdown.total} geçti
                </span>
              </div>

              {/* Yatay yığılmış oran çubuğu */}
              <div
                className="mt-2.5 flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
                role="img"
                aria-label={`Geçti %${breakdown.passedPct}, İyileştirme %${breakdown.improvementPct}, Kritik %${breakdown.criticalPct}`}
              >
                {breakdown.passedPct > 0 ? (
                  <div
                    className="h-full bg-[var(--emerald)] transition-[width] duration-500"
                    style={{ width: `${breakdown.passedPct}%` }}
                  />
                ) : null}
                {breakdown.improvementPct > 0 ? (
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-500"
                    style={{ width: `${breakdown.improvementPct}%` }}
                  />
                ) : null}
                {breakdown.criticalPct > 0 ? (
                  <div
                    className="h-full bg-[var(--rose)] transition-[width] duration-500"
                    style={{ width: `${breakdown.criticalPct}%` }}
                  />
                ) : null}
              </div>

              {/* Sayısal özet satırları */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                {bars.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-2.5 py-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${item.dotClass}`} aria-hidden="true" />
                      <span className="text-[11px] font-medium text-[var(--muted)]">{item.label}</span>
                    </div>
                    <p className={`mt-1 text-base font-bold tabular-nums ${item.textClass}`}>
                      {item.count}
                      <span className="ml-1 text-[11px] font-medium text-[var(--muted)]">%{item.pct}</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Dikey karşılaştırmalı çubuk grafiği */}
            <div
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/45 p-3"
              data-tetkik-vertical-bars=""
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                Geçti / Kaldı Karşılaştırma
              </p>
              <div className="mt-2 flex h-24 items-end justify-around gap-3 border-b border-[var(--border-strong)] px-2 pb-1">
                {bars.map((item) => {
                  const heightPct = item.count === 0 ? 6 : Math.max(16, Math.round((item.count / maxCount) * 100));
                  return (
                    <div key={item.id} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                      <span className={`text-[11px] font-bold tabular-nums ${item.textClass}`}>
                        {item.count}
                      </span>
                      <div className="flex h-16 w-full max-w-[34px] items-end rounded-t-md bg-white/70">
                        <div
                          className={`w-full rounded-t-md transition-[height] duration-500 ${item.barClass}`}
                          style={{ height: `${heightPct}%`, opacity: item.count === 0 ? 0.25 : 1 }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-around gap-3 px-2 text-center">
                {bars.map((item) => (
                  <span key={item.id} className="flex-1 text-[10px] font-medium text-[var(--muted)]">
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Kategori Mini İlerleme Çubuğu */}
          <div className="border-t border-[var(--border)] pt-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              Kategori Bazlı Sağlık
            </p>
            <div className="grid gap-3 sm:grid-cols-2" data-tetkik-mini-categories="">
              {categories.map((cat) => {
                const catStyle = TONE_STYLES[cat.tone];
                return (
                  <div key={cat.id} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--foreground)]">{cat.label}</span>
                      <span className={`font-semibold tabular-nums ${catStyle.text}`}>
                        %{cat.pct}
                        <span className="ml-1 font-normal text-[var(--muted)]">
                          ({cat.earned}/{cat.weight})
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ${catStyle.bg}`}
                        style={{ width: `${cat.pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function parseSerpUrl(rawUrl: string): { host: string; breadcrumb: string; initial: string } {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, "");
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    const segments = cleanPath ? cleanPath.split("/").filter(Boolean).slice(0, 2) : [];
    const breadcrumb =
      segments.length > 0 ? `${parsed.origin} › ${segments.join(" › ")}` : parsed.origin;
    const initial = (host[0] ?? "S").toLocaleUpperCase("tr-TR");
    return { host, breadcrumb, initial };
  } catch {
    const clean = rawUrl.trim() || "ornek-site.com";
    return {
      host: clean,
      breadcrumb: clean,
      initial: (clean[0] ?? "S").toLocaleUpperCase("tr-TR"),
    };
  }
}

function truncateText(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/**
 * 2. Google Arama Sonucu (SERP) Masaüstü & Mobil Canlı Önizleme Kartı
 */
export function TetkikSerpPreview({ report }: { report: TetkikReport }) {
  const [mode, setMode] = useState<"desktop" | "mobile">("desktop");
  const rawTitle = (report.pageSnippet?.title ?? report.pageTitle ?? "").trim();
  const rawDesc = (report.pageSnippet?.metaDescription ?? "").trim();
  const { host, breadcrumb, initial } = parseSerpUrl(report.url);
  const siteName = report.businessName.trim() || host;

  const titleLen = rawTitle.length;
  const descLen = rawDesc.length;
  const titleOk = titleLen >= 10 && titleLen <= 60;
  const descOk = descLen >= 50 && descLen <= 160;

  const displayTitle = rawTitle
    ? truncateText(rawTitle, mode === "desktop" ? 60 : 54)
    : `${siteName} — Sayfa başlığı (<title>) tanımlanmamış`;
  const displayDesc = rawDesc
    ? truncateText(rawDesc, mode === "desktop" ? 160 : 125)
    : "Meta açıklama (<meta description>) bulunamadı. Google arama sonuçlarında sayfandan rastgele bir metin parçası gösterebilir.";

  return (
    <section
      data-tetkik-serp-preview=""
      className="mt-6 rounded-2xl border border-[var(--border)] bg-white/95 p-5 shadow-sm print:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--foreground)]">
            Google Arama Sonucu (SERP) Önizlemesi
          </h3>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Mevcut başlık, URL ve meta açıklamanızın Google aramalarındaki canlı görünümü
          </p>
        </div>
        <div
          role="tablist"
          aria-label="SERP önizleme görünümü"
          className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1 print:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "desktop"}
            data-tetkik-serp-tab="desktop"
            onClick={() => setMode("desktop")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === "desktop"
                ? "bg-white text-[var(--foreground)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <path d="M8 21h8M12 17v4" />
            </svg>
            Masaüstü
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "mobile"}
            data-tetkik-serp-tab="mobile"
            onClick={() => setMode("mobile")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === "mobile"
                ? "bg-white text-[var(--foreground)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="6" y="2" width="12" height="20" rx="2.5" />
              <line x1="12" y1="18" x2="12.01" y2="18" />
            </svg>
            Mobil
          </button>
        </div>
      </div>

      {/* Önizleme kutusu */}
      <div className="mt-4 rounded-xl border border-[var(--border)] bg-[#f8f9fa] p-4">
        {mode === "desktop" ? (
          <div className="max-w-2xl rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
            {/* Google masaüstü arama çubuğu */}
            <div className="mb-4 flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-slate-600 shadow-2xs">
              <span className="font-bold tracking-tight">
                <span className="text-[#4285f4]">G</span>
                <span className="text-[#ea4335]">o</span>
                <span className="text-[#fbbc05]">o</span>
                <span className="text-[#4285f4]">g</span>
                <span className="text-[#34a853]">l</span>
                <span className="text-[#ea4335]">e</span>
              </span>
              <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
              <span className="truncate text-slate-700">{siteName}</span>
              <svg
                className="ml-auto h-3.5 w-3.5 shrink-0 text-[#4285f4]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </div>

            {/* SERP sonuç kartı */}
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-xs font-bold text-slate-700">
                {initial}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[#202124]">{siteName}</p>
                <p className="truncate text-[11px] text-[#4d5156]">{breadcrumb}</p>
              </div>
            </div>
            <p className="mt-1.5 text-[19px] leading-snug font-normal text-[#1a0dab] hover:underline">
              {displayTitle}
            </p>
            <p className={`mt-1 text-[13.5px] leading-relaxed ${rawDesc ? "text-[#4d5156]" : "italic text-amber-700"}`}>
              {displayDesc}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-[360px] rounded-[1.5rem] border-2 border-slate-300/90 bg-white p-3.5 shadow-sm">
            {/* Mobil üst çentik & arama çubuğu */}
            <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-slate-200" aria-hidden="true" />
            <div className="mb-3 flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
              <span className="font-bold">
                <span className="text-[#4285f4]">G</span>
              </span>
              <span className="truncate">{host}</span>
            </div>

            {/* Mobil SERP kartı */}
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-[11px] font-bold text-slate-700">
                {initial}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[#202124]">{siteName}</p>
                <p className="truncate text-[11px] text-[#4d5156]">{breadcrumb}</p>
              </div>
            </div>
            <p className="mt-1.5 text-[17px] leading-snug font-normal text-[#1a0dab]">
              {displayTitle}
            </p>
            <p className={`mt-1 text-[13px] leading-5 ${rawDesc ? "text-[#4d5156]" : "italic text-amber-700"}`}>
              {displayDesc}
            </p>
          </div>
        )}
      </div>

      {/* Karakter uzunluğu göstergeleri */}
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ring-1 ${
            titleOk
              ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
              : "bg-amber-50 text-amber-900 ring-amber-200"
          }`}
        >
          Başlık: <strong className="tabular-nums">{titleLen}</strong> / 60 karakter
          {titleLen === 0 ? " (eksik)" : titleOk ? " (ideal)" : titleLen < 10 ? " (kısa)" : " (kesilir)"}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ring-1 ${
            descOk
              ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
              : "bg-amber-50 text-amber-900 ring-amber-200"
          }`}
        >
          Açıklama: <strong className="tabular-nums">{descLen}</strong> / 160 karakter
          {descLen === 0 ? " (eksik)" : descOk ? " (ideal)" : descLen < 50 ? " (kısa)" : " (kesilir)"}
        </span>
      </div>
    </section>
  );
}

function formatKb(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe < 1024) {
    return `${safe} B`;
  }
  const kb = safe / 1024;
  return kb >= 100 ? `${Math.round(kb)} KB` : `${kb.toFixed(1).replace(/\.0$/, "")} KB`;
}

/**
 * 3. Sayfa Ağırlığı ve Kaynak Dağılımı Görsel Şeridi
 * - HTML boyutu (500 KB bütçesine göre doluluk barı)
 * - İlk bayt hızı (TTFB ms hız göstergesi)
 * - Başlık (H1 + sıra) oranı
 * - Görsel alt metin oranı
 */
export function TetkikResourceMetricsStrip({ report }: { report: TetkikReport }) {
  const htmlBytes = Math.max(0, report.htmlBytes);
  const htmlBudgetKb = Math.round(TETKIK_HTML_BUDGET_BYTES / 1024);
  const htmlRatio = Math.min(100, Math.round((htmlBytes / TETKIK_HTML_BUDGET_BYTES) * 100));
  const htmlTone: HealthTone =
    htmlBytes >= TETKIK_HTML_BUDGET_BYTES
      ? "bad"
      : htmlBytes >= TETKIK_HTML_BUDGET_BYTES * 0.7
        ? "warn"
        : "good";

  const ttfbMs = Math.max(0, Math.round(report.ttfbMs));
  const ttfbTone: HealthTone =
    ttfbMs >= TETKIK_TTFB_BUDGET_MS ? "bad" : ttfbMs >= TETKIK_TTFB_BUDGET_MS * 0.5 ? "warn" : "good";
  const ttfbFillPct = Math.min(100, Math.round((ttfbMs / (TETKIK_TTFB_BUDGET_MS * 1.5)) * 100));
  const ttfbStatus = ttfbTone === "good" ? "Hızlı" : ttfbTone === "warn" ? "Orta" : "Yavaş";

  const byId = new Map(report.checks.map((row) => [row.id, row]));
  const h1Check = byId.get("h1");
  const orderCheck = byId.get("headingOrder");
  const headingEarned = (h1Check?.earned ?? 0) + (orderCheck?.earned ?? 0);
  const headingWeight = (h1Check?.weight ?? 0) + (orderCheck?.weight ?? 0);
  const headingPct = headingWeight > 0 ? Math.round((headingEarned / headingWeight) * 100) : 0;
  const headingTone = healthScoreTone(headingPct);

  const altCheck = byId.get("imageAlt");
  const altEarned = altCheck?.earned ?? 0;
  const altWeight = altCheck?.weight ?? 0;
  const altPct = altWeight > 0 ? Math.round((altEarned / altWeight) * 100) : 0;
  const altTone = healthScoreTone(altPct);

  return (
    <section
      data-tetkik-resource-strip=""
      className="mt-6 rounded-2xl border border-[var(--border)] bg-white/95 p-5 shadow-sm print:shadow-none"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-[var(--foreground)]">
          Sayfa Ağırlığı ve Kaynak Dağılımı
        </h3>
        <span className="text-xs text-[var(--muted)]">
          Hedef bütçeler: HTML &lt; {htmlBudgetKb} KB · TTFB &lt; {TETKIK_TTFB_BUDGET_MS} ms
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* 1. HTML Boyutu */}
        <div
          className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/55 p-3.5"
          data-tetkik-metric="html-size"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--muted)]">HTML Boyutu</span>
            <span className={`text-xs font-bold tabular-nums ${TONE_STYLES[htmlTone].text}`}>
              {formatKb(htmlBytes)}
            </span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-[var(--border)]">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${TONE_STYLES[htmlTone].bg}`}
              style={{ width: `${Math.max(4, htmlRatio)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>Hedef: {htmlBudgetKb} KB</span>
            <span className="font-medium tabular-nums">
              {htmlBytes >= TETKIK_HTML_BUDGET_BYTES ? "Sınır aşıldı" : `%${htmlRatio} doluluk`}
            </span>
          </div>
        </div>

        {/* 2. İlk Bayt Hızı (TTFB) */}
        <div
          className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/55 p-3.5"
          data-tetkik-metric="ttfb"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--muted)]">İlk Bayt (TTFB)</span>
            <span className={`text-xs font-bold tabular-nums ${TONE_STYLES[ttfbTone].text}`}>
              {ttfbMs} ms
            </span>
          </div>
          {/* Hız göstergesi çubuğu */}
          <div className="relative mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-[var(--border)]">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${TONE_STYLES[ttfbTone].bg}`}
              style={{ width: `${Math.max(6, ttfbFillPct)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>Sınır: {TETKIK_TTFB_BUDGET_MS} ms</span>
            <span className={`font-semibold ${TONE_STYLES[ttfbTone].text}`}>{ttfbStatus}</span>
          </div>
        </div>

        {/* 3. Başlık Yapısı (H1 + Hiyerarşi) */}
        <div
          className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/55 p-3.5"
          data-tetkik-metric="headings"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--muted)]">Başlık Yapısı</span>
            <span className={`text-xs font-bold tabular-nums ${TONE_STYLES[headingTone].text}`}>
              %{headingPct}
            </span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-[var(--border)]">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${TONE_STYLES[headingTone].bg}`}
              style={{ width: `${headingPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>H1: {h1Check?.passed ? "Tek" : "Eksik"}</span>
            <span>Sıra: {orderCheck?.passed ? "Düzenli" : "Bozuk"}</span>
          </div>
        </div>

        {/* 4. Görsel alt metin oranı */}
        <div
          className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/55 p-3.5"
          data-tetkik-metric="image-alt"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--muted)]">Görsel Alt Metni</span>
            <span className={`text-xs font-bold tabular-nums ${TONE_STYLES[altTone].text}`}>
              %{altPct}
            </span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-[var(--border)]">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${TONE_STYLES[altTone].bg}`}
              style={{ width: `${altPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>
              Skor: {altEarned}/{altWeight}
            </span>
            <span className={`font-semibold ${TONE_STYLES[altTone].text}`}>
              {altPct === 100 ? "Tam" : altPct >= 50 ? "Kısmi" : "Eksik"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
