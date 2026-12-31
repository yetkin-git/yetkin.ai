"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminConfirmDialog } from "@/components/kernel/admin-confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import { ADMIN_SEN } from "@/lib/copy/sen-voice/admin";
import {
  SOCIAL_MODULE_LABELS,
  SOCIAL_MODULES,
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_STATUSES,
  socialExternalPostUrl,
  type SocialBoardView,
  type SocialConnectionCard,
  type SocialModule,
  type SocialPlatform,
  type SocialPostStatus,
  type SocialQueueItemView,
  type SocialQueuePage,
  type SocialSwitchView,
} from "@/lib/kernel/admin/social-desk";
import type { SocialInboundView } from "@/lib/kernel/admin/social-inbound";
import type { SocialSpecialDayOccurrence } from "@/lib/kernel/admin/social-special-days";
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

function tokenDateLabel(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) {
    return "—";
  }
  return date.toLocaleDateString("tr-TR");
}

function TokenCountdownBadge({ card }: { card: SocialConnectionCard }) {
  if (card.daysRemaining == null) {
    return null;
  }
  const critical = card.daysRemaining <= 3;
  const warning = !critical && card.daysRemaining <= 14;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-[var(--muted)]">
        {copy.tokenCountdown(card.daysRemaining, tokenDateLabel(card.tokenExpiresAt))}
      </span>
      {critical ? (
        <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-[var(--rose)] ring-1 ring-rose-200">
          {copy.tokenCriticalBadge}
        </span>
      ) : warning ? (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
          {copy.tokenWarnBadge}
        </span>
      ) : null}
    </div>
  );
}

/** Kart kimliği → şalter yaması. Gemini kartı L1 otomatik yanıt kapısıdır. */
function channelPatch(id: SocialConnectionCard["id"], next: boolean): Record<string, boolean> {
  if (id === "linkedin") {
    return { linkedinEnabled: next };
  }
  if (id === "meta") {
    return { metaEnabled: next };
  }
  if (id === "x") {
    return { xEnabled: next };
  }
  return { geminiAutoReplyEnabled: next };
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

/**
 * Canlı şalter düğmesi. `aria-checked` taşır; tıklama geri bildirimi sunucudan
 * doğrulanmış değerle yapılır (`readSocialSwitchesFromBoard`), istemci tahmini yoktur.
 */
function SwitchToggle({
  checked,
  label,
  disabled = false,
  onToggle,
}: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onToggle(!checked)}
      className="inline-flex items-center gap-3 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold text-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--safir)] disabled:opacity-60"
    >
      <span>{checked ? copy.autonomySwitchOpen : copy.autonomySwitchClosed}</span>
      <span
        aria-hidden="true"
        className={cn(
          "relative h-7 w-12 shrink-0 overflow-hidden rounded-full",
          checked
            ? "bg-[var(--emerald)]"
            : "bg-[color-mix(in_srgb,var(--foreground)_32%,var(--surface))]",
        )}
      >
        <span
          className={cn(
            "absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm ring-1 ring-black/15",
            checked ? "right-1" : "left-1",
          )}
        />
      </span>
    </button>
  );
}

/**
 * B3 (bellek tükenmesi) — `specialDays` varsayılanı **modül sabiti** olmalı.
 *
 * Eski hâl: `specialDays: initialSpecialDays = []` parametre varsayılanıydı ve her
 * render'da yeni bir dizi üretiyordu. `useEffect(() => setSpecialDays(initialSpecialDays),
 * [initialSpecialDays])` bu yüzden her render'da tetikleniyor, `setSpecialDays([])`
 * yeni referans yazdığı için bileşen sonsuz döngüye giriyordu. Testler yalnız birkaç
 * mikro-görev beklediğinde bu döngü 4 GB yığına çıkıp `JavaScript heap out of memory`
 * ile süreci düşürüyordu (CI kırmızı).
 */
const EMPTY_SPECIAL_DAYS: SocialSpecialDayOccurrence[] = [];

export function AdminSocialDesk({
  connections,
  items,
  queue: initialQueue,
  inbound: inboundItems,
  settings: initialSettings,
  specialDays: initialSpecialDays = EMPTY_SPECIAL_DAYS,
  autonomy,
  unavailable = false,
}: {
  connections: SocialConnectionCard[];
  items: SocialQueueItemView[];
  queue?: SocialQueuePage;
  inbound: SocialInboundView[];
  settings: SocialSwitchView;
  specialDays?: SocialSpecialDayOccurrence[];
  autonomy: SocialBoardView["autonomy"];
  unavailable?: boolean;
}) {
  const router = useRouter();
  const [packModule, setPackModule] = useState<SocialModule>("AI_TEZGAH");
  const [settings, setSettings] = useState(initialSettings);
  const [specialDays, setSpecialDays] = useState(initialSpecialDays);
  const [floorDraft, setFloorDraft] = useState(String(initialSettings.autoReplyConfidenceFloor));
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

  useEffect(() => {
    setSettings(initialSettings);
    setFloorDraft(String(initialSettings.autoReplyConfidenceFloor));
  }, [initialSettings]);

  /**
   * Son yazılan dizi referansı. Çağıran satır içi dizi (`specialDays={[...]}`)
   * geçse bile senkron yalnız **referans değişince** koşar; sonsuz render döngüsü
   * imkânsız. Bkz. `EMPTY_SPECIAL_DAYS` üstündeki not (CI bellek tükenmesi).
   */
  const specialDaysSyncRef = useRef(initialSpecialDays);
  useEffect(() => {
    if (specialDaysSyncRef.current === initialSpecialDays) {
      return;
    }
    specialDaysSyncRef.current = initialSpecialDays;
    setSpecialDays(initialSpecialDays);
  }, [initialSpecialDays]);

  /**
   * Şalter yazımı. Sunucudan dönen **doğrulanmış** hâl uygulanır; istek düşerse
   * arayüz eski değerde kalır (şalter gerçekten değişmedi).
   */
  async function saveSwitch(patch: Record<string, unknown>) {
    await run("switch", async () => {
      const parsed = await postJson(ADMIN_SOCIAL_PATH, "POST", { settings: patch });
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      const saved = parsed.data.settings as SocialSwitchView | undefined;
      if (!saved || typeof saved.autopublishEnabled !== "boolean") {
        setError(copy.switchFailed);
        return;
      }
      setSettings(saved);
      setFloorDraft(String(saved.autoReplyConfidenceFloor));
      setNotice(copy.switchSaved);
      router.refresh();
    });
  }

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
  const specialDayPending = pendingKey === "special-day";
  const replyPending = pendingKey === "reply";
  const anyPending = pendingKey != null;
  const unsaved = hasUnsavedChanges();
  const activeSpecialDay = specialDays.find((day) => day.active) ?? null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {connections.map((card) => (
          <Card key={card.id} eyebrow={card.label} title={connectionTitle(card.state)} dense>
            <p className="text-sm text-[var(--muted)]">{card.detail}</p>
            <TokenCountdownBadge card={card} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <SwitchToggle
                checked={card.enabled}
                label={`${card.label} ${copy.channelSwitchTitle}`}
                disabled={anyPending || unavailable}
                onToggle={(next) => void saveSwitch(channelPatch(card.id, next))}
              />
              <span className="text-xs text-[var(--muted)]">
                {card.switchSource === "database" ? copy.switchSourceDb : copy.switchSourceEnv}
              </span>
            </div>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href="/admin/social?verify=1"
          className="inline-flex items-center rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-semibold text-[var(--foreground)] transition hover:bg-[var(--surface-strong)]"
        >
          {copy.verifyConnections}
        </a>
        <span className="text-xs text-[var(--muted)]">{copy.verifyConnectionsHint}</span>
      </div>
      <Card eyebrow={copy.autonomyEyebrow} title={copy.autonomyTitle} dense>
        <div className="flex flex-wrap items-center gap-3">
          <SwitchToggle
            checked={settings.autopublishEnabled}
            label={copy.autonomySwitch}
            disabled={anyPending || unavailable}
            onToggle={(next) => void saveSwitch({ autopublishEnabled: next })}
          />
          <p className="text-sm font-semibold">
            {settings.autopublishEnabled ? copy.autonomyOn : copy.autonomyOff}
          </p>
        </div>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {copy.autonomyCount(autonomy.publishedToday, autonomy.dailyLimit)}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          {copy.autonomyHourly(autonomy.platformHourlyLimit)}
        </p>
        <p className="mt-2 text-xs text-[var(--muted)]">{copy.autonomyHint}</p>
      </Card>
      <Card eyebrow={copy.autoReplySwitchTitle} title={copy.channelSwitchTitle} dense>
        <div className="flex flex-wrap items-center gap-3">
          <SwitchToggle
            checked={settings.geminiAutoReplyEnabled}
            label={copy.autoReplySwitchTitle}
            disabled={anyPending || unavailable}
            onToggle={(next) => void saveSwitch({ geminiAutoReplyEnabled: next })}
          />
          <span className="text-xs text-[var(--muted)]">
            {settings.source === "database" ? copy.switchSourceDb : copy.switchSourceEnv}
          </span>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">{copy.autoReplySwitchHint}</p>
        <label className="mt-3 block text-sm">
          {copy.autoReplyFloor}
          <input
            type="number"
            min={0}
            max={100}
            className={INPUT_SURFACE_CLASS}
            value={floorDraft}
            disabled={anyPending || unavailable}
            onChange={(event) => setFloorDraft(event.target.value)}
          />
        </label>
        <div className="mt-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={anyPending || unavailable || floorDraft.trim().length === 0}
            onClick={() => void saveSwitch({ autoReplyConfidenceFloor: Number(floorDraft) })}
          >
            {copy.autoReplyFloorSave}
          </Button>
        </div>
      </Card>
      <Card eyebrow={copy.specialDaysEyebrow} title={copy.specialDaysTitle} dense>
        <div className="flex flex-wrap items-center gap-3">
          <SwitchToggle
            checked={settings.specialDaysEnabled}
            label={copy.specialDaysSwitch}
            disabled={anyPending || unavailable}
            onToggle={(next) => void saveSwitch({ specialDaysEnabled: next })}
          />
          <span className="text-xs text-[var(--muted)]">
            {settings.source === "database" ? copy.switchSourceDb : copy.switchSourceEnv}
          </span>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">{copy.specialDaysHint}</p>
        {specialDays.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">{copy.specialDaysEmpty}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {specialDays.slice(0, 8).map((day) => (
              <li key={`${day.id}-${day.date}`} className="text-sm">
                <span className="font-semibold">{day.name}</span>
                <span className="text-[var(--muted)]">
                  {" · "}
                  {day.date}
                  {day.endDate !== day.date ? `–${day.endDate}` : ""}
                  {" · "}
                  {copy.specialDaysTone[day.tone]}
                </span>
                {day.active ? (
                  <span className="ml-2 text-xs font-semibold text-[var(--emerald)]">
                    {copy.specialDaysActive}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              anyPending ||
              unavailable ||
              !settings.specialDaysEnabled ||
              activeSpecialDay == null
            }
            onClick={() =>
              void run("special-day", async () => {
                const parsed = await postJson(ADMIN_SOCIAL_PATH, "POST", { specialDay: true });
                if (!parsed.ok) {
                  setError(parsed.error);
                  return;
                }
                setNotice(
                  typeof parsed.data.note === "string" ? parsed.data.note : copy.saved,
                );
                safeRefresh();
              })
            }
          >
            {specialDayPending ? copy.pending : copy.specialDaysGenerate}
          </Button>
        </div>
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
                const disabled = Array.isArray(parsed.data.disabled)
                  ? parsed.data.disabled.map((value) => String(value))
                  : [];
                const base = typeof parsed.data.note === "string" ? parsed.data.note : copy.saved;
                setNotice(
                  disabled.length > 0
                    ? `${base} ${copy.disabledChannels(disabled.join(", "))}`
                    : base,
                );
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
        {row.autoReplied ? ` · ${copy.inboxAutoBadge}` : ""}
      </p>
      {row.escalationReason ? (
        <p className="text-xs text-[var(--muted)]" data-social-escalation={row.escalationReason}>
          {copy.inboxEscalation(row.escalationReason)}
        </p>
      ) : null}
      {row.aiConfidence != null ? (
        <p className="text-xs text-[var(--muted)]">{copy.inboxConfidence(row.aiConfidence)}</p>
      ) : null}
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
        {!locked && !sending && !row.autoReplied && row.status === "NEW" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              void onRun(async () => {
                setRowError(null);
                const parsed = await postJson(ADMIN_SOCIAL_INBOUND_PATH, "POST", {
                  id: row.id,
                  action: "auto",
                  module,
                });
                if (!parsed.ok) {
                  reportRowError(parsed.error);
                  return;
                }
                const action = typeof parsed.data.action === "string" ? parsed.data.action : "";
                if (action === "auto_send" && parsed.data.sent === true) {
                  onNotice(copy.inboxAutoSent);
                } else if (action === "hold_l2") {
                  const reason = typeof parsed.data.escalationReason === "string"
                    ? parsed.data.escalationReason
                    : "";
                  onNotice(
                    reason && reason !== "none"
                      ? `${copy.inboxAutoHeld} ${copy.inboxEscalation(reason)}`
                      : copy.inboxAutoHeld,
                  );
                } else {
                  onNotice(copy.inboxAutoHeld);
                }
                refresh();
              })
            }
          >
            {copy.inboxAuto}
          </Button>
        ) : null}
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
  /**
   * `react-hooks/purity`: render sırasında `Date.now()` çağrılmaz. "Geçmiş tarih"
   * kontrolü için sunucudan gelen satır zamanı (`row.updatedAt`, yoksa mount anı)
   * sabit referans olarak tutulur; render deterministik kalır.
   */
  const [nowMs, setNowMs] = useState(0);
  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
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
  // `nowMs` 0 iken (ilk render, henüz effect koşmadı) "geçmiş" sayılmaz: saat
  // referansı yokken buton kilitlenmesin. Referans gelince gerçek kontrol yapılır.
  const scheduleInvalid = scheduleLocal
    ? !Number.isFinite(new Date(scheduleLocal).getTime()) ||
      (nowMs > 0 && new Date(scheduleLocal).getTime() <= nowMs)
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
          {copy.externalId}:{" "}
          {socialExternalPostUrl(row.platform, row.externalPostId) ? (
            <a
              className="underline decoration-dotted underline-offset-2"
              href={socialExternalPostUrl(row.platform, row.externalPostId) ?? undefined}
              target="_blank"
              rel="noreferrer"
            >
              {row.externalPostId}
            </a>
          ) : (
            row.externalPostId
          )}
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
