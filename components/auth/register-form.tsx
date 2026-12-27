"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { JsRequiredFormNotice } from "@/components/ui/js-required-form-notice";
import { useJsReady } from "@/components/ui/use-js-ready";
import { LinkButton } from "@/components/ui/link-button";
import { IconCopy, IconKey } from "@/components/ui/icons";
import { GoogleContinueButton } from "@/components/auth/google-continue-button";
import { PasswordInput } from "@/components/auth/password-input";
import { copyTextToClipboard } from "@/components/auth/copy-text";
import type { Route } from "next";
import { AUTH_BROWSER_FETCH_TIMEOUT_MS } from "@/lib/kernel/auth/supabase-browser";
import {
  AUTH_CALLBACK_DEFAULT_NEXT,
  AUTH_REGISTER_API_PATH,
  AUTH_RESEND_CONFIRMATION_API_PATH,
  AUTH_SIGNUP_FIRST_VALUE_NEXT,
  buildCitizenLoginHref,
  isPurchaseIntentNext,
  markSignupFirstValueLanding,
  readPostLoginPathFromSearch,
} from "@/lib/kernel/auth/redirects";
import {
  readAuthResponseData,
  readAuthSupportReference,
  readRegisterFailMessage,
  resolveLoginAuthError,
} from "@/lib/kernel/auth/safe-auth-errors";
import { buildSignupAuthMetadata } from "@/lib/kernel/auth/signup-metadata";
import {
  CITIZEN_PASSWORD_MIN_LENGTH,
  generateSecurePassword,
} from "@/lib/kernel/auth/password";
import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";

export function RegisterForm({ nextPath }: { nextPath?: string }) {
  const copy = AUTH_SEN.register;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supportReference, setSupportReference] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [purchaseSoftPath, setPurchaseSoftPath] = useState(false);
  const [purchaseReturnHref, setPurchaseReturnHref] = useState("/login");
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
  const jsReady = useJsReady();

  /**
   * Formdaki güvenli `next` (yalnız olay işleyicilerinde — `window` ister).
   * Varsayılan kokpit (`/dashboard`) e-posta callback'inde ilk-değer Tezgâh’ına
   * çevrilir. Google OAuth'ta `type=signup` olmadığı için aynı durumda OAuth
   * `next` doğrudan ilk-değer hedefine bağlanır (render'da prop üzerinden).
   */
  function resolveSignupNextIntent(): string {
    return readPostLoginPathFromSearch(window.location.search, nextPath);
  }

  const googleNextPath =
    !nextPath || nextPath === AUTH_CALLBACK_DEFAULT_NEXT
      ? markSignupFirstValueLanding({
          next: AUTH_SIGNUP_FIRST_VALUE_NEXT,
          type: "signup",
        })
      : nextPath;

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
    setSupportReference(null);
    // H5: onay kutusu işaretlenmeden form gönderilemez. Sunucu da `false` görürse reddeder.
    if (!termsConfirmed) {
      setError(copy.termsRequired);
      setMessage(null);
      return;
    }
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      // Üç alan: e-posta, şifre, yaş beyanı. Ad soyad istemiyoruz; sicil adı
      // e-posta yerelinden türetilir. Kullanım/KVKK kabulü kayıt ekranındaki
      // **ayrı onay kutusu** + bu düğmedir; kasa rızası Ödeme sayfasında ayrı tiklerle toplanır.
      const metadata = buildSignupAuthMetadata(null, ageConfirmed, termsConfirmed);
      if (!metadata) {
        setError(copy.ageRequired);
        return;
      }

      const resolvedNext = resolveSignupNextIntent();
      const response = await fetch(AUTH_REGISTER_API_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(AUTH_BROWSER_FETCH_TIMEOUT_MS),
        body: JSON.stringify({
          email,
          password,
          ageConfirmed,
          // H5: kullanıcının işaretlediği gerçek değer. Sabit `true` yok.
          termsConfirmed,
          next: resolvedNext,
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      const data = readAuthResponseData(body);
      if (response.ok && data?.session === true) {
        emitSemConversion("register");
        window.location.assign(resolvedNext);
        return;
      }
      if (response.ok && data?.pendingVerification === true) {
        const purchaseIntent = isPurchaseIntentNext(resolvedNext);
        emitSemConversion("signUpPending", {
          verification: "email",
          purchase_intent: purchaseIntent,
        });
        setPurchaseSoftPath(purchaseIntent);
        setPurchaseReturnHref(buildCitizenLoginHref(resolvedNext));
        setMessage(purchaseIntent ? copy.pendingVerificationPurchase : copy.pendingVerification);
        setCanResend(true);
        return;
      }
      setError(readRegisterFailMessage(response.status, body));
      if (response.status >= 500) setSupportReference(readAuthSupportReference(body));
    } catch (caught) {
      const failure = resolveLoginAuthError(caught instanceof Error ? caught : {});
      setError(failure.reason === "timeout" ? failure.message : copy.fail);
    } finally {
      setPending(false);
    }
  }

  async function onResend() {
    setResendPending(true);
    setError(null);
    setSupportReference(null);
    setMessage(null);
    try {
      const response = await fetch(AUTH_RESEND_CONFIRMATION_API_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(AUTH_BROWSER_FETCH_TIMEOUT_MS),
        body: JSON.stringify({ email, next: resolveSignupNextIntent() }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (response.ok && readAuthResponseData(body)?.requested === true) {
        setMessage(copy.resendReceived);
        return;
      }
      setError(response.status === 429 ? AUTH_SEN.retryLater : copy.mailFailed);
      if (response.status >= 500) setSupportReference(readAuthSupportReference(body));
    } catch {
      setError(copy.mailFailed);
    } finally {
      setResendPending(false);
    }
  }

  return (
    <form method="post" onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
      <GoogleContinueButton nextPath={googleNextPath} />
      <label className="block text-sm font-medium" htmlFor="register-email">
        {copy.email}
        <Input
          id="register-email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError(null);
            setSupportReference(null);
            setCanResend(false);
            setMessage(null);
          }}
          readOnly={pending || resendPending}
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
            className="inline-flex min-h-11 items-center text-[var(--safir)] underline hover:opacity-80"
          >
            {copy.termsTermsLink}
          </Link>
          {" ve "}
          <Link
            href="/legal/gizlilik"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-[var(--safir)] underline hover:opacity-80"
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
            {supportReference ? <p>{AUTH_SEN.supportReference} {supportReference}</p> : null}
            {supportReference || error === copy.fail ? (
              <p><Link href="/iletisim" className="underline">{AUTH_SEN.supportCta}</Link></p>
            ) : null}
          </div>
        ) : null}
        {message ? (
          <p className="text-sm text-[var(--safir)]" role="status" data-testid="register-pending">
            {message}
          </p>
        ) : null}
        {purchaseSoftPath && canResend ? (
          <div
            className="grid gap-2 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-muted)] p-3"
            data-register-purchase-soft-path=""
          >
            <LinkButton
              href={copy.purchaseContinueFreeHref as Route}
              size="sm"
              variant="primary"
              className="!w-full"
            >
              {copy.purchaseContinueFreeCta}
            </LinkButton>
            <LinkButton
              href={copy.purchaseGuestCheckoutHref as Route}
              size="sm"
              variant="outline"
              className="!w-full"
            >
              {copy.purchaseGuestCheckoutCta}
            </LinkButton>
            <LinkButton
              href={purchaseReturnHref as Route}
              size="sm"
              variant="ghost"
              className="!w-full"
            >
              {copy.purchaseReturnAfterVerifyCta}
            </LinkButton>
          </div>
        ) : null}
        {!jsReady ? <JsRequiredFormNotice /> : null}
        <Button type="submit" className="w-full" disabled={!jsReady || pending || resendPending}>
          {pending ? copy.pending : canResend ? copy.retrySignup : copy.submit}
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
