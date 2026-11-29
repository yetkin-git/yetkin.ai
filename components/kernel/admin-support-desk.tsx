"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ADMIN_SEN } from "@/lib/copy/sen-voice/admin";
import { ADMIN_SUPPORT_PATH } from "@/lib/kernel/admin/types";
import type { SupportQueuePage, SupportThreadView } from "@/lib/kernel/support/store";
import type { SupportThreadStatus } from "@/lib/kernel/support/types";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

const copy = ADMIN_SEN.support;

async function postJson(body: Record<string, unknown>) {
  const response = await fetch(
    ADMIN_SUPPORT_PATH,
    withRailApiVersion({
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return parseRailClientJson<{
    item?: SupportThreadView;
    sent?: boolean;
    reason?: string;
  }>(await response.json());
}

function preview(text: string): string {
  const compact = text.replace(/\s+/gu, " ").trim();
  if (compact.length <= 100) {
    return compact || "—";
  }
  return `${compact.slice(0, 100)}…`;
}

export function AdminSupportDesk({
  queue,
  unavailable,
}: {
  queue: SupportQueuePage;
  unavailable?: boolean;
}) {
  const [rows, setRows] = useState(queue.items);
  const [meta, setMeta] = useState({
    page: queue.page,
    pageSize: queue.pageSize,
    total: queue.total,
  });
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "ALL" | SupportThreadStatus>("OPEN");
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(queue.items.map((item) => [item.id, item.latestDraftBody])),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(meta.total / meta.pageSize));

  async function refresh(page: number, status: typeof statusFilter) {
    setError("");
    const url = new URL(ADMIN_SUPPORT_PATH, window.location.origin);
    url.searchParams.set("page", String(page));
    url.searchParams.set("status", status);
    const response = await fetch(url.pathname + url.search, withRailApiVersion({ method: "GET" }));
    const parsed = parseRailClientJson<{ queue?: SupportQueuePage }>(await response.json());
    if (!parsed.ok || !parsed.data.queue) {
      setError(parsed.ok ? copy.failed : parsed.error);
      return;
    }
    setRows(parsed.data.queue.items);
    setMeta({
      page: parsed.data.queue.page,
      pageSize: parsed.data.queue.pageSize,
      total: parsed.data.queue.total,
    });
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of parsed.data.queue!.items) {
        if (!(item.id in next)) {
          next[item.id] = item.latestDraftBody;
        }
      }
      return next;
    });
  }

  async function runAction(
    threadId: string,
    action: "draft" | "send" | "close" | "ignore",
  ) {
    setBusyId(threadId);
    setError("");
    setNote("");
    try {
      const body: Record<string, unknown> = { threadId, action };
      if (action === "draft" || action === "send") {
        body.draft = drafts[threadId] ?? "";
      }
      const parsed = await postJson(body);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      if (parsed.data.item) {
        setRows((prev) =>
          prev.map((row) => (row.id === threadId ? parsed.data.item! : row)),
        );
        if (parsed.data.item.latestDraftBody) {
          setDrafts((prev) => ({
            ...prev,
            [threadId]: parsed.data.item!.latestDraftBody,
          }));
        }
      }
      if (action === "draft") {
        setNote(copy.saved);
      } else if (action === "send") {
        setNote(parsed.data.sent ? copy.sent : parsed.data.reason ?? copy.failed);
      } else if (action === "close") {
        setNote(copy.closed);
      } else {
        setNote(copy.ignored);
      }
      setConfirmId(null);
    } catch {
      setError(copy.failed);
    } finally {
      setBusyId(null);
    }
  }

  if (unavailable) {
    return <p className="text-sm text-[var(--muted)]">{copy.unavailable}</p>;
  }

  return (
    <div className="space-y-6">
      <Card title={copy.title}>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium">{copy.filterStatus}</span>
            <select
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as typeof statusFilter)
              }
            >
              <option value="OPEN">{copy.filterOpen}</option>
              <option value="ALL">{copy.filterAll}</option>
              {Object.entries(copy.status).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refresh(1, statusFilter)}
          >
            {copy.filterApply}
          </Button>
          {note ? <p className="text-sm text-[var(--safir-deep)]">{note}</p> : null}
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </div>

        {rows.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">{copy.empty}</p>
        ) : (
          <ul className="space-y-6">
            {rows.map((row) => {
              const busy = busyId === row.id;
              const statusLabel =
                copy.status[row.status as keyof typeof copy.status] ?? row.status;
              return (
                <li
                  key={row.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                        {statusLabel}
                        {row.escalationReason
                          ? ` · ${copy.escalation}: ${row.escalationReason}`
                          : ""}
                      </p>
                      <h3 className="mt-1 text-base font-semibold">{row.subject}</h3>
                      <p className="text-sm text-[var(--muted)]">
                        {copy.requester}: {row.requesterName || "—"} &lt;{row.requesterEmail}&gt;
                      </p>
                    </div>
                    <p className="text-xs text-[var(--muted)]">
                      {new Date(row.lastInboundAt).toLocaleString("tr-TR")}
                    </p>
                  </div>
                  <div className="mt-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                      {copy.inbound}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
                      {row.latestInboundBody || "—"}
                    </p>
                  </div>
                  <label className="mt-4 block text-sm">
                    <span className="mb-1 block font-medium">{copy.draftLabel}</span>
                    <textarea
                      className="min-h-28 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2"
                      value={drafts[row.id] ?? ""}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))
                      }
                      disabled={row.status === "CLOSED" || row.status === "IGNORED"}
                    />
                    <span className="mt-1 block text-xs text-[var(--muted)]">{copy.draftHint}</span>
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy || row.status === "CLOSED" || row.status === "IGNORED"}
                      onClick={() => void runAction(row.id, "draft")}
                    >
                      {busy ? copy.pending : copy.saveDraft}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy || row.status === "CLOSED" || row.status === "IGNORED"}
                      onClick={() => setConfirmId(row.id)}
                    >
                      {busy ? copy.sending : copy.send}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy || row.status === "CLOSED"}
                      onClick={() => void runAction(row.id, "close")}
                    >
                      {copy.close}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy || row.status === "IGNORED"}
                      onClick={() => void runAction(row.id, "ignore")}
                    >
                      {copy.ignore}
                    </Button>
                  </div>
                  {confirmId === row.id ? (
                    <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                      <p className="text-sm font-semibold">{copy.confirmSendTitle}</p>
                      <p className="mt-1 text-sm text-[var(--muted)]">
                        {copy.confirmSendBody(preview(drafts[row.id] ?? ""))}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => void runAction(row.id, "send")}
                        >
                          {copy.confirmSendConfirm}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setConfirmId(null)}
                        >
                          {copy.confirmSendCancel}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={meta.page <= 1}
            onClick={() => void refresh(meta.page - 1, statusFilter)}
          >
            {copy.pagePrev}
          </Button>
          <p className="text-sm text-[var(--muted)]">
            {copy.pageLabel(meta.page, totalPages, meta.total)}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={meta.page >= totalPages}
            onClick={() => void refresh(meta.page + 1, statusFilter)}
          >
            {copy.pageNext}
          </Button>
        </div>
      </Card>
    </div>
  );
}
