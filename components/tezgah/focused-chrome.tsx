"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { IconChevronDown } from "@/components/ui/icons";
import { TEZGAH_DESK_GROUPS } from "@/lib/tezgah/desk-groups";
import { tezgahToolById, type TezgahDeskToolId, type TezgahToolId } from "@/lib/tezgah/catalog";

/**
 * Doğrudan `?tool=` girişinde hero + açık araç merası yerine tek satırlık şerit.
 * Hub (`/tezgah` parametresiz) bu bileşeni göstermez; tam seçim orada kalır.
 */
export function TezgahFocusedChrome({
  activeId,
  activeLabel,
  quotaBadge,
  signedIn,
  onSelectTool,
  toolMark,
}: {
  activeId: TezgahToolId;
  activeLabel: string;
  quotaBadge: ReactNode;
  signedIn: boolean;
  onSelectTool: (id: TezgahDeskToolId) => void;
  toolMark: (id: TezgahToolId) => { Icon: (props: { className?: string }) => ReactNode; chip: string };
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
      data-tezgah-compact=""
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Link
          href="/tezgah"
          aria-label="Tüm Tezgâh araçlarına dön"
          data-tezgah-hub-return=""
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
        >
          ← Tüm Araçlar
        </Link>
        <p className="truncate text-sm font-semibold text-[var(--foreground)]" data-tezgah-compact-label="">
          {activeLabel}
        </p>
        <div className="relative">
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--safir-soft)]"
            aria-expanded={open}
            aria-haspopup="menu"
            aria-controls={menuId}
            data-tezgah-tool-menu-trigger=""
            onClick={() => setOpen((current) => !current)}
          >
            Diğer Araçlar
            <IconChevronDown className={cn("h-3.5 w-3.5 transition", open && "rotate-180")} />
          </button>
          {open ? (
            <div
              id={menuId}
              role="menu"
              aria-label="Tüm Tezgâh Araçları"
              data-tezgah-tool-menu=""
              className="absolute left-0 top-[calc(100%+0.35rem)] z-30 w-[min(20rem,calc(100vw-2rem))] space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-[var(--shadow-lift)]"
            >
              {TEZGAH_DESK_GROUPS.map((group) => (
                <div key={group.id}>
                  <p className="px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                    {group.label}
                  </p>
                  <div className="flex flex-col gap-0.5">
                    {group.tools.map((id) => {
                      const item = tezgahToolById(id);
                      if (!item) {
                        return null;
                      }
                      const selected = id === activeId;
                      const mark = toolMark(id);
                      const MarkIcon = mark.Icon;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="menuitem"
                          aria-current={selected ? "true" : undefined}
                          className={
                            selected
                              ? "inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-2.5 py-1.5 text-left text-xs font-semibold text-white"
                              : "inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                          }
                          onClick={() => {
                            setOpen(false);
                            if (!selected) {
                              onSelectTool(id);
                            }
                          }}
                        >
                          <span
                            className={cn(
                              "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md",
                              selected ? "bg-white/15 text-white" : mark.chip,
                            )}
                          >
                            <MarkIcon className="h-3.5 w-3.5" />
                          </span>
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {quotaBadge}
        {signedIn ? (
          <Link
            href="/tezgah/sitelerim"
            title="Yayına aldığın vitrinleri yönet ve güncelle"
            aria-label="Yayındaki Sitelerim — yayına aldığın vitrinleri yönet ve güncelle"
            data-tezgah-sitelerim=""
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] shadow-sm transition hover:border-[var(--safir)] hover:bg-[var(--safir-soft)]"
          >
            <span aria-hidden="true">🌐</span>
            Yayındaki Sitelerim
          </Link>
        ) : null}
      </div>
    </div>
  );
}
