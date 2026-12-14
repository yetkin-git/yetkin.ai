import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CITIZEN_PASSWORD_MIN_LENGTH,
  GENERATED_PASSWORD_LENGTH,
  generateSecurePassword,
  isGeneratedPasswordShape,
  PASSWORD_RECOVERY_PATH,
  PASSWORD_RESET_PATH,
} from "@/lib/kernel/auth/password";
import {
  AUTH_CALLBACK_PATH,
  buildPasswordResetRedirectTo,
  buildSignupEmailRedirectTo,
} from "@/lib/kernel/auth/redirects";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("vatandaş kimlik UX yüzeyi", () => {
  it("üretilen şifre CSPRNG, 16 karakter ve dört sınıf taşır", () => {
    expect(CITIZEN_PASSWORD_MIN_LENGTH).toBe(8);
    expect(GENERATED_PASSWORD_LENGTH).toBe(16);
    const samples = Array.from({ length: 80 }, () => generateSecurePassword());
    for (const sample of samples) {
      expect(sample).toHaveLength(GENERATED_PASSWORD_LENGTH);
      expect(isGeneratedPasswordShape(sample)).toBe(true);
      expect(sample).not.toMatch(/[IlO01]/);
    }
    expect(new Set(samples).size).toBe(samples.length);
    const source = readSrc("lib/kernel/auth/password.ts");
    expect(source).toContain("crypto.getRandomValues");
    expect(source).not.toContain("Math.random");
  });

  it("şifre sıfırlama yönü /auth/callback üzerinden /sifre-yenile'ye düşer", () => {
    expect(PASSWORD_RESET_PATH).toBe("/sifremi-unuttum");
    expect(PASSWORD_RECOVERY_PATH).toBe("/sifre-yenile");
    expect(AUTH_CALLBACK_PATH).toBe("/auth/callback");
    expect(buildPasswordResetRedirectTo("http://localhost:3000")).toBe(
      "http://localhost:3000/auth/callback?next=%2Fsifre-yenile",
    );
    expect(buildPasswordResetRedirectTo("https://rail.example/")).toBe(
      "https://rail.example/auth/callback?next=%2Fsifre-yenile",
    );
    expect(buildSignupEmailRedirectTo("https://rail.example")).toBe(
      "https://rail.example/auth/callback?next=%2Fdashboard",
    );
    expect(buildSignupEmailRedirectTo("https://rail.example", "/fiyatlandirma")).toBe(
      "https://rail.example/auth/callback?next=%2Ffiyatlandirma",
    );
  });

  it("giriş formu göz ikonu ve Şifremi Unuttum bağlantısı taşır", () => {
    const form = readSrc("components/auth/login-form.tsx");
    const field = readSrc("components/auth/password-input.tsx");
    expect(form).toContain("PasswordInput");
    expect(form).toContain("PASSWORD_RESET_PATH");
    expect(form).toContain("AUTH_SEN");
    expect(form).toContain("signInWithPassword");
    expect(form).toContain("readPostLoginPathFromSearch");
    expect(form).toContain("window.location.search");
    expect(form).toContain("window.location.assign(");
    expect(form).not.toContain("router.push");
    expect(form).not.toContain("router.refresh");
    expect(readSrc("app/(auth)/login/page.tsx")).toContain("searchParams");
    expect(readSrc("app/(auth)/login/page.tsx")).toContain("nextPath");
    expect(readSrc("app/(auth)/login/page.tsx")).toContain("readPostLoginPathFromSearch");
    expect(readSrc("app/(auth)/login/page.tsx")).toContain("LoginForm");
    expect(readSrc("app/(auth)/login/page.tsx")).not.toContain("isSupabaseConfigured");
    expect(readSrc("app/(auth)/login/page.tsx")).not.toContain("copy.unbound");
    expect(form).toContain("createSupabaseBrowserClient");
    expect(form).toContain("resolveLoginAuthError");
    expect(form).not.toContain("signError.message");
    expect(form).toContain("} finally {");
    expect(form).toContain("setPending(false)");
    expect(form).toContain('role="alert"');
    expect(form).toContain("data-testid=\"login-error\"");
    expect(form).toContain("data-testid=\"login-resend\"");
    expect(form).toContain("AUTH_RESEND_CONFIRMATION_API_PATH");
    expect(form).toContain("failure.needsConfirm");
    expect(readSrc("lib/copy/sen-voice/auth.ts")).toContain("Şifremi Unuttum?");
    expect(field).toContain('type={revealed ? "text" : "password"}');
    expect(field).toContain("IconEye");
    expect(field).toContain("IconEyeOff");
    expect(field).toContain("Şifreyi göster");
    expect(field).toContain("Şifreyi gizle");
  });

  it("kayıt formu güvenli şifre üretir ve kopyalandı bildirimi sunar", () => {
    const form = readSrc("components/auth/register-form.tsx");
    const copy = readSrc("lib/copy/sen-voice/auth.ts");
    const page = readSrc("app/(auth)/register/page.tsx");
    expect(form).toContain("generateSecurePassword");
    expect(form).toContain("AUTH_SEN");
    expect(copy).toContain("Güvenli Şifre Üret");
    expect(copy).toContain("Kopyalandı");
    // Üç alanlı kayıt: ad soyad alanı kalktı, etiketi sözlükte kalır (kasa/ops kullanır).
    expect(copy).toContain("Ad soyad");
    expect(form).toContain("copyTextToClipboard");
    expect(form).toContain("PasswordInput");
    expect(form).toContain("CITIZEN_PASSWORD_MIN_LENGTH");
    expect(form).toContain("AUTH_REGISTER_API_PATH");
    expect(form).toContain("buildSignupAuthMetadata");
    expect(form).toContain("pendingVerification");
    expect(form).toContain("data?.session");
    expect(form).toContain("readPostLoginPathFromSearch");
    expect(form).toContain("window.location.assign(");
    expect(form).toContain("next: resolvedNext");
    expect(form).toContain("markSignupFirstValueLanding");
    expect(form).toContain("googleNextPath");
    expect(form).toContain("register-resend");
    expect(form).toContain("AUTH_RESEND_CONFIRMATION_API_PATH");
    expect(form).toContain("next: resolveSignupNextIntent()");
    expect(copy).toContain("Doğrulama e-postasını tekrar gönder");
    expect(copy).toContain("Doğrulama isteği tamamlanamadı.");
    expect(form).toContain("data-testid=\"register-pending\"");
    expect(form).not.toContain("createSupabaseBrowserClient");
    expect(form).toContain("ageConfirmed");
    expect(form).toContain("register-age-confirm");
    expect(form).not.toContain("caught.message");
    expect(copy).toContain("18 yaşından büyüğüm");
    expect(copy).toContain("Bağlantı hâlâ gelmiyorsa kayıt isteğini yeniden gönder");
    expect(form).not.toContain("router.push");
    expect(page).toContain("RegisterForm");
    expect(page).toContain("nextPath={nextPath}");
    expect(page).toContain('variant="secondary"');
    expect(page).toContain("w-full");
    expect(page).toContain("h-dvh");
    expect(readSrc("components/auth/login-page-content.tsx")).toContain('variant="secondary"');
    expect(readSrc("components/auth/login-page-content.tsx")).toContain("w-full");
    expect(page).toContain("searchParams");
    expect(page).toContain("nextPath");
    expect(page).toContain("readPostLoginPathFromSearch");
    expect(page).toContain("buildCitizenLoginHref");
    expect(page).not.toContain("isSupabaseConfigured");
    expect(page).not.toContain("copy.unbound");
    expect(readSrc("lib/kernel/auth/signup-metadata.ts")).toContain("display_name");
    expect(readSrc("lib/kernel/auth/signup-metadata.ts")).toContain("full_name");
    expect(readSrc("lib/kernel/auth/signup-metadata.ts")).toContain("age_confirmed_at");
    expect(readSrc("lib/kernel/auth/signup-metadata.ts")).toContain("terms_accepted_at");
    expect(readSrc("lib/kernel/auth/signup-metadata.ts")).toContain("consent_version");
    expect(readSrc("lib/kernel/auth/signup-metadata.ts")).toContain("is_adult");
    expect(form).toContain("emitSemConversion");
    expect(form).toContain("buildSignupAuthMetadata");
    // H5: onay artık gerçek kutudur; sabit `true` gövdeye yazılmaz.
    expect(form).toContain("register-terms-confirm");
    expect(form).toMatch(/termsConfirmed,\s*\n\s*next: resolvedNext,\s*\n\s*\}\)/u);
    expect(form).toContain("register-age-confirm");
    expect(form).not.toContain("register-full-name");
    expect(readSrc("app/api/(kernel)/auth/register/route.ts")).toContain("emailRedirectTo");
    expect(readSrc("app/api/(kernel)/auth/register/route.ts")).toContain("pendingVerification");
    expect(readSrc("lib/kernel/auth/register-citizen.ts")).toContain("buildSignupEmailRedirectTo");
  });

  it("şifremi unuttum sayfası reset-password API bağlar; dürüst metin hesap sızdırmaz", () => {
    const page = readSrc("app/(auth)/sifremi-unuttum/page.tsx");
    const form = readSrc("components/auth/forgot-password-form.tsx");
    const recovery = readSrc("app/(auth)/sifre-yenile/page.tsx");
    const copy = readSrc("lib/copy/sen-voice/auth.ts");
    const route = readSrc("app/api/(kernel)/auth/reset-password/route.ts");
    const engine = readSrc("lib/kernel/auth/reset-password-email.ts");
    expect(page).toContain("ForgotPasswordForm");
    expect(page).toContain("isSupabaseConfigured");
    expect(page).toContain("SEN_VOICE");
    expect(form).toContain("AUTH_RESET_PASSWORD_API_PATH");
    expect(form).toContain("AUTH_SEN");
    expect(form).not.toContain("resetPasswordForEmail");
    expect(route).toContain("resetPasswordForEmail");
    expect(route).toContain("resolvePasswordResetAuthError");
    expect(engine).toContain("buildPasswordResetRedirectTo");
    expect(copy).toContain("Hesap yoksa ileti gelmez");
    expect(copy).toContain("spam");
    expect(copy).toContain("Şifremi Unuttum");
    expect(copy).toContain("E-posta servisi şu an kapalı. Destek ekibine yaz.");
    expect(recovery).toContain("ResetPasswordForm");
    expect(copy).toContain("Şifre Yenile");
  });
});
