import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthRequiredError } from "@/lib/kernel/auth/require-session";
import { ConflictError, ServiceUnavailableError } from "@/lib/kernel/http/errors";

const findUnique = vi.fn();
const upsertCitizenUserAndWallet = vi.fn();

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({ user: { findUnique } }),
}));

vi.mock("@/lib/kernel/auth/provision-citizen-profile", () => ({
  upsertCitizenUserAndWallet: (...args: unknown[]) => upsertCitizenUserAndWallet(...args),
}));

const USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "ada@yetkin.test",
};

describe("requireProvisionedCitizen", () => {
  beforeEach(() => {
    findUnique.mockReset();
    upsertCitizenUserAndWallet.mockReset();
    vi.stubEnv("DATABASE_URL", "postgres://test");
  });

  it("satır varsa yeniden yazmaz", async () => {
    findUnique.mockResolvedValue({ id: USER.id });
    const { requireProvisionedCitizen } = await import("@/lib/kernel/auth/require-provisioned-citizen");
    await expect(requireProvisionedCitizen(USER)).resolves.toEqual(USER);
    expect(upsertCitizenUserAndWallet).not.toHaveBeenCalled();
  });

  it("eksik satırı idempotent onarır", async () => {
    findUnique.mockResolvedValue(null);
    upsertCitizenUserAndWallet.mockResolvedValue({ ok: true });
    const { requireProvisionedCitizen } = await import("@/lib/kernel/auth/require-provisioned-citizen");
    await expect(requireProvisionedCitizen(USER)).resolves.toEqual(USER);
    expect(upsertCitizenUserAndWallet).toHaveBeenCalledWith({
      userId: USER.id,
      email: USER.email,
      displayName: null,
    });
  });

  it("e-posta çakışmasında sahte profil üretmez", async () => {
    findUnique.mockResolvedValue(null);
    upsertCitizenUserAndWallet.mockResolvedValue({ ok: false, errorName: "users_email_unique" });
    const { requireProvisionedCitizen } = await import("@/lib/kernel/auth/require-provisioned-citizen");
    await expect(requireProvisionedCitizen(USER)).rejects.toBeInstanceOf(ConflictError);
  });

  it("geçici veritabanı arızasında 503 döner", async () => {
    findUnique.mockRejectedValue(Object.assign(new Error("timeout"), { code: "P1001" }));
    const { requireProvisionedCitizen } = await import("@/lib/kernel/auth/require-provisioned-citizen");
    await expect(requireProvisionedCitizen(USER)).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(upsertCitizenUserAndWallet).not.toHaveBeenCalled();
  });

  it("geçersiz oturum kimliğinde profil açmaz", async () => {
    const session = { id: "nope", email: USER.email };
    const { requireProvisionedCitizen } = await import("@/lib/kernel/auth/require-provisioned-citizen");
    await expect(requireProvisionedCitizen(session)).resolves.toEqual(session);
    expect(findUnique).not.toHaveBeenCalled();
    expect(upsertCitizenUserAndWallet).not.toHaveBeenCalled();
  });

  it("e-posta yoksa profil açmaz", async () => {
    const { requireProvisionedCitizen } = await import("@/lib/kernel/auth/require-provisioned-citizen");
    await expect(requireProvisionedCitizen({ id: USER.id, email: "  " })).rejects.toBeInstanceOf(
      AuthRequiredError,
    );
    expect(upsertCitizenUserAndWallet).not.toHaveBeenCalled();
  });
});
