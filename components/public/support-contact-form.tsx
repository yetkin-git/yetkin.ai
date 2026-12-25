"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LEGAL_SUPPORT_EMAIL } from "@/lib/copy/legal-launch";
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
}: {
  defaultName?: string;
  defaultEmail?: string;
  defaultSubject?: string;
  defaultMessage?: string;
}) {
  const [subject, setSubject] = useState(defaultSubject.slice(0, 300));
  const [message, setMessage] = useState(defaultMessage.slice(0, 20000));
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<FormState>({ kind: "idle" });

  useEffect(() => {
    setSubject(defaultSubject.slice(0, 300));
    setMessage(defaultMessage.slice(0, 20000));
  }, [defaultSubject, defaultMessage]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "");
    const email = String(data.get("email") ?? "");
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
            message,
            website,
          }),
        }),
      );
      const parsed = parseRailClientJson<{
        received?: boolean;
        duplicate?: boolean;
      }>(await response.json());
      if (!parsed.ok) {
        setState({ kind: "error", message: parsed.error });
        return;
      }
      const duplicate = Boolean(parsed.data.duplicate);
      if (!duplicate) {
        emitSemConversion("form", { form: "support" });
      }
      setState({ kind: "ok", duplicate });
      setMessage("");
      setSubject("");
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
        onSubmit={onSubmit}
        noValidate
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
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={state.kind === "pending"}>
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
