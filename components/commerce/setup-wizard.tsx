"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { commerceMutate, commerceRead } from "@/components/commerce/api";
import { credentialFieldErrors } from "@/lib/commerce/channel-credentials";
import { formatTryMinor } from "@/lib/commerce/storefront";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MAGAZAM_SEN } from "@/lib/copy/sen-voice/magazam";
import { SEN_VOICE } from "@/lib/copy/sen-voice";

type ChannelName = "TRENDYOL" | "HEPSIBURADA" | "AMAZON" | "N11";

type ChannelState = {
  channel: ChannelName;
  credentialConnected: boolean;
  credentialHint: string;
  channelStatus: "DISCONNECTED" | "CONNECTED" | "PAUSED" | "ERROR";
  listings: { total: number; pending: number; synced: number; failed: number };
};

type RemoteSampleOrder = { orderNumber: string; status: string | null; placedAt: string | null };
type RemoteSampleListing = {
  name: string | null;
  barcode: string | null;
  priceMinor: number | null;
  stock: number | null;
};
type RemoteSamples = {
  sampleOrders?: RemoteSampleOrder[];
  sampleListings?: RemoteSampleListing[];
};

type ScanResult = {
  channel: ChannelName;
  remote: { verified: boolean; error?: string; samples?: RemoteSamples };
  catalog: {
    productsTotal: number;
    variantsTotal: number;
    criticalStock: number;
    missingBarcode: number;
    missingPrice: number;
  };
  listings: { mapped: number; pending: number; synced: number; failed: number };
  existing: { credentialConnected: boolean; channelStatus: string };
  licensed: boolean | null;
};

const CHANNEL_LABEL: Record<ChannelName, string> = {
  TRENDYOL: "Trendyol",
  HEPSIBURADA: "Hepsiburada",
  AMAZON: "Amazon",
  N11: "N11",
};

const CHANNELS: ChannelName[] = ["TRENDYOL", "HEPSIBURADA", "AMAZON", "N11"];

const EMPTY_FIELDS: Record<ChannelName, Record<string, string>> = {
  TRENDYOL: { supplierId: "", apiKey: "", apiSecret: "" },
  HEPSIBURADA: { supplierId: "", apiKey: "", apiSecret: "" },
  AMAZON: { sellerId: "", clientId: "", clientSecret: "", refreshToken: "" },
  N11: { appKey: "", appSecret: "", storeId: "" },
};

function fieldsPayload(channel: ChannelName, fields: Record<string, string>) {
  if (channel === "N11") {
    return { appKey: fields.appKey, appSecret: fields.appSecret, storeId: fields.storeId };
  }
  if (channel === "AMAZON") {
    return {
      sellerId: fields.sellerId,
      clientId: fields.clientId,
      clientSecret: fields.clientSecret,
      refreshToken: fields.refreshToken,
    };
  }
  return { supplierId: fields.supplierId, apiKey: fields.apiKey, apiSecret: fields.apiSecret };
}

function statusLabel(status: ChannelState["channelStatus"], copy: typeof MAGAZAM_SEN.setup): string {
  if (status === "CONNECTED") return copy.statusConnected;
  if (status === "PAUSED") return copy.statusPaused;
  if (status === "ERROR") return copy.statusError;
  return copy.statusDisconnected;
}

function statusBadgeClass(status: ChannelState["channelStatus"]): string {
  if (status === "CONNECTED") return "bg-[var(--emerald)]/15 text-[var(--emerald)]";
  if (status === "PAUSED") return "bg-[var(--amber,#b45309)]/15 text-[#b45309]";
  return "bg-[var(--surface-muted)] text-[var(--muted)]";
}

export function SetupWizard({ storeId }: { storeId: string }) {
  const copy = MAGAZAM_SEN.setup;
  const [channel, setChannel] = useState<ChannelName>("TRENDYOL");
  const [fields, setFields] = useState<Record<ChannelName, Record<string, string>>>(EMPTY_FIELDS);
  const [status, setStatus] = useState<ChannelState[]>([]);
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState<"" | "scan" | "activate" | "status">("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{
    kind: "error" | "notice";
    at: "form" | "activate";
    text: string;
  } | null>(null);

  const endpoint = `/api/commerce/stores/${storeId}/setup`;

  const loadStatus = useCallback(async () => {
    const result = await commerceRead<{ channels: ChannelState[] }>(endpoint);
    if (result.ok) {
      setStatus(result.data.channels ?? []);
    }
  }, [endpoint]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  function setField(name: string, value: string) {
    setFields((prev) => ({ ...prev, [channel]: { ...prev[channel], [name]: value } }));
    setFieldErrors((prev) => {
      if (!(name in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  function validateCredentials(): boolean {
    const errors = credentialFieldErrors(channel, fieldsPayload(channel, fields[channel]));
    const map: Record<string, string> = {};
    for (const entry of errors) {
      map[entry.field] = entry.error;
    }
    setFieldErrors(map);
    return errors.length === 0;
  }

  async function runScan() {
    setBanner(null);
    setFieldErrors({});
    if (!validateCredentials()) {
      return;
    }
    setBusy("scan");
    setScan(null);
    const result = await commerceMutate<ScanResult>(endpoint, "POST", {
      action: "scan",
      channel,
      credentials: fieldsPayload(channel, fields[channel]),
    });
    setBusy("");
    if (!result.ok) {
      setBanner({ kind: "error", at: "form", text: result.error });
      return;
    }
    setScan(result.data);
  }

  async function runActivate() {
    setBanner(null);
    setFieldErrors({});
    if (!validateCredentials()) {
      return;
    }
    if (!window.confirm(copy.activateConfirm)) {
      return;
    }
    setBusy("activate");
    const result = await commerceMutate<{ message?: string }>(endpoint, "POST", {
      action: "activate",
      channel,
      credentials: fieldsPayload(channel, fields[channel]),
      confirm: true,
    });
    setBusy("");
    if (!result.ok) {
      setBanner({ kind: "error", at: "activate", text: result.error });
      return;
    }
    setBanner({ kind: "notice", at: "activate", text: result.data.message ?? copy.activated });
    setScan(null);
    setFields((prev) => ({ ...prev, [channel]: EMPTY_FIELDS[channel] }));
    await loadStatus();
  }

  async function runPauseResume(target: ChannelName, action: "pause" | "resume") {
    setBusy("status");
    setBanner(null);
    const result = await commerceMutate<{ message?: string }>(endpoint, "POST", {
      action,
      channel: target,
    });
    setBusy("");
    if (!result.ok) {
      setBanner({ kind: "error", at: "form", text: result.error });
      return;
    }
    setBanner({ kind: "notice", at: "form", text: result.data.message ?? "" });
    await loadStatus();
  }

  const current = fields[channel];
  const fv = (name: string) => current[name] ?? "";
  const channelStatus = status.find((row) => row.channel === channel);

  return (
    <div className="grid gap-6">
      <Card eyebrow={copy.stepChannel} title={CHANNEL_LABEL[channel]} dense>
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={copy.channelLabel}>
            {CHANNELS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setChannel(name);
                  setScan(null);
                  setBanner(null);
                  setFieldErrors({});
                }}
                className={
                  channel === name
                    ? "rounded-full bg-[var(--safir)] px-3 py-1.5 text-sm font-semibold text-white"
                    : "rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-sm font-medium text-[var(--foreground)]"
                }
                aria-pressed={channel === name}
              >
                {CHANNEL_LABEL[name]}
              </button>
            ))}
          </div>
          <p className="rounded-xl border border-[var(--safir)]/25 bg-[var(--safir-soft)] px-3 py-2 text-sm text-[var(--safir-deep)]">
            {copy.safetyNote}
          </p>
          {channel === "N11" ? (
            <>
              <Field label={copy.appKey} value={fv("appKey")} onChange={(v) => setField("appKey", v)} type="password" error={fieldErrors.appKey} />
              <Field label={copy.appSecret} value={fv("appSecret")} onChange={(v) => setField("appSecret", v)} type="password" error={fieldErrors.appSecret} />
              <Field label={copy.n11StoreId} value={fv("storeId")} onChange={(v) => setField("storeId", v)} optional error={fieldErrors.storeId} />
            </>
          ) : channel === "AMAZON" ? (
            <>
              <Field label={copy.sellerId} value={fv("sellerId")} onChange={(v) => setField("sellerId", v)} error={fieldErrors.sellerId} />
              <Field label={copy.clientId} value={fv("clientId")} onChange={(v) => setField("clientId", v)} error={fieldErrors.clientId} />
              <Field label={copy.clientSecret} value={fv("clientSecret")} onChange={(v) => setField("clientSecret", v)} type="password" error={fieldErrors.clientSecret} />
              <Field label={copy.refreshToken} value={fv("refreshToken")} onChange={(v) => setField("refreshToken", v)} type="password" error={fieldErrors.refreshToken} />
            </>
          ) : (
            <>
              <Field label={copy.supplierId} value={fv("supplierId")} onChange={(v) => setField("supplierId", v)} error={fieldErrors.supplierId} />
              <Field label={copy.apiKey} value={fv("apiKey")} onChange={(v) => setField("apiKey", v)} type="password" error={fieldErrors.apiKey} />
              <Field label={copy.apiSecret} value={fv("apiSecret")} onChange={(v) => setField("apiSecret", v)} type="password" error={fieldErrors.apiSecret} />
            </>
          )}
          {channelStatus?.credentialConnected ? (
            <p className="text-xs text-[var(--muted)]">
              Kayıtlı kimlik var (son 4 hane: {channelStatus.credentialHint || "••••"}). Yeni bilgi girersen üzerine yazılır.
            </p>
          ) : null}
          <div>
            <Button onClick={() => void runScan()} disabled={busy !== ""}>
              {busy === "scan" ? copy.scanning : copy.scanCta}
            </Button>
          </div>
          <Banner banner={banner} at="form" />
        </div>
      </Card>

      {scan ? (
        <Card eyebrow={copy.stepScan} title={`${CHANNEL_LABEL[scan.channel]} — ${copy.dryRunBadge}`} dense>
          <div className="grid gap-4">
            <p
              className={
                scan.remote.verified
                  ? "rounded-xl bg-[var(--emerald)]/10 px-3 py-2 text-sm font-medium text-[var(--emerald)]"
                  : "rounded-xl bg-[var(--rose-soft)] px-3 py-2 text-sm font-medium text-[var(--rose)]"
              }
            >
              {scan.remote.verified ? copy.scanVerified : `${copy.scanFailed} ${scan.remote.error ?? ""}`}
            </p>
            {scan.remote.verified && scan.remote.samples ? (
              <div>
                <h3 className="mb-2 text-sm font-semibold">{copy.liveDataTitle}</h3>
                <div className="grid gap-3">
                  {scan.remote.samples.sampleOrders && scan.remote.samples.sampleOrders.length > 0 ? (
                    <div>
                      <p className="mb-1 text-xs font-semibold text-[var(--muted)]">{copy.sampleOrdersTitle}</p>
                      <ul className="grid gap-1">
                        {scan.remote.samples.sampleOrders.map((order) => (
                          <li
                            key={order.orderNumber}
                            className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                          >
                            <span className="font-semibold">{order.orderNumber}</span>
                            {order.status ? <span className="text-xs text-[var(--muted)]">{order.status}</span> : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {scan.remote.samples.sampleListings && scan.remote.samples.sampleListings.length > 0 ? (
                    <div>
                      <p className="mb-1 text-xs font-semibold text-[var(--muted)]">{copy.sampleListingsTitle}</p>
                      <ul className="grid gap-1">
                        {scan.remote.samples.sampleListings.map((listing, index) => (
                          <li
                            key={`${listing.barcode ?? "row"}-${index}`}
                            className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                          >
                            <span className="font-semibold">{listing.name ?? listing.barcode ?? "—"}</span>
                            {listing.barcode ? (
                              <span className="text-xs text-[var(--muted)]">{copy.listingBarcode}: {listing.barcode}</span>
                            ) : null}
                            {listing.priceMinor != null ? (
                              <span className="text-xs text-[var(--muted)]">{formatTryMinor(listing.priceMinor)}</span>
                            ) : null}
                            {listing.stock != null ? (
                              <span className="text-xs text-[var(--muted)]">{copy.listingStock}: {listing.stock}</span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            <div>
              <h3 className="mb-2 text-sm font-semibold">{copy.catalogTitle}</h3>
              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                <Stat label={copy.products} value={scan.catalog.productsTotal} />
                <Stat label={copy.variants} value={scan.catalog.variantsTotal} />
                <Stat label={copy.criticalStock} value={scan.catalog.criticalStock} warn={scan.catalog.criticalStock > 0} />
                <Stat label={copy.missingBarcode} value={scan.catalog.missingBarcode} warn={scan.catalog.missingBarcode > 0} />
                <Stat label={copy.missingPrice} value={scan.catalog.missingPrice} warn={scan.catalog.missingPrice > 0} />
              </dl>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">{copy.listingsTitle}</h3>
              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <Stat label={copy.mapped} value={scan.listings.mapped} />
                <Stat label={copy.pending} value={scan.listings.pending} />
                <Stat label={copy.synced} value={scan.listings.synced} />
                <Stat label={copy.failed} value={scan.listings.failed} warn={scan.listings.failed > 0} />
              </dl>
              {scan.listings.mapped === 0 ? (
                <p className="mt-2 text-xs text-[var(--muted)]">
                  Bu kanalda henüz eşleşen ilan yok; aktivasyon sonrası Kanallar ekranından eşleme yapılır.
                </p>
              ) : null}
            </div>
            {scan.licensed === false ? (
              <p className="rounded-xl border border-[var(--amber,#b45309)]/40 bg-[var(--amber,#b45309)]/10 px-3 py-2 text-sm">
                {copy.licenseWarn}{" "}
                <Link href={`/magazam/${storeId}/lisans`} className="font-semibold underline">
                  {MAGAZAM_SEN.licenseGo}
                </Link>
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="success"
                onClick={() => void runActivate()}
                disabled={busy !== "" || !scan.remote.verified}
              >
                {busy === "activate" ? copy.activating : copy.activateCta}
              </Button>
              <Button variant="ghost" onClick={() => void runScan()} disabled={busy !== ""}>
                {copy.scanCta}
              </Button>
            </div>
            <Banner banner={banner} at="activate" />
          </div>
        </Card>
      ) : null}

      <Card eyebrow={copy.connectedTitle} title="" dense>
        {status.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">{SEN_VOICE.magazam.network}</p>
        ) : (
          <ul className="grid gap-2">
            {status.map((row) => (
              <li
                key={row.channel}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
              >
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-semibold">{CHANNEL_LABEL[row.channel]}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${statusBadgeClass(row.channelStatus)}`}>
                    {statusLabel(row.channelStatus, copy)}
                  </span>
                  {row.credentialConnected ? (
                    <span className="text-xs text-[var(--muted)]">••{row.credentialHint}</span>
                  ) : null}
                  <span className="text-xs text-[var(--muted)]">
                    {row.listings.total} ilan · {row.listings.pending} bekliyor
                  </span>
                </div>
                {row.channelStatus === "CONNECTED" || row.channelStatus === "PAUSED" ? (
                  <Button
                    variant={row.channelStatus === "CONNECTED" ? "danger" : "primary"}
                    size="sm"
                    disabled={busy !== ""}
                    onClick={() =>
                      void runPauseResume(row.channel, row.channelStatus === "CONNECTED" ? "pause" : "resume")
                    }
                  >
                    {row.channelStatus === "CONNECTED" ? copy.pause : copy.resume}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => void loadStatus()} disabled={busy !== ""}>
            {copy.reload}
          </Button>
        </div>
      </Card>

      <Card dense>
        <p className="text-sm font-semibold">{copy.supportCta}</p>
        <p className="mt-1 text-sm text-[var(--muted)]">{copy.supportBody}</p>
        <div className="mt-3">
          <Link
            href="/iletisim"
            className="inline-flex items-center justify-center rounded-xl border border-[var(--safir)] bg-[var(--safir-soft)] px-4 py-2 text-sm font-semibold text-[var(--safir-deep)] hover:bg-[var(--safir)] hover:text-white"
          >
            {copy.supportCta}
          </Link>
        </div>
      </Card>

    </div>
  );
}

function Banner({
  banner,
  at,
}: {
  banner: { kind: "error" | "notice"; at: "form" | "activate"; text: string } | null;
  at: "form" | "activate";
}) {
  if (!banner || banner.at !== at) {
    return null;
  }
  return (
    <p
      role={banner.kind === "error" ? "alert" : "status"}
      className={`text-sm font-medium ${
        banner.kind === "error" ? "text-[var(--rose)]" : "text-[var(--emerald)]"
      }`}
    >
      {banner.text}
    </p>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  optional = false,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  optional?: boolean;
  error?: string;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-[var(--foreground)]">
        {label}
        {optional ? <span className="ml-1 text-xs text-[var(--muted)]">(opsiyonel)</span> : null}
      </span>
      <Input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
      />
      {error ? <span className="text-xs font-medium text-[var(--rose)]">{error}</span> : null}
    </label>
  );
}

function Stat({ label, value, warn = false }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className={`text-lg font-semibold ${warn ? "text-[var(--rose)]" : "text-[var(--foreground)]"}`}>{value}</dd>
    </div>
  );
}
