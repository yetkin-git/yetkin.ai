"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  IconChevronDown,
  IconLogout,
  IconMessage,
  IconShield,
  IconUser,
  ROOM_ICONS,
} from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { LinkButton } from "@/components/ui/link-button";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { AUTH_LOGOUT_API_PATH, buildCitizenLoginHref } from "@/lib/kernel/auth/redirects";
import { ADMIN_CATALOG_SURFACE_PATH, ADMIN_SURFACE_PATH } from "@/lib/kernel/admin/types";
import { KERNEL_SURFACES } from "@/lib/kernel/modules";
import { isJuniorShellPath } from "@/lib/ui/junior-shell";

const HUB_MENU_SURFACES = KERNEL_SURFACES.filter((surface) => surface.id !== "cuzdan");

function isAdminPanelPath(pathname: string | null): boolean {
  if (!pathname) {
    return false;
  }
  if (
    pathname === ADMIN_CATALOG_SURFACE_PATH ||
    pathname.startsWith(`${ADMIN_CATALOG_SURFACE_PATH}/`)
  ) {
    return false;
  }
  return pathname === ADMIN_SURFACE_PATH || pathname.startsWith(`${ADMIN_SURFACE_PATH}/`);
}

export function UserHub({
  showAdmin,
  userEmail,
  walletChip,
}: {
  showAdmin: boolean;
  userEmail: string | null;
  walletChip: ReactNode;
}) {
  const pathname = usePathname();
  const juniorShell = isJuniorShellPath(pathname);
  const [open, setOpen] = useState(false);
  const [openPath, setOpenPath] = useState(pathname);
  const [signingOut, setSigningOut] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const menuOpen = open && openPath === pathname;

  const menuSurfaces = HUB_MENU_SURFACES.filter((surface) => surface.id !== "admin");
  const catalogActive =
    showAdmin &&
    (pathname === ADMIN_CATALOG_SURFACE_PATH ||
      pathname?.startsWith(`${ADMIN_CATALOG_SURFACE_PATH}/`));
  const adminPanelActive = showAdmin && isAdminPanelPath(pathname);
  const menuActive =
    catalogActive ||
    adminPanelActive ||
    menuSurfaces.some(
      (surface) => pathname === surface.path || pathname?.startsWith(`${surface.path}/`),
    );

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div ref={rootRef} className="relative">
      <div className="inline-flex h-10 items-stretch overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <button
          type="button"
          className={cn(
            "inline-flex h-10 items-center gap-1.5 px-2.5 text-sm font-medium transition sm:px-3",
            menuOpen || menuActive
              ? "bg-[var(--safir-soft)] text-[var(--safir-deep)]"
              : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
          )}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-controls={menuId}
          aria-label="Hesap menüsü"
          onClick={() => {
            if (menuOpen) {
              setOpen(false);
              return;
            }
            setOpen(true);
            setOpenPath(pathname);
          }}
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-ink)] text-white">
            <IconUser className="h-3.5 w-3.5" />
          </span>
          <IconChevronDown
            className={cn("h-3.5 w-3.5 text-[var(--muted)] transition duration-150", menuOpen && "rotate-180")}
          />
        </button>
      </div>
      {menuOpen ? (
        <div
          id={menuId}
          role="menu"
          aria-label="Hesap"
          className="absolute right-0 top-[calc(100%+0.5rem)] z-30 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-lift)]"
        >
          <div className="px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
              Hesabım
            </p>
            {userEmail ? (
              <p className="mt-0.5 truncate text-sm font-medium text-[var(--foreground)]">{userEmail}</p>
            ) : (
              <LinkButton
                href={buildCitizenLoginHref(pathname) as Route}
                role="menuitem"
                size="sm"
                className="mt-2 w-full"
                onClick={() => setOpen(false)}
              >
                {AUTH_SEN.login.title}
              </LinkButton>
            )}
          </div>
          {userEmail && !juniorShell ? (
            <div className="px-1.5 pb-1.5" data-user-hub-wallet="">
              <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]">
                {walletChip}
              </div>
            </div>
          ) : null}
          {juniorShell ? (
            showAdmin ? (
              <>
                <div className="my-1 h-px bg-[var(--border)]" aria-hidden />
                <ul className="space-y-0.5">
                  <li>
                    <Link
                      href={ADMIN_SURFACE_PATH as Route}
                      role="menuitem"
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                        adminPanelActive
                          ? "bg-[var(--safir-soft)] font-semibold text-[var(--safir-deep)]"
                          : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex h-8 w-8 items-center justify-center rounded-lg",
                          adminPanelActive
                            ? "bg-[var(--safir)] text-white"
                            : "bg-[var(--surface-muted)] text-[var(--muted)]",
                        )}
                      >
                        <IconShield className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-medium">Yönetici Paneli</span>
                        <span className="block text-[11px] text-[var(--muted)]">Admin Dashboard</span>
                      </span>
                    </Link>
                  </li>
                </ul>
              </>
            ) : null
          ) : (
            <>
              <div className="my-1 h-px bg-[var(--border)]" aria-hidden />
              <ul className="space-y-0.5">
            {menuSurfaces.map((surface) => {
              const Icon = ROOM_ICONS[surface.id];
              const active = pathname === surface.path || pathname?.startsWith(`${surface.path}/`);
              return (
                <li key={surface.id}>
                  <Link
                    href={surface.path}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                      active
                        ? "bg-[var(--safir-soft)] font-semibold text-[var(--safir-deep)]"
                        : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-8 w-8 items-center justify-center rounded-lg",
                        active ? "bg-[var(--safir)] text-white" : "bg-[var(--surface-muted)] text-[var(--muted)]",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium">{surface.label}</span>
                      <span className="block text-[11px] text-[var(--muted)]">{surface.blurb}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href={"/iletisim#destek-formu" as Route}
                role="menuitem"
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                  pathname === "/iletisim"
                    ? "bg-[var(--safir-soft)] font-semibold text-[var(--safir-deep)]"
                    : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
                )}
              >
                <span
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-lg",
                    pathname === "/iletisim"
                      ? "bg-[var(--safir)] text-white"
                      : "bg-[var(--surface-muted)] text-[var(--muted)]",
                  )}
                >
                  <IconMessage className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">Destek</span>
                  <span className="block text-[11px] text-[var(--muted)]">İletişim ve destek formu</span>
                </span>
              </Link>
            </li>
            {showAdmin ? (
              <li>
                <Link
                  href={ADMIN_SURFACE_PATH as Route}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                    adminPanelActive
                      ? "bg-[var(--safir-soft)] font-semibold text-[var(--safir-deep)]"
                      : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex h-8 w-8 items-center justify-center rounded-lg",
                      adminPanelActive
                        ? "bg-[var(--safir)] text-white"
                        : "bg-[var(--surface-muted)] text-[var(--muted)]",
                    )}
                  >
                    <IconShield className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">Yönetici Paneli</span>
                    <span className="block text-[11px] text-[var(--muted)]">Admin Dashboard</span>
                  </span>
                </Link>
              </li>
            ) : null}
            {showAdmin ? (
              <li>
                <Link
                  href={ADMIN_CATALOG_SURFACE_PATH as Route}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                    pathname === ADMIN_CATALOG_SURFACE_PATH ||
                      pathname?.startsWith(`${ADMIN_CATALOG_SURFACE_PATH}/`)
                      ? "bg-[var(--safir-soft)] font-semibold text-[var(--safir-deep)]"
                      : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex h-8 w-8 items-center justify-center rounded-lg",
                      pathname === ADMIN_CATALOG_SURFACE_PATH
                        ? "bg-[var(--safir)] text-white"
                        : "bg-[var(--surface-muted)] text-[var(--muted)]",
                    )}
                  >
                    <IconShield className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">Fiyat kataloğu</span>
                    <span className="block text-[11px] text-[var(--muted)]">Yayın ve satış</span>
                  </span>
                </Link>
              </li>
            ) : null}
          </ul>
            </>
          )}
          <div className="my-1 h-px bg-[var(--border)]" aria-hidden />
          <form action={AUTH_LOGOUT_API_PATH} method="POST" onSubmit={() => setSigningOut(true)}>
            <button
              type="submit"
              role="menuitem"
              disabled={signingOut}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-[var(--rose)] transition hover:bg-[var(--rose-soft)] disabled:opacity-60"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--rose-soft)] text-[var(--rose)]">
                <IconLogout className="h-4 w-4" />
              </span>
              <span className="min-w-0 text-left">
                <span className="block font-medium">
                  {signingOut ? AUTH_SEN.logout.pending : AUTH_SEN.logout.submit}
                </span>
                <span className="block text-[11px] text-[var(--muted)]">{AUTH_SEN.logout.blurb}</span>
              </span>
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
