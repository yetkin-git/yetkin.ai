"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { JsRequiredFormNotice } from "@/components/ui/js-required-form-notice";
import { useJsReady } from "@/components/ui/use-js-ready";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
import { isPilotContactSubject } from "@/lib/copy/pilot-program";
import {
  buildPilotQualifiedMessage,
  PILOT_MARKETPLACE_OPTIONS,
  PILOT_ORDER_VOLUME_BAND_OPTIONS,
  PILOT_SKU_BAND_OPTIONS,
} from "@/lib/kernel/support/pilot-qualification";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

const SUPPORT_CONTACT_PATH = "/api/support/contact";

type FormState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "ok"; duplicate: boolean }
  | { kind: "error"; message: string };

export function SupportContactForm({
  defaultName = "",
  defaultEmail = "",
  defaultSubject = "",
  defaultMessage = "",
  showPilotFields = false,
}: {
  defaultName?: string;
  defaultEmail?: string;
  defaultSubject?: string;
  defaultMessage?: string;
  showPilotFields?: boolean;
}) {
  const [subject, setSubject] = useState(defaultSubject.slice(0, 300));
  const [message, setMessage] = useState(defaultMessage.slice(0, 20000));
  const [storeUrl, setStoreUrl] = useState("");
  const [marketplace, setMarketplace] = useState("");
  const [skuBand, setSkuBand] = useState("");
  const [orderVolumeBand, setOrderVolumeBand] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<FormState>({ kind: "idle" });
  const jsReady = useJsReady();

  useEffect(() => {
    setSubject(defaultSubject.slice(0, 300));
    setMessage(defaultMessage.slice(0, 20000));
  }, [defaultSubject, defaultMessage]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "");
    const email = String(data.get("email") ?? "");
    const outboundMessage = showPilotFields
      ? buildPilotQualifiedMessage({ message, storeUrl, marketplace, skuBand, orderVolumeBand })
      : message;
    setState({ kind: "pending" });
    try {
      const response = await fetch(
        SUPPORT_CONTACT_PATH,
        withRailApiVersion({
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name,
            email,
            subject,
            message: outboundMessage,
            website,
          }),
        }),
      );
      const parsed = parseRailClientJson<{
        received?: boolean;
        duplicate?: boolean;
        thread?: { intent?: string };
      }>(await response.json());
      if (!parsed.ok) {
        setState({ kind: "error", message: parsed.error });
        return;
      }
      const duplicate = Boolean(parsed.data.duplicate);
      if (!duplicate) {
        const pilot = parsed.data.thread?.intent === "pilot" || isPilotContactSubject(subject);
        emitSemConversion("form", {
          form: "support",
          intent: pilot ? "pilot" : "support",
        });
      }
      setState({ kind: "ok", duplicate });
      setMessage("");
      setSubject("");
      setStoreUrl("");
      setMarketplace("");
      setSkuBand("");
      setOrderVolumeBand("");
    } catch {
      setState({ kind: "error", message: "Gönderim tamamlanamadı. Biraz sonra yeniden dene." });
    }
  }

  return (
    <Card title="Destek formu">
      <p className="mb-4 text-sm leading-6 text-[var(--foreground)]">
        Form doğrudan destek kuyruğuna düşer. Yanıt hedefi 1 iş günüdür. İstersen{" "}
        {LEGAL_SUPPORT_EMAIL} adresine de yaz.
      </p>
      <form
        id="destek-formu"
        key={`${defaultEmail}\0${defaultName}\0${defaultSubject}\0${defaultMessage}`}
        className="scroll-mt-24 space-y-4"
        method="post"
        onSubmit={onSubmit}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Ad</span>
            <input
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
              name="name"
              autoComplete="name"
              required
              minLength={2}
              maxLength={120}
              defaultValue={defaultName}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">E-posta</span>
            <input
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={320}
              defaultValue={defaultEmail}
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Konu</span>
          <input
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
            name="subject"
            maxLength={300}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </label>
        {showPilotFields ? (
          <section
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4"
            data-pilot-qualification-fields=""
            aria-label="Pilot başvurusu nitelendirme alanları"
          >
            <p className="text-xs leading-5 text-[var(--muted)]">
              Bu alanlar isteğe bağlıdır. API anahtarı veya şifre yazma; yalnız herkese açık mağaza
              bağlantısı ve hacim bandı yeterli.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block font-medium">Mağaza bağlantısı (isteğe bağlı)</span>
                <input
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                  name="storeUrl"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  maxLength={500}
                  placeholder="https://..."
                  value={storeUrl}
                  onChange={(e) => setStoreUrl(e.target.value)}
                  data-pilot-field="storeUrl"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Ana pazaryerin (isteğe bağlı)</span>
                <select
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                  name="marketplace"
                  value={marketplace}
                  onChange={(e) => setMarketplace(e.target.value)}
                  data-pilot-field="marketplace"
                >
                  <option value="">Seç</option>
                  {PILOT_MARKETPLACE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">SKU sayısı bandı (isteğe bağlı)</span>
                <select
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                  name="skuBand"
                  value={skuBand}
                  onChange={(e) => setSkuBand(e.target.value)}
                  data-pilot-field="skuBand"
                >
                  <option value="">Seç</option>
                  {PILOT_SKU_BAND_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Aylık sipariş bandı (isteğe bağlı)</span>
                <select
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                  name="orderVolumeBand"
                  value={orderVolumeBand}
                  onChange={(e) => setOrderVolumeBand(e.target.value)}
                  data-pilot-field="orderVolumeBand"
                >
                  <option value="">Seç</option>
                  {PILOT_ORDER_VOLUME_BAND_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
        ) : null}
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Mesaj</span>
          <textarea
            className="min-h-32 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
            name="message"
            required
            minLength={10}
            maxLength={20000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        {/* Honeypot — görünmez; bot doldurursa sessiz başarı. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
          <label>
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
        </div>
        {!jsReady ? <JsRequiredFormNotice /> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!jsReady || state.kind === "pending"}>
            {state.kind === "pending" ? "Gönderiliyor…" : "Gönder"}
          </Button>
          {state.kind === "ok" ? (
            <p className="text-sm text-[var(--safir-deep)]">
              {state.duplicate
                ? "Aynı talebi daha önce aldık. Yeni satır açılmadı."
                : "Talebin alındı. Destek kuyruğuna düştü."}
            </p>
          ) : null}
          {state.kind === "error" ? (
            <p className="text-sm text-red-700">{state.message}</p>
          ) : null}
        </div>
      </form>
    </Card>
  );
}
