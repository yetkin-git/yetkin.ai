"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { JsRequiredFormNotice } from "@/components/ui/js-required-form-notice";
import { useJsReady } from "@/components/ui/use-js-ready";
import { GoogleContinueButton } from "@/components/auth/google-continue-button";
import { PasswordInput } from "@/components/auth/password-input";
import {
  AUTH_BROWSER_FETCH_TIMEOUT_MS,
  createSupabaseBrowserClient,
} from "@/lib/kernel/auth/supabase-browser";
import { readAuthResponseData, resolveLoginAuthError } from "@/lib/kernel/auth/safe-auth-errors";
import { PASSWORD_RESET_PATH } from "@/lib/kernel/auth/password";
import {
  AUTH_RESEND_CONFIRMATION_API_PATH,
  readPostLoginPathFromSearch,
} from "@/lib/kernel/auth/redirects";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";

async function waitForSignIn<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new DOMException("", "TimeoutError")), AUTH_BROWSER_FETCH_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const copy = AUTH_SEN.login;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [resendPending, setResendPending] = useState(false);
  const jsReady = useJsReady();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    setNeedsConfirm(false);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: signError } = await waitForSignIn(supabase.auth.signInWithPassword({ email, password }));
      if (signError) {
        const failure = resolveLoginAuthError(signError);
        setError(failure.message);
        setNeedsConfirm(failure.needsConfirm);
        return;
      }
      if (!data.session) {
        setError(copy.fail);
        return;
      }
      window.location.assign(readPostLoginPathFromSearch(window.location.search, nextPath));
    } catch (caught) {
      setError(resolveLoginAuthError(caught instanceof Error ? caught : {}).message);
    } finally {
      setPending(false);
    }
  }

  async function onResend() {
    setResendPending(true);
    setNotice(null);
    try {
      const response = await fetch(AUTH_RESEND_CONFIRMATION_API_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(AUTH_BROWSER_FETCH_TIMEOUT_MS),
        body: JSON.stringify({ email }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (response.ok && readAuthResponseData(body)?.requested === true) {
        setError(null);
        setNotice(AUTH_SEN.register.resendReceived);
        return;
      }
      setError(response.status === 429 ? AUTH_SEN.retryLater : AUTH_SEN.register.mailFailed);
    } catch {
      setError(AUTH_SEN.register.mailFailed);
    } finally {
      setResendPending(false);
    }
  }

  return (
    <form method="post" onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
      <GoogleContinueButton nextPath={nextPath} />
      <label
        className="block text-sm font-medium"
        htmlFor="login-email"
        suppressHydrationWarning={true}
      >
        {copy.email}
        <Input
          id="login-email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError(null);
            setNeedsConfirm(false);
            setNotice(null);
          }}
          readOnly={pending || resendPending}
          required
          suppressHydrationWarning={true}
        />
      </label>
      <div>
        <label
          className="block text-sm font-medium"
          htmlFor="login-password"
          suppressHydrationWarning={true}
        >
          {copy.password}
        </label>
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          suppressHydrationWarning={true}
        />
      </div>
      <div className="flex justify-end">
        <Link
          href={PASSWORD_RESET_PATH}
          className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--muted)] underline-offset-2 hover:text-[var(--safir-deep)] hover:underline"
          suppressHydrationWarning={true}
        >
          {copy.forgotCta}
        </Link>
      </div>
      </div>
      {error ? (
        <div
          role="alert"
          data-testid="login-error"
          className="mt-2 shrink-0 rounded-[var(--radius-card)] border border-[var(--rose)] bg-[var(--rose-soft)] px-3 py-2 text-sm text-[var(--rose)]"
        >
          {error}
          {error === copy.fail ? (
            <p><Link href="/iletisim" className="underline">{AUTH_SEN.supportCta}</Link></p>
          ) : null}
        </div>
      ) : null}
      {notice ? (
        <p className="mt-2 shrink-0 text-sm text-[var(--safir)]" role="status" data-testid="login-resend-status">
          {notice}
        </p>
      ) : null}
      {needsConfirm ? (
        <Button
          type="button"
          variant="outline"
          className="mt-2 w-full shrink-0"
          disabled={resendPending || pending || !email}
          data-testid="login-resend"
          onClick={() => void onResend()}
        >
          {resendPending ? AUTH_SEN.register.resendPending : AUTH_SEN.register.resend}
        </Button>
      ) : null}
      {!jsReady ? <div className="mt-2 shrink-0"><JsRequiredFormNotice /></div> : null}
      <Button type="submit" size="lg" className="mt-2 w-full shrink-0" disabled={!jsReady || pending || resendPending} suppressHydrationWarning={true}>
        {pending ? copy.pending : copy.submit}
      </Button>
    </form>
  );
}
