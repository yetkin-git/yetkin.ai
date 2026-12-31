"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { INPUT_SURFACE_CLASS } from "@/components/ui/input";
import {
  PUBLIC_LEAD_CONSENT_VERSION,
  type PublicLeadContextJson,
  type PublicLeadSource,
} from "@/lib/kernel/public-lead";
import { rememberPublicLeadAttribution } from "@/lib/kernel/public-lead-attribution";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

const PUBLIC_LEAD_PATH = "/api/public-lead";

type LeadEmailStatus = "sent" | "unconfigured" | "failed" | "not_sent";

type LeadCaptureState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "ok"; duplicate: boolean; emailStatus: LeadEmailStatus }
  | { kind: "error"; message: string };

function leadOkMessage(input: { duplicate: boolean; emailStatus: LeadEmailStatus }): string {
  if (input.duplicate) {
    return "Bu sonucu daha önce kaydetmiştin; yeni satır açılmadı.";
  }
  if (input.emailStatus === "sent") {
    return "Kaydedildi. Sonuç özeti e-postana gönderildi.";
  }
  if (input.emailStatus === "unconfigured") {
    return "Kaydedildi. E-posta gönderimi şu an kapalı; kaydın ekibin lead listesinde görünüyor.";
  }
  return "Kaydedildi. E-posta gönderimi tamamlanamadı; kaydın ekibin lead listesinde görünüyor.";
}

export function LeadCaptureInline({
  source,
  context,
  title = "Sonucu e-postanda sakla",
  description = "Araç özetini e-postayla al; benzer içerikler için ticari ileti iznini ayrıca seç.",
}: {
  source: PublicLeadSource;
  context?: { readonly [key: string]: PublicLeadContextJson };
  title?: string;
  description?: string;
}) {
  const [email, setEmail] = useState("");
  const [transactionalConsent, setTransactionalConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<LeadCaptureState>({ kind: "idle" });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!transactionalConsent) {
      setState({ kind: "error", message: "Devam etmek için araç özeti gönderim onayını işaretle." });
      return;
    }
    setState({ kind: "pending" });
    try {
      const response = await fetch(
        PUBLIC_LEAD_PATH,
        withRailApiVersion({
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email,
            source,
            context: context ?? {},
            consentVersion: PUBLIC_LEAD_CONSENT_VERSION,
            transactionalConsent,
            marketingConsent,
            website,
          }),
        }),
      );
      const parsed = parseRailClientJson<{
        received?: boolean;
        duplicate?: boolean;
        emailStatus?: LeadEmailStatus;
        lead?: { id?: string; source?: string };
      }>(await response.json().catch(() => null));
      if (!parsed.ok) {
        setState({ kind: "error", message: parsed.error });
        return;
      }
      const duplicate = Boolean(parsed.data.duplicate);
      const emailStatus: LeadEmailStatus = parsed.data.emailStatus ?? "not_sent";
      const leadId = typeof parsed.data.lead?.id === "string" ? parsed.data.lead.id : "";
      if (leadId) {
        rememberPublicLeadAttribution({ leadId, source });
      }
      emitSemConversion("leadSubmit", {
        source,
        duplicate,
        ...(leadId ? { lead_id: leadId } : {}),
        email_status: emailStatus,
      });
      setState({ kind: "ok", duplicate, emailStatus });
    } catch {
      setState({ kind: "error", message: "Gönderim tamamlanamadı. Biraz sonra yeniden dene." });
    }
  }

  return (
    <section
      className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-sm"
      data-lead-capture-inline=""
      data-lead-source={source}
      aria-labelledby={`lead-capture-${source}`}
    >
      <h2 id={`lead-capture-${source}`} className="text-base font-semibold text-slate-950">
        {title}
      </h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
      <form className="mt-4 space-y-3" onSubmit={onSubmit} noValidate>
        <label className="block text-sm font-medium text-slate-800">
          E-posta
          <input
            className={`${INPUT_SURFACE_CLASS} mt-1.5`}
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={160}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="ornek@firma.com"
          />
        </label>
        {/* Honeypot — görünmez; bot doldurursa API sessiz başarı döner. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
          <label>
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              name="website"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </label>
        </div>
        <label className="flex items-start gap-2 text-xs leading-5 text-slate-600">
          <input
            className="mt-0.5 h-4 w-4 rounded border-slate-300"
            type="checkbox"
            checked={transactionalConsent}
            onChange={(event) => setTransactionalConsent(event.target.checked)}
            required
          />
          <span>
            Araç özetimin e-posta adresime gönderilmesini onaylıyorum.{" "}
            <Link href="/legal/gizlilik" className="font-semibold text-[var(--safir-deep)] hover:underline">
              KVKK aydınlatması
            </Link>
            .
          </span>
        </label>
        <label className="flex items-start gap-2 text-xs leading-5 text-slate-600">
          <input
            className="mt-0.5 h-4 w-4 rounded border-slate-300"
            type="checkbox"
            checked={marketingConsent}
            onChange={(event) => setMarketingConsent(event.target.checked)}
          />
          <span>Benzer ürün ve içerikler için ticari elektronik ileti almak istiyorum.</span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={state.kind === "pending"}>
            {state.kind === "pending" ? "Gönderiliyor…" : "Sonucu kaydet ve e-postama gönder"}
          </Button>
          {state.kind === "ok" ? (
            <p className="text-sm font-medium text-emerald-700" role="status">
              {leadOkMessage(state)}
            </p>
          ) : null}
          {state.kind === "error" ? (
            <p className="text-sm font-medium text-rose-700" role="alert">
              {state.message}
            </p>
          ) : null}
        </div>
      </form>
    </section>
  );
}
