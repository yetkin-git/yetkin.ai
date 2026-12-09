"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/components/ui/cn";
import type { TetkikSitePreview } from "@/lib/tezgah/tetkik/preview";
import { normalizeTetkikSiteAddress } from "@/lib/tezgah/tetkik/site-address";

type PreviewState =
  | { status: "idle" }
  | { status: "loading"; url: string }
  | { status: "ready"; url: string; data: TetkikSitePreview }
  | { status: "error"; url: string };

const DEBOUNCE_MS = 500;

export function TetkikUrlField({
  name,
  value,
  placeholder,
  onChange,
}: {
  name: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const trimmed = value.trim();
  const normalized = trimmed.length > 0 ? normalizeTetkikSiteAddress(trimmed) : null;
  const isValid = normalized !== null;
  const isInvalid = trimmed.length > 0 && !isValid;

  const [preview, setPreview] = useState<PreviewState>({ status: "idle" });
  const [ogBroken, setOgBroken] = useState(false);
  const [faviconBroken, setFaviconBroken] = useState(false);

  useEffect(() => {
    setOgBroken(false);
    setFaviconBroken(false);

    if (!normalized) {
      setPreview({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    setPreview({ status: "loading", url: normalized });

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/tezgah/tetkik/preview?url=${encodeURIComponent(normalized)}`,
          {
            method: "GET",
            signal: controller.signal,
            cache: "no-store",
          },
        );
        if (!res.ok) {
          if (!controller.signal.aborted) {
            setPreview({ status: "error", url: normalized });
          }
          return;
        }
        const json = (await res.json()) as { ok?: boolean; data?: TetkikSitePreview };
        if (controller.signal.aborted) {
          return;
        }
        if (json.ok && json.data) {
          setPreview({ status: "ready", url: normalized, data: json.data });
        } else {
          setPreview({ status: "error", url: normalized });
        }
      } catch {
        if (!controller.signal.aborted) {
          setPreview({ status: "error", url: normalized });
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [normalized]);

  const showOg =
    preview.status === "ready" &&
    preview.data.reachable &&
    Boolean(preview.data.ogImage) &&
    !ogBroken;

  const showFavicon =
    preview.status === "ready" &&
    preview.data.reachable &&
    Boolean(preview.data.favicon) &&
    !faviconBroken;

  return (
    <div className="mt-1 space-y-2" data-tetkik-url-field="">
      <div className="relative">
        <Input
          name={name}
          type="text"
          inputMode="url"
          value={value}
          placeholder={placeholder}
          maxLength={300}
          aria-invalid={isInvalid || undefined}
          className={cn(
            "mt-0 pr-10",
            isValid && "border-emerald-500/60 focus-visible:border-emerald-500",
            isInvalid && "border-[var(--rose)]/70 focus-visible:border-[var(--rose)]",
          )}
          onChange={(event) => onChange(event.target.value)}
        />
        {isValid ? (
          <span
            className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-emerald-600 dark:text-emerald-400"
            title="Geçerli site adresi"
            aria-label="Geçerli site adresi"
            data-tetkik-url-valid=""
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="9" className="fill-emerald-500/15 stroke-current" strokeWidth="1.5" />
              <path
                d="M6.25 10.25L8.75 12.75L13.75 7.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        ) : null}
        {isInvalid ? (
          <span
            className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[var(--rose)]"
            title="Geçersiz site adresi"
            aria-label="Geçersiz site adresi"
            data-tetkik-url-invalid=""
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="9" className="fill-rose-500/15 stroke-current" strokeWidth="1.5" />
              <path
                d="M10 6.2V10.6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="10" cy="13.5" r="1" fill="currentColor" />
            </svg>
          </span>
        ) : null}
      </div>

      {isInvalid ? (
        <p className="text-xs font-normal text-[var(--rose)]" data-tetkik-url-hint="">
          Geçerli bir alan adı yazın (örn: kubiyogen.com.tr veya https://ornek.com).
        </p>
      ) : null}

      {preview.status === "loading" ? (
        <div
          className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-2.5"
          data-tetkik-preview-loading=""
        >
          <div className="h-12 w-16 shrink-0 animate-pulse rounded-lg bg-[var(--border)]/60" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="h-3.5 w-2/3 animate-pulse rounded bg-[var(--border)]/60" />
            <div className="h-3 w-4/5 animate-pulse rounded bg-[var(--border)]/40" />
          </div>
        </div>
      ) : null}

      {preview.status === "ready" && preview.data.reachable ? (
        <div
          className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-sm transition-colors"
          data-tetkik-preview-card=""
        >
          {showOg ? (
            <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview.data.ogImage ?? ""}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
                onError={() => setOgBroken(true)}
              />
              {showFavicon ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={preview.data.favicon ?? ""}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute bottom-1 right-1 h-4 w-4 rounded-sm border border-white/80 bg-white object-contain shadow-xs"
                  onError={() => setFaviconBroken(true)}
                />
              ) : null}
            </div>
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]">
              {showFavicon ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={preview.data.favicon ?? ""}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-6 w-6 rounded-xs object-contain"
                  onError={() => setFaviconBroken(true)}
                />
              ) : (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="text-[var(--muted)]"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
                  <path d="M3.6 9h16.8M3.6 15h16.8" stroke="currentColor" strokeWidth="1.6" />
                  <path
                    d="M12 3a13.5 13.5 0 0 0 0 18M12 3a13.5 13.5 0 0 1 0 18"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                </svg>
              )}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-xs font-semibold text-[var(--foreground)]">
                {preview.data.title || preview.data.hostname}
              </p>
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                data-tetkik-preview-reachable=""
              >
                ✓ Erişilebilir
              </span>
            </div>
            {preview.data.description ? (
              <p className="mt-0.5 line-clamp-2 text-[11px] font-normal leading-4 text-[var(--muted)]">
                {preview.data.description}
              </p>
            ) : (
              <p className="mt-0.5 truncate text-[11px] font-normal text-[var(--muted)]">
                {preview.data.hostname}
              </p>
            )}
          </div>
        </div>
      ) : null}

      {preview.status === "ready" && !preview.data.reachable ? (
        <div
          className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-xs font-normal text-amber-800 dark:text-amber-300"
          data-tetkik-preview-unreachable=""
        >
          <span>Siteye şu an erişilemiyor veya yanıt vermedi ({preview.data.hostname}).</span>
        </div>
      ) : null}
    </div>
  );
}
