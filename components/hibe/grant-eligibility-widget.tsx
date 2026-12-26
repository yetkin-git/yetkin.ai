"use client";

import { useState, type FormEvent } from "react";
import type { Route } from "next";
import { CheckCircle2, Landmark } from "lucide-react";
import { LeadCaptureInline } from "@/components/public/lead-capture-inline";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { SmartTextarea } from "@/components/ui/smart-textarea";
import {
  GRANT_NACE_GROUPS,
  GRANT_PROVINCES,
} from "@/lib/yetkinhibe/grant-brief-axes";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

type MatchTopCall = {
  grantId: string;
  title: string;
  sourceLabel: string;
  deadlineLabel?: string | null;
  upperLimitLabel?: string | null;
};

type MatchResult = {
  matchScorePct: number | null;
  openCallCount: number;
  eligibleCount?: number;
  topCalls?: readonly MatchTopCall[];
  supportBand: string;
  programLabel: string;
  constraintLabel?: string | null;
  constraintLabels?: readonly string[];
  passedConstrained?: number;
  constrainedCount?: number;
  officialInfoUrl?: string | null;
  catalogCheckedLabel?: string | null;
  deadlineLabel?: string | null;
};

/** Üç select için ortak yüzey; boş ("… seç") ve dolu seçim aynı okunabilir kontrastta. */
const SELECT_CLASS =
  "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm not-italic font-normal text-[var(--foreground)]";

const EMPTY_FIELDS_MESSAGE = "İş fikrini yaz, sektörü, ili ve ölçeği seç.";

/**
 * Ücretsiz taramada girilen alanları panel proje sekmesine taşır.
 * Yalnız ziyaretçinin yazdığı değerler gider; tahmin edilen eksenler (yatırım
 * odağı, Ar-Ge, ihracat, patent) kullanıcı beyanı sayılacağı için yazılmaz.
 */
function panelContinueHref(input: {
  idea: string;
  provinceCode: string;
  sectorCode: string;
  audience: string;
  employeeCount: string;
  companyAgeYears: string;
  grantId: string | null;
}): Route {
  const params = new URLSearchParams();
  params.set("sekme", "proje");
  params.set("hesap", "1");
  params.set("il", input.provinceCode);
  params.set("nace", input.sectorCode);
  params.set("isletme", input.audience === "yeni_girisimci" ? "startup" : "kobi");
  const employees = input.employeeCount.trim();
  if (employees) {
    params.set("calisan", employees);
  }
  const age = input.companyAgeYears.trim();
  if (age) {
    params.set("yas", age);
  }
  const ideaText = input.idea.trim();
  if (ideaText) {
    params.set("fikir", ideaText.slice(0, 300));
  }
  if (input.grantId) {
    params.set("grantId", input.grantId);
  }
  return `/panel/hibe?${params.toString()}` as Route;
}

/** Vitrin sol paneli: taranan destek kurumları (rozet) ve üç maddelik hızlı özet. */
const GRANT_INSTITUTION_BADGES = ["KOSGEB", "TÜBİTAK", "TKDK", "İhracat"] as const;
const GRANT_HIGHLIGHTS = [
  "Hesap ve e-posta gerekmez; tarama ücretsizdir.",
  "Sonuç, açık çağrıların şartlarını işletme bilgilerinle karşılaştırarak çıkar.",
  "Nihai kararı başvurduğun kurum verir.",
] as const;

/**
 * Anonim hibe ön uygunluğu. Deterministik tezgâh eşlemesini çağırır.
 * Skor LLM’sizdir; alan koçluğu SmartTextarea ile ayrıdır. E-posta istemez.
 */
export function GrantEligibilityWidget({ dossierHref }: { dossierHref: Route }) {
  const [idea, setIdea] = useState("");
  const [provinceCode, setProvinceCode] = useState("");
  const [sectorCode, setSectorCode] = useState("");
  const [audience, setAudience] = useState("");
  const [employeeCount, setEmployeeCount] = useState("");
  const [companyAgeYears, setCompanyAgeYears] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MatchResult | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) {
      return;
    }
    if (!idea.trim() || !sectorCode || !provinceCode || (audience !== "yeni_girisimci" && audience !== "mevcut_kobi")) {
      setError(EMPTY_FIELDS_MESSAGE);
      setResult(null);
      return;
    }
    setPending(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch(
        "/api/tezgah/grant/match",
        withRailApiVersion({
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            idea: idea.trim(),
            provinceCode,
            sectorCode,
            audience,
            employeeCount: employeeCount.trim(),
            companyAgeYears: companyAgeYears.trim(),
          }),
        }),
      );
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: MatchResult;
      };
      if (!response.ok || body.ok === false || !body.data) {
        setError(typeof body.error === "string" ? body.error : "Uygunluk hesaplanamadı.");
        return;
      }
      setResult(body.data);
      emitSemConversion("freeToolResult", { tool: "hibe-scan" });
    } catch {
      setError("Uygunluk hesaplanamadı.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="home-grant" className="relative mt-8 scroll-mt-24" aria-labelledby="home-grant-heading" data-home-grant="">
      <div className="grid rounded-2xl border border-indigo-100 bg-white shadow-sm lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col rounded-t-2xl bg-gradient-to-br from-indigo-50 via-indigo-50/60 to-white p-6 sm:p-8 lg:rounded-l-2xl lg:rounded-tr-none">
          <span
            aria-hidden
            className="flex size-11 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm"
          >
            <Landmark className="size-5" strokeWidth={2} />
          </span>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-700">
            KOBİ ve girişimci
          </p>
          <h2
            id="home-grant-heading"
            className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--foreground)] sm:text-2xl"
          >
            İşletmene uygun hibe çağrılarını kontrol et
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            İş fikrini, sektörünü, ilini ve ölçeğini yaz; açık çağrılarla ön uyumunu gör. Tarama ücretsizdir ve hesap gerektirmez.
          </p>
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Taranan destek kurumları" data-grant-institutions="">
            {GRANT_INSTITUTION_BADGES.map((label) => (
              <li
                key={label}
                className="rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-800 shadow-sm"
              >
                {label}
              </li>
            ))}
          </ul>
          <ul className="mt-6 space-y-3 text-sm leading-6 text-[var(--foreground)]" data-grant-highlights="">
            {GRANT_HIGHLIGHTS.map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-indigo-600" strokeWidth={2.25} />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="p-6 sm:p-8">
      <form
        className="grid gap-3"
        onSubmit={(event) => void onSubmit(event)}
        noValidate
      >
        <label className="block text-sm font-medium text-[var(--foreground)]">
          İş fikri
          <div className="mt-1">
            <SmartTextarea
              context="hibe"
              value={idea}
              onChange={(event) => {
                setIdea(event.target.value);
                if (error === EMPTY_FIELDS_MESSAGE) {
                  setError("");
                }
              }}
              placeholder="İş fikrini buraya yaz…"
              maxLength={600}
              softHint="Daha doğru sonuç için ne yapacağını birkaç kelimeyle daha aç."
              readyHint="✓ İş fikrin analiz için hazır."
            />
          </div>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-[var(--foreground)]">
            Sektör
            <select
              className={SELECT_CLASS}
              value={sectorCode}
              onChange={(event) => {
                setSectorCode(event.target.value);
                if (error === EMPTY_FIELDS_MESSAGE) {
                  setError("");
                }
              }}
            >
              <option value="">Sektör seç</option>
              {GRANT_NACE_GROUPS.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-[var(--foreground)]">
            İl
            <select
              className={SELECT_CLASS}
              value={provinceCode}
              onChange={(event) => {
                setProvinceCode(event.target.value);
                if (error === EMPTY_FIELDS_MESSAGE) {
                  setError("");
                }
              }}
            >
              <option value="">İl seç</option>
              {GRANT_PROVINCES.map((row) => (
                <option key={row.code} value={row.code}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm font-medium text-[var(--foreground)]">
          İşletme ölçeği
          <select
            className={SELECT_CLASS}
            value={audience}
            onChange={(event) => setAudience(event.target.value)}
          >
            <option value="">Ölçek seç</option>
            <option value="yeni_girisimci">Yeni girişim</option>
            <option value="mevcut_kobi">Mevcut KOBİ</option>
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-[var(--foreground)]">
            Çalışan sayısı
            <input
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
              inputMode="numeric"
              value={employeeCount}
              onChange={(event) => setEmployeeCount(event.target.value.replace(/[^\d]/g, "").slice(0, 6))}
              placeholder="Örn. 12"
              aria-describedby="hibe-employee-hint"
            />
          </label>
          <label className="block text-sm font-medium text-[var(--foreground)]">
            Şirket yaşı (yıl)
            <input
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
              inputMode="numeric"
              value={companyAgeYears}
              onChange={(event) => setCompanyAgeYears(event.target.value.replace(/[^\d]/g, "").slice(0, 3))}
              placeholder="Örn. 4"
              aria-describedby="hibe-employee-hint"
            />
          </label>
        </div>
        <p id="hibe-employee-hint" className="text-xs text-[var(--muted)]">
          Boş bırakırsan ölçek varsayılanı kullanılır.
        </p>
        <Button
          type="submit"
          disabled={pending}
          className="!bg-[var(--safir)] !text-white shadow-md hover:!bg-[var(--safir-deep)] disabled:opacity-70"
        >
          {pending ? "Taranıyor…" : "Açık çağrıları ücretsiz tara"}
        </Button>
        {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
      </form>
      {result ? (
        <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--safir-soft)] p-4" data-grant-match-result="">
          {/*
            Ş4 / B-05 — "%100" yerine «Geçen Kısıt: X / Y». Tek kısıt geçmek uygunluk
            değildir; yüzde yalnız iki ve daha fazla kısıtlı kriterde basılır.
          */}
          {result.constraintLabel ? (
            <p className="text-2xl font-semibold tabular-nums text-[var(--foreground)]" data-grant-constraint-label="">
              {result.constraintLabel}
            </p>
          ) : result.programLabel ? (
            <p className="text-sm font-semibold text-[var(--foreground)]" data-grant-constraint-none="">
              Bu çağrı için özel kısıt belirtilmemiş.
            </p>
          ) : null}
          {result.constraintLabels && result.constraintLabels.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1.5" data-grant-constraint-tags="">
              {result.constraintLabels.map((label) => (
                <li
                  key={label}
                  className="rounded-full bg-white/70 px-2 py-0.5 text-xs font-medium text-[var(--foreground)]"
                >
                  {label}
                </li>
              ))}
            </ul>
          ) : null}
          {typeof result.matchScorePct === "number" && result.matchScorePct < 100 ? (
            <p className="mt-2 text-xs text-[var(--muted)]">Ön uyum %{result.matchScorePct}.</p>
          ) : null}
          <p className="mt-2 text-sm text-[var(--foreground)]">
            Bu sonuç bir ön değerlendirmedir. Başvurunun sonucuna ilgili kurum karar verir.
          </p>
          <p className="mt-3 text-sm text-[var(--foreground)]">Taranan açık çağrı: {result.openCallCount}</p>
          {typeof result.eligibleCount === "number" && result.eligibleCount > 0 ? (
            <div className="mt-3" data-grant-eligible-list="">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {result.eligibleCount} uygun çağrı bulundu
              </p>
              {result.topCalls && result.topCalls.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {result.topCalls.map((call) => (
                    <li key={call.grantId} className="rounded-xl border border-[var(--border)] bg-white/70 px-3 py-2">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                        {call.sourceLabel}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-[var(--foreground)]">{call.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--muted)]">
                        {[call.upperLimitLabel, call.deadlineLabel].filter(Boolean).join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <p className="mt-1 text-sm text-[var(--foreground)]">{result.supportBand}</p>
          {result.programLabel ? (
            <p className="mt-1 text-sm text-[var(--muted)]">Yakın program: {result.programLabel}</p>
          ) : null}
          {result.deadlineLabel ? (
            <p className="mt-1 text-sm text-[var(--foreground)]" data-grant-deadline="">
              {result.deadlineLabel}
            </p>
          ) : null}
          {result.catalogCheckedLabel ? (
            <p className="mt-1 text-xs text-[var(--muted)]">{result.catalogCheckedLabel}</p>
          ) : null}
          {result.officialInfoUrl && result.officialInfoUrl.startsWith("https://") ? (
            <p className="mt-1 text-sm">
              <a
                href={result.officialInfoUrl}
                className="font-semibold text-[var(--safir-deep)] hover:underline"
              >
                Resmî ilan
              </a>
            </p>
          ) : null}
          <div className="mt-4">
            <LeadCaptureInline
              source="hibe-scan"
              context={{
                matchCount: result.eligibleCount ?? 0,
                openCallCount: result.openCallCount,
                eligibleCount: result.eligibleCount ?? null,
                matchScorePct: result.matchScorePct ?? null,
                passedConstrained: result.passedConstrained ?? null,
                constrainedCount: result.constrainedCount ?? null,
              }}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <LinkButton href={dossierHref} variant="success" size="sm">
              Ücretli proje dosyası seçeneklerini gör
            </LinkButton>
            <LinkButton
              href={panelContinueHref({
                idea,
                provinceCode,
                sectorCode,
                audience,
                employeeCount,
                companyAgeYears,
                grantId: result.topCalls?.[0]?.grantId ?? null,
              })}
              variant="outline"
              size="sm"
            >
              Panelde bu bilgilerle devam et
            </LinkButton>
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">
            Tam dosya için hesap ve tek seferlik ödeme gerekir. Panel bağlantısı girdiğin bilgileri forma taşır.
          </p>
        </div>
      ) : null}
        </div>
      </div>
    </section>
  );
}
