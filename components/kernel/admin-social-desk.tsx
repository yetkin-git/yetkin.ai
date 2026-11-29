"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminConfirmDialog } from "@/components/kernel/admin-confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { ADMIN_SEN } from "@/lib/copy/sen-voice/admin";
import {
  SOCIAL_MODULE_LABELS,
  SOCIAL_MODULES,
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_STATUSES,
  type SocialBoardView,
  type SocialConnectionCard,
  type SocialModule,
  type SocialPlatform,
  type SocialPostStatus,
  type SocialQueueItemView,
  type SocialQueuePage,
} from "@/lib/kernel/admin/social-desk";
import type { SocialInboundView } from "@/lib/kernel/admin/social-inbound";
import {
  ADMIN_SOCIAL_INBOUND_PATH,
  ADMIN_SOCIAL_PATH,
  ADMIN_SOCIAL_PUBLISH_PATH,
  ADMIN_SOCIAL_REPLY_PATH,
} from "@/lib/kernel/admin/types";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

const copy = ADMIN_SEN.social;

async function postJson(path: string, method: string, body: Record<string, unknown>) {
  const response = await fetch(
    path,
    withRailApiVersion({
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return parseRailClientJson<Record<string, unknown>>(await response.json());
}

function publishPreview(body: string): string {
  const compact = body.replace(/\s+/gu, " ").trim();
  if (compact.length <= 80) {
    return compact;
  }
  return `${compact.slice(0, 80)}…`;
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) {
    return "";
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function connectionTitle(state: SocialConnectionCard["state"]): string {
  if (state === "connected") {
    return copy.connected;
  }
  if (state === "blocked") {
    return copy.blocked;
  }
  return copy.missing;
}

function rowFingerprint(row: SocialQueueItemView): string {
  return JSON.stringify([
    row.id,
    row.title,
    row.body,
    row.imageUrl,
    row.imagePrompt,
    row.targetUrl,
    row.scheduledAt,
  ]);
}

export function AdminSocialDesk({
  connections,
  items,
  queue: initialQueue,
  inbound: inboundItems,
  autonomy,
  unavailable = false,
}: {
  connections: SocialConnectionCard[];
  items: SocialQueueItemView[];
  queue?: SocialQueuePage;
  inbound: SocialInboundView[];
  autonomy: SocialBoardView["autonomy"];
  unavailable?: boolean;
}) {
  const router = useRouter();
  const [packModule, setPackModule] = useState<SocialModule>("AI_TEZGAH");
  const [rows, setRows] = useState(items);
  const [queueMeta, setQueueMeta] = useState<SocialQueuePage>(
    initialQueue ?? {
      items,
      page: 1,
      pageSize: 20,
      total: items.length,
      status: "ALL",
      platform: "ALL",
    },
  );
  const [statusFilter, setStatusFilter] = useState<SocialPostStatus | "ALL">(
    initialQueue?.status ?? "ALL",
  );
  const [platformFilter, setPlatformFilter] = useState<SocialPlatform | "ALL">(
    initialQueue?.platform ?? "ALL",
  );
  const [inbox, setInbox] = useState(inboundItems);
  const [inbound, setInbound] = useState("");
  const [replyModule, setReplyModule] = useState<SocialModule>("AI_TEZGAH");
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const baselineRef = useRef(new Map(items.map((item) => [item.id, rowFingerprint(item)])));
  const signature = JSON.stringify(
    items.map((item) => [
      item.id,
      item.status,
      item.nextRetryAt,
      item.lastError,
      item.body,
      item.scheduledAt,
      item.autoApproved,
    ]),
  );
  const inboxSignature = JSON.stringify(
    inboundItems.map((item) => [
      item.id,
      item.status,
      item.replyDraft,
      item.lastError,
      item.replyExternalId,
    ]),
  );

  useEffect(() => {
    // Kaydedilmemiş yerel düzenlemeler sunucu yenilemesiyle silinmez.
    if (hasUnsavedChanges()) {
      return;
    }
    setRows(items);
    baselineRef.current = new Map(items.map((item) => [item.id, rowFingerprint(item)]));
    if (initialQueue) {
      setQueueMeta(initialQueue);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, initialQueue]);

  useEffect(() => {
    setInbox(inboundItems);
  }, [inboxSignature, inboundItems]);

  function hasUnsavedChanges(): boolean {
    for (const row of rows) {
      const baseline = baselineRef.current.get(row.id);
      if (baseline && baseline !== rowFingerprint(row)) {
        return true;
      }
    }
    return false;
  }

  function discardEdits() {
    setRows((current) =>
      current.map((row) => {
        const base = baselineRef.current.get(row.id);
        if (!base) {
          return row;
        }
        try {
          const [id, title, body, imageUrl, imagePrompt, targetUrl, scheduledAt] = JSON.parse(
            base,
          ) as [string, string, string, string | null, string, string, string | null];
          return { ...row, id, title, body, imageUrl, imagePrompt, targetUrl, scheduledAt };
        } catch {
          return row;
        }
      }),
    );
    setNotice(copy.discarded);
  }

  function safeRefresh() {
    if (hasUnsavedChanges() && !window.confirm(copy.unsavedWarn)) {
      return;
    }
    router.refresh();
  }

  // Sekme kapanışı / yenileme: kaydedilmemiş satır varsa tarayıcı uyarır.
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const handler = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges()) {
        return;
      }
      event.preventDefault();
      event.returnValue = copy.unsavedLeave;
      return copy.unsavedLeave;
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  function focusFirstAlert() {
    if (typeof document === "undefined") {
      return;
    }
    const alert = document.querySelector<HTMLElement>('[role="alert"]');
    alert?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  async function run(key: string, task: () => Promise<void>) {
    setPendingKey(key);
    setError(null);
    setNotice(null);
    try {
      await task();
    } catch {
      setError(copy.failed);
    } finally {
      setPendingKey(null);
    }
  }

  async function loadQueuePage(page: number, status = statusFilter, platform = platformFilter) {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(queueMeta.pageSize),
      status,
      platform,
    });
    if (status === "ARCHIVED") {
      params.set("includeArchived", "1");
    }
    const response = await fetch(
      `${ADMIN_SOCIAL_PATH}?${params.toString()}`,
      withRailApiVersion({ method: "GET" }),
    );
    const parsed = parseRailClientJson<{
      board?: SocialBoardView | null;
      queue?: SocialQueuePage;
    }>(await response.json());
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    const nextQueue = parsed.data.board?.queue ?? parsed.data.queue;
    if (!nextQueue) {
      setError(copy.failed);
      return;
    }
    setQueueMeta(nextQueue);
    setRows(nextQueue.items);
    baselineRef.current = new Map(nextQueue.items.map((item) => [item.id, rowFingerprint(item)]));
  }

  const totalPages = Math.max(1, Math.ceil(queueMeta.total / queueMeta.pageSize) || 1);
  const packPending = pendingKey === "pack";
  const replyPending = pendingKey === "reply";
  const anyPending = pendingKey != null;
  const unsaved = hasUnsavedChanges();

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {connections.map((card) => (
          <Card key={card.id} eyebrow={card.label} title={connectionTitle(card.state)} dense>
            <p className="text-sm text-[var(--muted)]">{card.detail}</p>
          </Card>
        ))}
      </div>
      <Card eyebrow={copy.autonomyEyebrow} title={copy.autonomyTitle} dense>
        <p className="text-sm font-semibold">
          {autonomy.enabled ? copy.autonomyOn : copy.autonomyOff}
        </p>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {copy.autonomyCount(autonomy.publishedToday, autonomy.dailyLimit)}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          {copy.autonomyHourly(autonomy.platformHourlyLimit)}
        </p>
        <p className="mt-2 text-xs text-[var(--muted)]">{copy.autonomyHint}</p>
      </Card>
      {unavailable ? <p className="text-sm text-[var(--muted)]">{copy.unavailable}</p> : null}
      <Card eyebrow={copy.eyebrow} title={copy.generateTitle}>
        <p className="text-sm text-[var(--muted)]">{copy.generateBody}</p>
        <label className="mt-4 block text-sm">
          {copy.module}
          <select
            className={INPUT_SURFACE_CLASS}
            value={packModule}
            disabled={packPending}
            onChange={(event) => setPackModule(event.target.value as SocialModule)}
          >
            {SOCIAL_MODULES.map((id) => (
              <option key={id} value={id}>
                {SOCIAL_MODULE_LABELS[id]}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-3">
          <Button
            type="button"
            size="sm"
            disabled={packPending}
            onClick={() =>
              void run("pack", async () => {
                const parsed = await postJson(ADMIN_SOCIAL_PATH, "POST", { module: packModule });
                if (!parsed.ok) {
                  setError(parsed.error);
                  return;
                }
                setNotice(typeof parsed.data.note === "string" ? parsed.data.note : copy.saved);
                safeRefresh();
              })
            }
          >
            {packPending ? copy.pending : copy.generate}
          </Button>
        </div>
      </Card>
      {error ? (
        <p className="mx-1 text-sm text-[var(--rose)]" role="alert" aria-live="assertive">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="mx-1 text-sm text-[var(--muted)]" role="status" aria-live="polite">
          {notice}
        </p>
      ) : null}
      <Card eyebrow={copy.queueEyebrow} title={copy.queueTitle}>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            {copy.filterStatus}
            <select
              className={INPUT_SURFACE_CLASS}
              value={statusFilter}
              disabled={anyPending}
              onChange={(event) => setStatusFilter(event.target.value as SocialPostStatus | "ALL")}
            >
              <option value="ALL">{copy.filterAll}</option>
              {SOCIAL_POST_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {copy.status[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            {copy.filterPlatform}
            <select
              className={INPUT_SURFACE_CLASS}
              value={platformFilter}
              disabled={anyPending}
              onChange={(event) => setPlatformFilter(event.target.value as SocialPlatform | "ALL")}
            >
              <option value="ALL">{copy.filterAll}</option>
              {SOCIAL_PLATFORMS.map((platform) => (
                <option key={platform} value={platform}>
                  {SOCIAL_PLATFORM_LABELS[platform]}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={anyPending}
            onClick={() =>
              void run("filter", async () => {
                if (hasUnsavedChanges() && !window.confirm(copy.unsavedWarn)) {
                  return;
                }
                await loadQueuePage(1, statusFilter, platformFilter);
              })
            }
          >
            {copy.filterApply}
          </Button>
          {unsaved ? (
            <Button type="button" size="sm" variant="ghost" disabled={anyPending} onClick={discardEdits}>
              {copy.discard}
            </Button>
          ) : null}
        </div>
        {rows.length === 0 ? <p className="text-sm text-[var(--muted)]">{copy.queueEmpty}</p> : null}
        <div className="space-y-6">
          {rows.map((row) => (
            <DraftRow
              key={row.id}
              row={row}
              pending={pendingKey === `row:${row.id}`}
              onChange={(next) => setRows((current) => current.map((item) => (item.id === next.id ? next : item)))}
              onRun={(task) => run(`row:${row.id}`, task)}
              onError={setError}
              onNotice={setNotice}
              refresh={safeRefresh}
              onRemoveLocal={(id) => {
                setRows((current) => current.filter((item) => item.id !== id));
                setQueueMeta((current) => ({ ...current, total: Math.max(0, current.total - 1) }));
                baselineRef.current.delete(id);
              }}
            />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="text-xs text-[var(--muted)]">
            {copy.pageLabel(queueMeta.page, totalPages, queueMeta.total)}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={anyPending || queueMeta.page <= 1}
            onClick={() =>
              void run("page", async () => {
                if (hasUnsavedChanges() && !window.confirm(copy.unsavedWarn)) {
                  return;
                }
                await loadQueuePage(queueMeta.page - 1);
              })
            }
          >
            {copy.pagePrev}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={anyPending || queueMeta.page >= totalPages}
            onClick={() =>
              void run("page", async () => {
                if (hasUnsavedChanges() && !window.confirm(copy.unsavedWarn)) {
                  return;
                }
                await loadQueuePage(queueMeta.page + 1);
              })
            }
          >
            {copy.pageNext}
          </Button>
        </div>
      </Card>
      <Card eyebrow={copy.inboxEyebrow} title={copy.inboxTitle}>
        <p className="text-sm text-[var(--muted)]">{copy.inboxBody}</p>
        {inbox.length === 0 ? <p className="mt-3 text-sm text-[var(--muted)]">{copy.inboxEmpty}</p> : null}
        <div className="mt-4 space-y-6">
          {inbox.map((row) => (
            <InboundRow
              key={row.id}
              row={row}
              pending={pendingKey === `inbound:${row.id}`}
              onChange={(next) =>
                setInbox((current) => current.map((item) => (item.id === next.id ? next : item)))
              }
              onRun={(task) => run(`inbound:${row.id}`, task)}
              onError={setError}
              onNotice={setNotice}
              refresh={safeRefresh}
            />
          ))}
        </div>
      </Card>
      <Card eyebrow={copy.replyEyebrow} title={copy.replyTitle}>
        <p className="text-sm text-[var(--muted)]">{copy.replyBody}</p>
        <label className="mt-4 block text-sm">
          {copy.module}
          <select
            className={INPUT_SURFACE_CLASS}
            value={replyModule}
            disabled={replyPending}
            onChange={(event) => setReplyModule(event.target.value as SocialModule)}
          >
            {SOCIAL_MODULES.map((id) => (
              <option key={id} value={id}>
                {SOCIAL_MODULE_LABELS[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="mt-3 block text-sm">
          {copy.inbound}
          <textarea
            className={`${INPUT_SURFACE_CLASS} min-h-28`}
            value={inbound}
            disabled={replyPending}
            onChange={(event) => setInbound(event.target.value)}
          />
        </label>
        <div className="mt-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={replyPending}
            onClick={() =>
              void run("reply", async () => {
                const parsed = await postJson(ADMIN_SOCIAL_REPLY_PATH, "POST", {
                  inbound,
                  module: replyModule,
                });
                if (!parsed.ok) {
                  setError(parsed.error);
                  return;
                }
                setReply(typeof parsed.data.draft === "string" ? parsed.data.draft : "");
                if (typeof parsed.data.module === "string" && parsed.data.module in SOCIAL_MODULE_LABELS) {
                  setReplyModule(parsed.data.module as SocialModule);
                  setNotice(
                    copy.replyModuleNote(
                      SOCIAL_MODULE_LABELS[parsed.data.module as SocialModule],
                    ),
                  );
                } else {
                  setNotice(typeof parsed.data.note === "string" ? parsed.data.note : copy.saved);
                }
              })
            }
          >
            {replyPending ? copy.pending : copy.reply}
          </Button>
        </div>
        {reply ? (
          <textarea className={`${INPUT_SURFACE_CLASS} mt-3 min-h-32`} readOnly value={reply} />
        ) : null}
      </Card>
    </div>
  );
}

function InboundRow({
  row,
  pending,
  onChange,
  onRun,
  onError,
  onNotice,
  refresh,
}: {
  row: SocialInboundView;
  pending: boolean;
  onChange: (row: SocialInboundView) => void;
  onRun: (task: () => Promise<void>) => Promise<void>;
  onError: (value: string | null) => void;
  onNotice: (value: string | null) => void;
  refresh: () => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);
  const [module, setModule] = useState<SocialModule>(row.replyModule ?? "AI_TEZGAH");
  // Sunucu modülü değişince yerel seçim bayat kalmasın (taslak üretimi modülü yazar).
  useEffect(() => {
    if (row.replyModule) {
      setModule(row.replyModule);
    }
  }, [row.replyModule]);
  const locked = row.status === "SENT";
  const sending = row.status === "SENDING";
  const platformLabel = SOCIAL_PLATFORM_LABELS[row.platform];
  const canSend =
    !locked &&
    !sending &&
    row.replyDraft.trim().length >= 2 &&
    (row.status === "DRAFT" || row.status === "FAILED");

  function reportRowError(message: string) {
    setRowError(message);
    onError(null);
  }

  return (
    <article
      className="space-y-2 border-t border-[var(--border)] pt-4"
      data-social-inbound={row.id}
    >
      <p className="text-sm font-semibold">
        {platformLabel} · {copy.inboundStatus[row.status]}
        {row.authorHandle ? ` · ${copy.inboxAuthor}: ${row.authorHandle}` : ""}
      </p>
      <p className="text-sm whitespace-pre-wrap">{row.text}</p>
      {row.lastError ? (
        <p className="text-sm text-[var(--rose)]" role="alert">
          {row.lastError}
        </p>
      ) : null}
      {rowError ? (
        <p
          className="text-sm text-[var(--rose)]"
          role="alert"
          aria-live="assertive"
          id={`social-inbound-error-${row.id}`}
        >
          {rowError}
        </p>
      ) : null}
      {row.replyExternalId ? (
        <p className="text-xs text-[var(--muted)]">
          {copy.externalId}: {row.replyExternalId}
        </p>
      ) : null}
      <label className="block text-sm">
        {copy.module}
        <select
          className={INPUT_SURFACE_CLASS}
          value={module}
          disabled={pending || locked}
          onChange={(event) => setModule(event.target.value as SocialModule)}
        >
          {SOCIAL_MODULES.map((id) => (
            <option key={id} value={id}>
              {SOCIAL_MODULE_LABELS[id]}
            </option>
          ))}
        </select>
      </label>
      <textarea
        className={`${INPUT_SURFACE_CLASS} min-h-28`}
        value={row.replyDraft}
        disabled={pending || locked || sending}
        placeholder={copy.inboxDraft}
        onChange={(event) => onChange({ ...row, replyDraft: event.target.value })}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending || locked || sending}
          onClick={() =>
            void onRun(async () => {
              setRowError(null);
              const parsed = await postJson(ADMIN_SOCIAL_INBOUND_PATH, "POST", {
                id: row.id,
                action: "draft",
                module,
              });
              if (!parsed.ok) {
                reportRowError(parsed.error);
                return;
              }
              setModule((parsed.data.item as SocialInboundView | undefined)?.replyModule ?? module);
              onNotice(typeof parsed.data.note === "string" ? parsed.data.note : copy.saved);
              refresh();
            })
          }
        >
          {copy.inboxDraft}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={pending || !canSend}
          onClick={() => setConfirmOpen(true)}
        >
          {sending ? copy.inboxSending : copy.inboxSend}
        </Button>
      </div>
      <AdminConfirmDialog
        open={confirmOpen}
        eyebrow={copy.inboxEyebrow}
        title={copy.inboxConfirmTitle}
        body={copy.inboxConfirmBody(platformLabel, publishPreview(row.replyDraft))}
        confirmLabel={copy.inboxConfirmConfirm}
        cancelLabel={copy.inboxConfirmCancel}
        closeLabel={copy.inboxConfirmClose}
        pendingLabel={copy.pending}
        pending={pending}
        onConfirm={() =>
          void onRun(async () => {
            setRowError(null);
            const parsed = await postJson(ADMIN_SOCIAL_INBOUND_PATH, "POST", {
              id: row.id,
              action: "send",
              module,
              draft: row.replyDraft,
            });
            if (!parsed.ok) {
              reportRowError(parsed.error);
              setConfirmOpen(false);
              refresh();
              return;
            }
            if (parsed.data.sent !== true) {
              const reason = typeof parsed.data.reason === "string" ? parsed.data.reason : copy.failed;
              reportRowError(reason);
              setConfirmOpen(false);
              refresh();
              return;
            }
            onNotice(copy.inboxSent);
            setConfirmOpen(false);
            refresh();
          })
        }
        onClose={() => {
          if (!pending) {
            setConfirmOpen(false);
          }
        }}
      />
    </article>
  );
}

function DraftRow({
  row,
  pending,
  onChange,
  onRun,
  onError,
  onNotice,
  refresh,
  onRemoveLocal,
}: {
  row: SocialQueueItemView;
  pending: boolean;
  onChange: (row: SocialQueueItemView) => void;
  onRun: (task: () => Promise<void>) => Promise<void>;
  onError: (value: string | null) => void;
  onNotice: (value: string | null) => void;
  refresh: () => void;
  onRemoveLocal: (id: string) => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);
  const [scheduleLocal, setScheduleLocal] = useState(toLocalInputValue(row.scheduledAt));
  useEffect(() => {
    setScheduleLocal(toLocalInputValue(row.scheduledAt));
  }, [row.scheduledAt]);

  const payload = {
    id: row.id,
    title: row.title,
    body: row.body,
    imageUrl: row.imageUrl ?? "",
    imagePrompt: row.imagePrompt,
    targetUrl: row.targetUrl,
  };
  const locked = row.status === "PUBLISHED" || row.status === "PUBLISHING" || row.status === "ARCHIVED";
  const platformLabel = SOCIAL_PLATFORM_LABELS[row.platform];
  const published = row.status === "PUBLISHED" || row.status === "PARTIAL";
  // Canlıya gitmiş satır silinmez; iz kalır. Arşiv de kapalıdır (tavan sayacı korunur).
  const canDelete = !published && row.status !== "PUBLISHING";
  const canArchive = !published && row.status !== "PUBLISHING";
  const scheduleInvalid = scheduleLocal
    ? !Number.isFinite(new Date(scheduleLocal).getTime()) ||
      new Date(scheduleLocal).getTime() <= Date.now()
    : true;

  function reportRowError(message: string) {
    setRowError(message);
    onError(null);
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        document.getElementById(`social-row-error-${row.id}`)?.scrollIntoView({
          block: "center",
          behavior: "smooth",
        });
      }, 0);
    }
  }

  async function publishNow() {
    setRowError(null);
    const parsed = await postJson(ADMIN_SOCIAL_PUBLISH_PATH, "POST", payload);
    if (!parsed.ok) {
      reportRowError(parsed.error);
      setConfirmOpen(false);
      return;
    }
    if (parsed.data.status === "PARTIAL") {
      const reason = typeof parsed.data.reason === "string" ? parsed.data.reason : copy.partialPublished;
      reportRowError(reason);
      onNotice(copy.partialPublished);
      setConfirmOpen(false);
      refresh();
      return;
    }
    if (parsed.data.published !== true) {
      const reason = typeof parsed.data.reason === "string" ? parsed.data.reason : copy.failed;
      reportRowError(reason);
      setConfirmOpen(false);
      refresh();
      return;
    }
    onNotice(copy.published);
    setConfirmOpen(false);
    refresh();
  }

  return (
    <article className="space-y-2 border-t border-[var(--border)] pt-4" data-social-row={row.id}>
      <p className="text-sm font-semibold">
        {platformLabel} · {SOCIAL_MODULE_LABELS[row.module]} · {copy.status[row.status]}
      </p>
      {row.lastError ? (
        <p className="text-sm text-[var(--rose)]" role="alert">
          {row.lastError}
        </p>
      ) : null}
      {rowError ? (
        <p
          className="text-sm text-[var(--rose)]"
          role="alert"
          aria-live="assertive"
          id={`social-row-error-${row.id}`}
        >
          {rowError}
        </p>
      ) : null}
      {row.externalPostId ? (
        <p className="text-xs text-[var(--muted)]">
          {copy.externalId}: {row.externalPostId}
        </p>
      ) : null}
      {row.scheduledAt ? (
        <p className="text-xs text-[var(--muted)]">
          {copy.scheduleAt}: {new Date(row.scheduledAt).toLocaleString("tr-TR")}
          {row.autoApproved ? ` · ${copy.schedulePending}` : ""}
        </p>
      ) : null}
      {row.nextRetryAt ? (
        <p className="text-xs text-[var(--muted)]">{copy.nextRetry(row.nextRetryAt)}</p>
      ) : null}
      {row.attempts > 0 ? (
        <p className="text-xs text-[var(--muted)]">{copy.attemptsLabel(row.attempts)}</p>
      ) : null}
      <input
        className={INPUT_SURFACE_CLASS}
        value={row.title}
        disabled={pending || locked}
        onChange={(event) => onChange({ ...row, title: event.target.value })}
      />
      <textarea
        className={`${INPUT_SURFACE_CLASS} min-h-32`}
        value={row.body}
        disabled={pending || locked}
        onChange={(event) => onChange({ ...row, body: event.target.value })}
      />
      <input
        className={INPUT_SURFACE_CLASS}
        value={row.imageUrl ?? ""}
        placeholder={copy.imageUrl}
        disabled={pending || locked}
        onChange={(event) => onChange({ ...row, imageUrl: event.target.value || null })}
      />
      <label className="block text-sm">
        {copy.imagePrompt}
        <input
          className={INPUT_SURFACE_CLASS}
          value={row.imagePrompt}
          placeholder={copy.imagePrompt}
          disabled={pending || locked}
          onChange={(event) => onChange({ ...row, imagePrompt: event.target.value })}
        />
      </label>
      {row.platform === "INSTAGRAM" && !row.imageUrl ? (
        <p className="text-xs text-[var(--muted)]">{copy.imagePromptHint}</p>
      ) : null}
      <input
        className={INPUT_SURFACE_CLASS}
        value={row.targetUrl}
        disabled={pending || locked}
        onChange={(event) => onChange({ ...row, targetUrl: event.target.value })}
      />
      <label className="block text-sm">
        {copy.scheduleAt}
        <input
          type="datetime-local"
          className={INPUT_SURFACE_CLASS}
          value={scheduleLocal}
          disabled={pending || locked}
          aria-invalid={scheduleLocal.length > 0 && scheduleInvalid}
          onChange={(event) => setScheduleLocal(event.target.value)}
        />
      </label>
      {scheduleLocal && scheduleInvalid ? (
        <p className="text-xs text-[var(--rose)]" role="alert">
          {copy.scheduleFuture}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending || locked}
          onClick={() =>
            void onRun(async () => {
              setRowError(null);
              const parsed = await postJson(ADMIN_SOCIAL_PATH, "PATCH", payload);
              if (!parsed.ok) {
                reportRowError(parsed.error);
                return;
              }
              onNotice(copy.saved);
              refresh();
            })
          }
        >
          {copy.save}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending || locked || scheduleInvalid}
          onClick={() =>
            void onRun(async () => {
              setRowError(null);
              const scheduledAt = new Date(scheduleLocal).toISOString();
              const parsed = await postJson(ADMIN_SOCIAL_PATH, "PATCH", {
                id: row.id,
                scheduledAt,
              });
              if (!parsed.ok) {
                reportRowError(parsed.error);
                return;
              }
              onNotice(copy.scheduled);
              refresh();
            })
          }
        >
          {copy.schedule}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={pending || locked}
          onClick={() => setConfirmOpen(true)}
        >
          {copy.publish}
        </Button>
        {canArchive ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              void onRun(async () => {
                setRowError(null);
                const parsed = await postJson(ADMIN_SOCIAL_PATH, "DELETE", { id: row.id, mode: "archive" });
                if (!parsed.ok) {
                  reportRowError(parsed.error);
                  return;
                }
                onNotice(copy.archived);
                onRemoveLocal(row.id);
              })
            }
          >
            {copy.archive}
          </Button>
        ) : null}
        {canDelete ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              void onRun(async () => {
                setRowError(null);
                const parsed = await postJson(ADMIN_SOCIAL_PATH, "DELETE", { id: row.id, mode: "delete" });
                if (!parsed.ok) {
                  reportRowError(parsed.error);
                  return;
                }
                onNotice(copy.removed);
                onRemoveLocal(row.id);
              })
            }
          >
            {copy.remove}
          </Button>
        ) : null}
      </div>
      <AdminConfirmDialog
        open={confirmOpen}
        eyebrow={copy.eyebrow}
        title={copy.confirmPublishTitle}
        body={copy.confirmPublishBody(platformLabel, publishPreview(row.body))}
        confirmLabel={copy.confirmPublishConfirm}
        cancelLabel={copy.confirmPublishCancel}
        closeLabel={copy.confirmPublishClose}
        pendingLabel={copy.pending}
        pending={pending}
        onConfirm={() =>
          void onRun(async () => {
            await publishNow();
          })
        }
        onClose={() => {
          if (!pending) {
            setConfirmOpen(false);
          }
        }}
      >
        <p className="text-xs text-[var(--muted)]">
          {SOCIAL_MODULE_LABELS[row.module]} · {row.targetUrl}
        </p>
      </AdminConfirmDialog>
    </article>
  );
}
