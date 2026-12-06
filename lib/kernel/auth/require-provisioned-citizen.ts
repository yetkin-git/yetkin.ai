import "server-only";

import { isSupabaseUserId, type SessionUser } from "@/lib/kernel/auth/ids";
import { AuthRequiredError } from "@/lib/kernel/auth/require-session";
import { upsertCitizenUserAndWallet } from "@/lib/kernel/auth/provision-citizen-profile";
import { getPrisma } from "@/lib/kernel/db";
import { DATABASE_BUSY_ERROR, isPrismaUnavailableError } from "@/lib/kernel/db-errors";
import { ConflictError, ServiceUnavailableError } from "@/lib/kernel/http/errors";

const PROFILE_CONFLICT = "Bu hesap profil satırına bağlanamadı.";

function isProfileConflict(errorName: string): boolean {
  return (
    errorName === "users_email_unique" ||
    errorName === "unique_violation" ||
    errorName === "wallets_unique"
  );
}

/**
 * Yazma uçları `public.users` satırı ister.
 * Satır varsa dokunulmaz. Yoksa kayıtla aynı UPSERT bir kez onarır.
 * Auth arızası buraya gelmez: çağıran önce geçerli oturum verir.
 * Onarım kalıcı çakışırsa 409, veritabanı geçiciyse 503. Sahte profil üretilmez.
 */
export async function requireProvisionedCitizen(session: SessionUser): Promise<SessionUser> {
  const email = session.email?.trim() ?? "";
  if (!email) {
    throw new AuthRequiredError();
  }
  // requireSession üretimde UUID bırakır. Test çiftleri kısa kimlik taşır;
  // onlar için satır uydurulmaz, yazma da açılmaz.
  if (!isSupabaseUserId(session.id)) {
    return session;
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new ServiceUnavailableError("Veritabanı bağlı değil.");
  }

  const prisma = getPrisma();
  let existing: { id: string } | null;
  try {
    existing = await prisma.user.findUnique({
      where: { id: session.id },
      select: { id: true },
    });
  } catch (error) {
    if (isPrismaUnavailableError(error)) {
      throw new ServiceUnavailableError(DATABASE_BUSY_ERROR);
    }
    throw error;
  }
  if (existing) {
    return session;
  }

  const repaired = await upsertCitizenUserAndWallet({
    userId: session.id,
    email,
    displayName: null,
  });
  if (repaired.ok) {
    return session;
  }
  if (repaired.errorName === "invalid_user_id") {
    throw new AuthRequiredError();
  }
  if (isProfileConflict(repaired.errorName)) {
    throw new ConflictError(PROFILE_CONFLICT);
  }
  throw new ServiceUnavailableError(DATABASE_BUSY_ERROR);
}
