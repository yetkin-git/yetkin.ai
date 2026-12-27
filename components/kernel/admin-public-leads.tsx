"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { ADMIN_SEN } from "@/lib/copy/sen-voice/admin";
import type {
  PublicLeadAdminRow,
  PublicLeadSourceFilter,
  PublicLeadStatusFilter,
} from "@/lib/kernel/admin/public-lead-parse";
import { ADMIN_LEADS_PATH, ADMIN_LEADS_SURFACE_PATH } from "@/lib/kernel/admin/types";
import {
  PUBLIC_LEAD_SOURCES,
  PUBLIC_LEAD_STATUSES,
  type PublicLeadStatus,
} from "@/lib/kernel/public-lead";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

const copy = ADMIN_SEN.leads;

function rowsSignature(rows: readonly PublicLeadAdminRow[]): string {
  return rows.map((row) => `${row.id}:${row.status}`).join("|");
}

export function AdminPublicLeads({
  rows,
  page,
  pageSize,
  total,
  status,
  source,
  query,
}: {
  rows: readonly PublicLeadAdminRow[];
  page: number;
  pageSize: number;
  total: number;
  status: PublicLeadStatusFilter;
  source: PublicLeadSourceFilter;
  query: string;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, PublicLeadStatus>>(() =>
    Object.fromEntries(rows.map((row) => [row.id, row.status])),
  );
  const [queryInput, setQueryInput] = useState(query);
  const signature = rowsSignature(rows);

  useEffect(() => {
    setStatuses(Object.fromEntries(rows.map((row) => [row.id, row.status])));
  }, [signature, rows]);

  useEffect(() => {
    setQueryInput(query);
  }, [query]);

  const pageCount = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

  function hrefFor(
    nextPage: number,
    nextStatus: PublicLeadStatusFilter,
    nextSource: PublicLeadSourceFilter,
    nextQuery = queryInput,
  ): string {
    const params = new URLSearchParams();
    if (nextStatus !== "ALL") {
      params.set("status", nextStatus);
    }
    if (nextSource !== "ALL") {
      params.set("source", nextSource);
    }
    const cleanQuery = nextQuery.trim().slice(0, 160);
    if (cleanQuery) {
      params.set("q", cleanQuery);
    }
    if (nextPage > 1) {
      params.set("page", String(nextPage));
    }
    const qs = params.toString();
    return qs ? `${ADMIN_LEADS_SURFACE_PATH}?${qs}` : ADMIN_LEADS_SURFACE_PATH;
  }

  async function save(row: PublicLeadAdminRow) {
    setPendingId(row.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `${ADMIN_LEADS_PATH}/${row.id}`,
        withRailApiVersion({
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status: statuses[row.id] ?? row.status }),
        }),
      );
      const parsed = parseRailClientJson<Record<string, unknown>>(await response.json());
      setPendingId(null);
      if (!parsed.ok) {
        setError(parsed.error ?? copy.failed);
        return;
      }
      setNotice(copy.saved);
      router.refresh();
    } catch {
      setPendingId(null);
      setError(copy.failed);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
          {copy.source}
          <select
            className={INPUT_SURFACE_CLASS}
            value={source}
            onChange={(event) => {
              router.push(hrefFor(1, status, event.target.value as PublicLeadSourceFilter));
            }}
          >
            <option value="ALL">{copy.filterAll}</option>
            {PUBLIC_LEAD_SOURCES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
          {copy.status}
          <select
            className={INPUT_SURFACE_CLASS}
            value={status}
            onChange={(event) => {
              router.push(hrefFor(1, event.target.value as PublicLeadStatusFilter, source));
            }}
          >
            <option value="ALL">{copy.filterAll}</option>
            {PUBLIC_LEAD_STATUSES.map((item) => (
              <option key={item} value={item}>
                {copy.statusLabels[item]}
              </option>
            ))}
          </select>
        </label>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            router.push(hrefFor(1, status, source, queryInput));
          }}
        >
          <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            E-posta ara
            <input
              className={INPUT_SURFACE_CLASS}
              type="search"
              value={queryInput}
              maxLength={160}
              placeholder="ornek@firma.com"
              onChange={(event) => setQueryInput(event.target.value)}
            />
          </label>
          <Button type="submit" size="sm" variant="outline">
            Ara
          </Button>
          {query ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setQueryInput("");
                router.push(hrefFor(1, status, source, ""));
              }}
            >
              Temizle
            </Button>
          ) : null}
        </form>
        <p className="pb-2 text-xs text-[var(--muted)]">{copy.pageLabel(page, pageCount, total)}</p>
      </div>
      {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
      {notice ? <p className="text-sm text-[var(--emerald)]">{notice}</p> : null}
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">{copy.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="min-w-full divide-y divide-[var(--border)] text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
              <tr>
                <th className="px-3 py-2">E-posta</th>
                <th className="px-3 py-2">{copy.source}</th>
                <th className="px-3 py-2">{copy.status}</th>
                <th className="px-3 py-2">İzin</th>
                <th className="px-3 py-2">{copy.context}</th>
                <th className="px-3 py-2">{copy.created}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] bg-white">
              {rows.map((row) => {
                const selected = statuses[row.id] ?? row.status;
                return (
                  <tr key={row.id} className="align-top">
                    <td className="px-3 py-3 font-medium text-[var(--foreground)]">{row.email}</td>
                    <td className="px-3 py-3 text-[var(--muted)]">{row.source}</td>
                    <td className="px-3 py-3">
                      <select
                        className={INPUT_SURFACE_CLASS}
                        value={selected}
                        disabled={pendingId !== null}
                        onChange={(event) =>
                          setStatuses((current) => ({
                            ...current,
                            [row.id]: event.target.value as PublicLeadStatus,
                          }))
                        }
                      >
                        {PUBLIC_LEAD_STATUSES.map((item) => (
                          <option key={item} value={item}>
                            {copy.statusLabels[item]}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {copy.statusLabels[row.status]}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-[var(--muted)]">
                      {row.marketingConsent ? copy.consentYes : copy.consentNo}
                    </td>
                    <td className="max-w-72 px-3 py-3 text-xs leading-5 text-[var(--muted)]">
                      {row.contextSummary.length === 0
                        ? copy.contextEmpty
                        : row.contextSummary.map((item) => `${item.key}=${item.value}`).join(" · ")}
                    </td>
                    <td className="px-3 py-3 text-xs text-[var(--muted)]">
                      {row.createdAt.slice(0, 16).replace("T", " ")}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        disabled={pendingId !== null || selected === row.status}
                        onClick={() => void save(row)}
                      >
                        {pendingId === row.id ? copy.pending : copy.save}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={page <= 1}
          onClick={() => router.push(hrefFor(page - 1, status, source))}
        >
          {copy.pagePrev}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={page >= pageCount}
          onClick={() => router.push(hrefFor(page + 1, status, source))}
        >
          {copy.pageNext}
        </Button>
      </div>
    </div>
  );
}
