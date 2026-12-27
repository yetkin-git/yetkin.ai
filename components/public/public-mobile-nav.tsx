"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { IconClose, IconMenu } from "@/components/ui/icons";

export type PublicMobileNavItem = {
  href: Route;
  label: string;
};

export function PublicMobileNav({ items }: { items: readonly PublicMobileNavItem[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="public-mobile-menu"
        aria-label={open ? "Kamu menüsünü kapat" : "Kamu menüsünü aç"}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[var(--foreground)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--safir-soft)]"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <IconClose className="h-5 w-5" /> : <IconMenu className="h-5 w-5" />}
      </button>
      {open ? (
        <nav
          id="public-mobile-menu"
          aria-label="Kamu menüsü"
          className="fixed inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-xl lg:hidden"
        >
          <ul className="grid gap-1">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch={false}
                  className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
