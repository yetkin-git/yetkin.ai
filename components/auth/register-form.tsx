"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IconCopy, IconKey } from "@/components/ui/icons";
import { GoogleContinueButton } from "@/components/auth/google-continue-button";
import { PasswordInput } from "@/components/auth/password-input";
import { copyTextToClipboard } from "@/components/auth/copy-text";
import {
  AUTH_BROWSER_FETCH_TIMEOUT_MS,
  describePublicSupabaseBrowserEnv,
  SupabaseBrowserEnvError,
} from "@/lib/kernel/auth/supabase-browser";
import {
  AUTH_REGISTER_API_PATH,
  AUTH_RESEND_CONFIRMATION_API_PATH,
  readPostLoginPathFromSearch,
} from "@/lib/kernel/auth/redirects";
import { resolveSignupAuthError } from "@/lib/kernel/auth/signup-errors";
import { buildSignupAuthMetadata } from "@/lib/kernel/auth/signup-metadata";
import {
  CITIZEN_PASSWORD_MIN_LENGTH,
  generateSecurePassword,
} from "@/lib/kernel/auth/password";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";

const REGISTER_DEBUG = "[rail-register]";

function traceRegister(label: string, extra?: unknown): void {
  if (process.env.NODE_ENV === "production") {
    return;
  }
  console.error(REGISTER_DEBUG, label, extra);
}

async function withWatchdog<T>(work: Promise<T>, ms: number, timeoutError: Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(timeoutError), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function resolveSignUpFailure(caught: unknown, copy: typeof AUTH_SEN.register): string {
  if (caught instanceof SupabaseBrowserEnvError) {
    return caught.code === "missing" ? AUTH_SEN.login.envMissing : AUTH_SEN.login.timeout;
  }
  if (caught instanceof DOMException && (caught.name === "TimeoutError" || caught.name === "AbortError")) {
    return AUTH_SEN.login.timeout;
  }
  if (caught instanceof Error) {
    const message = caught.message.toLowerCase();
    if (message.includes("yapılandırılmadı") || message.includes("required to create")) {
      return AUTH_SEN.login.envMissing;
    }
    if (
      message.includes("failed to fetch") ||
      message.includes("network") ||
      message.includes("abort") ||
      message.includes("timeout") ||
      message.includes("ulaşılamadı")
    ) {
      return AUTH_SEN.login.timeout;
    }
    return resolveSignupAuthError(caught.message, copy);
  }
  return copy.fail;
}

function readMail(body: unknown): "sent" | "failed" | "unconfigured" {
  if (!body || typeof body !== "object" || !("data" in body) || !body.data || typeof body.data !== "object") {
    return "unconfigured";
  }
  const data = body.data;
  if ("mail" in data && (data.mail === "sent" || data.mail === "failed" || data.mail === "unconfigured")) {
    return data.mail;
  }
  return "unconfigured";
}

function readSession(body: unknown): boolean {
  if (!body || typeof body !== "object" || !("data" in body) || !body.data || typeof body.data !== "object") {
    return false;
  }
  return "session" in body.data && body.data.session === true;
}

function readRegisterFailMessage(body: unknown, copy: typeof AUTH_SEN.register): string {
  if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
    return resolveSignupAuthError(body.error, copy);
  }
  return copy.fail;
}

export function RegisterForm({ nextPath }: { nextPath?: string }) {
  const copy = AUTH_SEN.register;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [canResend, setCanResend] = useState(false);
  const [resendPending, setResendPending] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  /**
   * H5: kullanım şartları + aydınlatma metni onayı **gerçek** kullanıcı
   * etkileşimine bağlıdır. Eski kod gövdede sabit `termsConfirmed: true`
   * gönderiyordu; sunucu doğrulasa da kanıt değeri yoktu (TESPIT_RAPORU §3.4/S2).
   */
  const [termsConfirmed, setTermsConfirmed] = useState(false);

  async function announceCopy(value: string) {
    const copied = await copyTextToClipboard(value);
    setCopyNotice(copied ? copy.copied : copy.copyFail);
  }

  async function onGenerate() {
    const next = generateSecurePassword();
    setPassword(next);
    setRevealed(true);
    setError(null);
    await announceCopy(next);
  }

  async function onCopy() {
    if (!password) {
      setCopyNotice(copy.copyEmpty);
      return;
    }
    await announceCopy(password);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    // H5: onay kutusu işaretlenmeden form gönderilemez. Sunucu da `false` görürse reddeder.
    if (!termsConfirmed) {
      setError(copy.termsRequired);
      setMessage(null);
      return;
    }
    setPending(true);
    setError(null);
    setMessage(null);
    setCanResend(false);
    try {
      // Üç alan: e-posta, şifre, yaş beyanı. Ad soyad istemiyoruz; sicil adı
      // e-posta yerelinden türetilir. Kullanım/KVKK kabulü kayıt ekranındaki
      // **ayrı onay kutusu** + bu düğmedir; kasa rızası Ödeme sayfasında ayrı tiklerle toplanır.
      const metadata = buildSignupAuthMetadata(null, ageConfirmed, termsConfirmed);
      if (!metadata) {
        setError(copy.ageRequired);
        return;
      }

      const envProbe = describePublicSupabaseBrowserEnv();
      if (!envProbe.hasUrl || !envProbe.hasAnon) {
        throw new SupabaseBrowserEnvError("missing", AUTH_SEN.login.envMissing);
      }

      const response = await withWatchdog(
        fetch(AUTH_REGISTER_API_PATH, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email,
            password,
            ageConfirmed,
            // H5: kullanıcının işaretlediği gerçek değer. Sabit `true` yok.
            termsConfirmed,
          }),
        }),
        AUTH_BROWSER_FETCH_TIMEOUT_MS,
        new Error(AUTH_SEN.login.timeout),
      );
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !body || typeof body !== "object" || !("ok" in body) || body.ok !== true) {
        const next = readRegisterFailMessage(body, copy);
        traceRegister("register:error", response.status);
        setError(next);
        setCanResend(true);
        return;
      }
      const mail = readMail(body);
      if (readSession(body)) {
        emitSemConversion("register");
        window.location.assign(readPostLoginPathFromSearch(window.location.search, nextPath));
        return;
      }
      if (mail === "sent") {
        emitSemConversion("register");
        setMessage(copy.pendingVerification);
        setCanResend(true);
        return;
      }
      setCanResend(true);
      setError(mail === "unconfigured" ? copy.mailUnconfigured : copy.mailFailed);
    } catch (caught) {
      traceRegister("caught", caught instanceof Error ? caught.name : "unknown");
      setError(resolveSignUpFailure(caught, copy));
    } finally {
      setPending(false);
    }
  }

  async function onResend() {
    setResendPending(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(AUTH_RESEND_CONFIRMATION_API_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body: unknown = await response.json().catch(() => null);
      const mail = readMail(body);
      if (mail === "sent") {
        setMessage(copy.resendSent);
        setCanResend(false);
        return;
      }
      setCanResend(true);
      setError(mail === "unconfigured" ? copy.mailUnconfigured : copy.mailFailed);
    } catch {
      setCanResend(true);
      setError(copy.mailFailed);
    } finally {
      setResendPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
      <GoogleContinueButton nextPath={nextPath} />
      <label className="block text-sm font-medium" htmlFor="register-email">
        {copy.email}
        <Input
          id="register-email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <div>
        <label className="block text-sm font-medium" htmlFor="register-password">
          {copy.password}
        </label>
        <PasswordInput
          id="register-password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          minLength={CITIZEN_PASSWORD_MIN_LENGTH}
          revealed={revealed}
          onRevealedChange={setRevealed}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void onGenerate()}>
            <IconKey />
            {copy.generatePassword}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => void onCopy()}>
            <IconCopy />
            {copyNotice === copy.copied ? copy.copied : copy.copy}
          </Button>
        </div>
        {copyNotice ? (
          <p className="mt-1 text-xs text-[var(--safir)]" role="status">
            {copyNotice}
          </p>
        ) : (
          <p className="mt-1 text-xs text-slate-600">{copy.passwordHint(CITIZEN_PASSWORD_MIN_LENGTH)}</p>
        )}
      </div>
      <label className="flex cursor-pointer items-start gap-2 text-sm font-medium" htmlFor="register-age-confirm">
        <input
          id="register-age-confirm"
          type="checkbox"
          name="ageConfirm"
          className="mt-1 accent-[var(--safir)]"
          checked={ageConfirmed}
          onChange={(event) => setAgeConfirmed(event.target.checked)}
          required
        />
        <span>{copy.ageConfirm}</span>
      </label>
      {/*
        H5: kullanım şartları + KVKK aydınlatma onayı. Tıklanmadan form gönderilmez
        ve sunucuya `termsConfirmed: true` yazılmaz — rıza kanıtı gerçek etkileşimdir.
      */}
      <label className="flex cursor-pointer items-start gap-2 text-sm font-medium" htmlFor="register-terms-confirm">
        <input
          id="register-terms-confirm"
          type="checkbox"
          name="termsConfirm"
          className="mt-1 accent-[var(--safir)]"
          checked={termsConfirmed}
          onChange={(event) => setTermsConfirmed(event.target.checked)}
          required
          data-testid="register-terms-confirm"
        />
        <span>
          <Link
            href="/legal/kullanim"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--safir)] underline hover:opacity-80"
          >
            {copy.termsTermsLink}
          </Link>
          {" ve "}
          <Link
            href="/legal/gizlilik"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--safir)] underline hover:opacity-80"
          >
            {copy.termsKvkkLink}
          </Link>
          {copy.termsConsentSuffix}
        </span>
      </label>
      <p className="text-xs leading-5 text-slate-600">
        {copy.signupConsentLead} {copy.signupConsentTail}
      </p>
      </div>
      <div className="mt-2 flex shrink-0 flex-col gap-2">
        {error ? (
          <div
            role="alert"
            data-testid="register-error"
            className="rounded-[var(--radius-card)] border border-[var(--rose)] bg-[var(--rose-soft)] px-3 py-2 text-sm text-[var(--rose)]"
          >
            {error}
          </div>
        ) : null}
        {message ? (
          <p className="text-sm text-[var(--safir)]" role="status" data-testid="register-pending">
            {message}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={pending || resendPending}>
          {pending ? copy.pending : copy.submit}
        </Button>
        {canResend ? (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={resendPending || pending || !email}
            data-testid="register-resend"
            onClick={() => void onResend()}
          >
            {resendPending ? copy.resendPending : copy.resend}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
