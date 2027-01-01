import { beforeEach, describe, expect, it, vi } from "vitest";
import { assertLoopPaymentsRegistry } from "../../scripts/ops-loop-health";

function fail(message: string): never {
  throw new Error(message);
}

describe("ops loop health payments kapısı", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("loopback hedefte PayTR üçlüsü doluysa kamu health detayı olmadan geçer", async () => {
    vi.stubEnv("PAYTR_MERCHANT_ID", "id");
    vi.stubEnv("PAYTR_MERCHANT_KEY", "key");
    vi.stubEnv("PAYTR_MERCHANT_SALT", "salt");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await expect(assertLoopPaymentsRegistry("http://localhost:3000", fail)).resolves.toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("loopback hedefte üçlü eksikse eski checks.payments kapısını fail-closed korur", async () => {
    vi.stubEnv("PAYTR_MERCHANT_ID", "");
    vi.stubEnv("PAYTR_MERCHANT_KEY", "key");
    vi.stubEnv("PAYTR_MERCHANT_SALT", "salt");
    await expect(assertLoopPaymentsRegistry("http://127.0.0.1:3000", fail)).rejects.toThrow(
      /PayTR üçlüsü eksik/,
    );
  });

  it("uzak hedefte Super Admin bilgisi yoksa sessizce geçmez; operatöre net hata verir", async () => {
    vi.stubEnv("E2E_SUPER_ADMIN_EMAIL", "");
    vi.stubEnv("E2E_SUPER_ADMIN_PASSWORD", "");
    await expect(assertLoopPaymentsRegistry("https://staging.example.com", fail)).rejects.toThrow(
      /E2E_SUPER_ADMIN_EMAIL\/E2E_SUPER_ADMIN_PASSWORD/,
    );
  });
});
