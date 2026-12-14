import { AUTH_SEN } from "@/lib/copy/sen-voice/auth";
import { CITIZEN_PASSWORD_MIN_LENGTH } from "@/lib/kernel/auth/password";
import { buildSignupEmailRedirectTo } from "@/lib/kernel/auth/redirects";
import type { AuthErrorLike } from "@/lib/kernel/auth/safe-auth-errors";
import {
  classifySignupAuthError,
  resolveSignupAuthError,
} from "@/lib/kernel/auth/signup-errors";
import {
  buildSignupAuthMetadata,
  deriveSignupDisplayName,
  isDuplicateSignupUser,
  type SignupAuthMetadata,
} from "@/lib/kernel/auth/signup-metadata";

const EMAIL_MAX = 320;
const PASSWORD_MAX = 256;

export type RegisterCitizenInput = {
  email: string;
  password: string;
  /**
   * Kayıt formu ad soyad istemez (üç alan: e-posta, şifre, yaş beyanı).
   * Boş gelirse sicil adı e-posta yerelinden türetilir. Dolu gelirse doğrulanır.
   */
  fullName?: string | null;
  ageConfirmed: boolean;
  termsConfirmed: boolean;
  /**
   * Kayıt formundaki güvenli `next` niyeti. E-posta doğrulama linkine taşınır;
   * allowlist dışı değer `buildSignupEmailRedirectTo` içinde varsayılana düşer.
   */
  next?: string | null;
};

export type RegisterCitizenOk = {
  ok: true;
  session: boolean;
  /** Public confirmation flow, not an assertion that an account or message exists. */
  pendingVerification: boolean;
  outcome: "accepted" | "duplicate" | "delivery" | "email_throttle";
};

export type RegisterCitizenFail = {
  ok: false;
  status: 400 | 429 | 503;
  error: string;
  reason: "validation" | "auth";
  errorName?: string;
};

export type RegisterCitizenResult = RegisterCitizenOk | RegisterCitizenFail;

export type RegisterSignUpResult = {
  user: { id?: string; identities?: unknown[] | null } | null;
  session: { access_token?: string } | null;
  error: AuthErrorLike | null;
};

export type RegisterCitizenAuthPort = {
  signUp: (input: {
    email: string;
    password: string;
    metadata: SignupAuthMetadata;
    emailRedirectTo: string;
  }) => Promise<RegisterSignUpResult>;
};

export type RegisterCitizenUpsertProfilePort = (input: {
  userId: string;
  email: string;
  displayName: string | null;
}) => Promise<{ ok: true } | { ok: false; errorName: string }>;

export function normalizeVerificationEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return email.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function registerCitizen(input: RegisterCitizenInput, origin: string): RegisterCitizenFail | {
  ok: true;
  email: string;
  password: string;
  metadata: SignupAuthMetadata;
  emailRedirectTo: string;
} {
  const email = normalizeVerificationEmail(input.email);
  const password = input.password;
  if (!email) {
    return { ok: false, status: 400, error: AUTH_SEN.register.invalidEmail, reason: "validation" };
  }
  if (password.length < CITIZEN_PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX) {
    return { ok: false, status: 400, error: AUTH_SEN.register.weakPassword, reason: "validation" };
  }
  const metadata = buildSignupAuthMetadata(
    input.fullName?.trim() ? input.fullName : deriveSignupDisplayName(email),
    input.ageConfirmed,
    input.termsConfirmed,
  );
  if (!metadata) {
    if (!input.termsConfirmed) {
      return { ok: false, status: 400, error: AUTH_SEN.register.termsRequired, reason: "validation" };
    }
    return {
      ok: false,
      status: 400,
      error: input.ageConfirmed ? AUTH_SEN.register.fullNameInvalid : AUTH_SEN.register.ageRequired,
      reason: "validation",
    };
  }
  return {
    ok: true,
    email,
    password,
    metadata,
    emailRedirectTo: buildSignupEmailRedirectTo(origin, input.next),
  };
}

export async function executeCitizenRegister(input: {
  prepared: Exclude<ReturnType<typeof registerCitizen>, RegisterCitizenFail>;
  auth: RegisterCitizenAuthPort;
  upsertProfile?: RegisterCitizenUpsertProfilePort;
}): Promise<RegisterCitizenResult> {
  const { prepared, auth } = input;
  const signed = await auth.signUp({
    email: prepared.email,
    password: prepared.password,
    metadata: prepared.metadata,
    emailRedirectTo: prepared.emailRedirectTo,
  });
  if (signed.error) {
    const outcome = classifySignupAuthError(signed.error);
    if (outcome === "duplicate" || outcome === "delivery" || outcome === "email_throttle") {
      // Delivery errors may roll the signup transaction back. A fresh signup
      // can retry; resend alone only works when an unverified user still exists.
      return { ok: true, session: false, pendingVerification: true, outcome };
    }
    return {
      ok: false,
      ...resolveSignupAuthError(outcome),
      reason: "auth",
      errorName: outcome,
    };
  }
  if (isDuplicateSignupUser(signed.user)) {
    return { ok: true, session: false, pendingVerification: true, outcome: "duplicate" };
  }
  if (!signed.user?.id) {
    return { ok: false, ...resolveSignupAuthError("unknown"), reason: "auth", errorName: "missing_user" };
  }
  if (signed.session?.access_token) {
    await input.upsertProfile?.({
      userId: signed.user.id,
      email: prepared.email,
      displayName: prepared.metadata.display_name,
    });
    return { ok: true, session: true, pendingVerification: false, outcome: "accepted" };
  }
  // Pending signups are provisioned by the Auth trigger in the same transaction.
  return { ok: true, session: false, pendingVerification: true, outcome: "accepted" };
}
