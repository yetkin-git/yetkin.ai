"use client";

import type { ReactNode } from "react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { JuniorLessonHeaderNav } from "@/components/junior/lesson-header-nav";
import { HeaderBreadcrumb } from "@/components/shell/header-breadcrumb";
import { NavHistoryControls } from "@/components/shell/nav-history-controls";
import { IconHome, IconMenu } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { ON_PANEL_NAV_LABEL, REHBER_NAV_LABEL } from "@/lib/copy/platform-discovery";
import { juniorLessonKeyFromPath } from "@/lib/junior/lesson-index";
import { isAcademyPlayPath } from "@/lib/ui/sidebar-layout";

export function HeaderBar({
  onMenu,
  userCluster,
}: {
  onMenu: () => void;
  userCluster: ReactNode;
}) {
  const pathname = usePathname();
  const playPath = isAcademyPlayPath(pathname);
  const lessonKey = juniorLessonKeyFromPath(pathname);

  return (
    <header
      data-shell-header=""
      className={cn(
        "print:hidden",
        "sticky top-0 z-20 mt-0 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_78%,transparent)] pt-0 backdrop-blur-xl",
        lessonKey && "h-12",
      )}
    >
      <div
        className={cn(
          "flex items-center",
          playPath
            ? "h-12 w-full justify-between gap-2 px-3 pt-0 sm:px-4 lg:justify-end"
            : lessonKey
              ? "h-full flex-nowrap justify-between gap-2 px-3 sm:px-4"
              : "h-16 justify-between gap-4 px-4 sm:px-6",
        )}
        data-academy-play-chrome={playPath ? "true" : undefined}
      >
        <div
          className={cn(
            "flex min-w-0 items-center gap-2 sm:gap-3",
            playPath ? "mt-0 pt-0 lg:hidden" : "flex-1",
          )}
        >
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl p-2 text-[var(--foreground)] hover:bg-[var(--surface-muted)] lg:hidden"
            onClick={onMenu}
            aria-label="Menüyü aç"
          >
            <IconMenu className="h-5 w-5" />
          </button>
          <HeaderBreadcrumb />
        </div>
        <div
          className="ml-0 flex shrink-0 flex-wrap items-center justify-end gap-1 sm:gap-1.5 lg:ml-0"
          data-shell-header-actions=""
        >
          {lessonKey ? <JuniorLessonHeaderNav lessonKey={lessonKey} /> : <NavHistoryControls />}
          {/* Emniyet sübabı: Anasayfa, modül ve ders sayfalarında tek tıkla kamu Ön Panel'e dönüş. */}
          <Link
            href="/"
            data-shell-home-link=""
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            <IconHome className="h-4 w-4" aria-hidden />
            {ON_PANEL_NAV_LABEL}
          </Link>
          <Link
            href="/rehber"
            className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            {REHBER_NAV_LABEL}
          </Link>
          <Link
            href="/career/vitrin"
            className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Yetenek Vitrini
          </Link>
          <Link
            href="/ilan"
            className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Açık İlanlar
          </Link>
          <Link
            href="/fiyatlandirma"
            className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Fiyatlar
          </Link>
          <Link
            href={"/iletisim#destek-formu" as Route}
            className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Destek
          </Link>
          {userCluster}
        </div>
      </div>
    </header>
  );
}
