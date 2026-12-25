import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as sessionApi from "@/lib/kernel/auth/session";
import {
  HTTP_RATE_LIMITS,
  resetHttpRateLimitBucketsForTests,
} from "@/lib/kernel/security/http-rate-limit";
import { generatePaidGrantDossier } from "@/lib/tezgah/grant/paid-dossier";
import type { GrantGenerateRequest } from "@/lib/tezgah/grant/schema";
import { POST } from "@/app/api/tezgah/grant/dossier/route";

vi.mock("@/lib/tezgah/grant/paid-dossier", () => ({
  generatePaidGrantDossier: vi.fn(),
}));

vi.mock("@/lib/tezgah/record-output", () => ({
  recordSignedTezgahOutput: vi.fn(),
}));

const SESSION_USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "dossier-rate@example.test",
  emailConfirmedAt: "2026-01-01T00:00:00.000Z",
};

const REQUEST_BODY: GrantGenerateRequest = {
  businessName: "Kahve Dükkanı",
  freelancerName: "Ayşe Kaya",
  provinceCode: "34",
  audience: "mevcut_kobi",
  naceGroup: "47",
  investmentFocus: "makine_techizat",
  employeeCount: "4",
  companyAgeYears: "2",
  rdMaturityLevel: "NONE",
  exportActive: "hayir",
  patent: "hayir",
  project: "Mahallede kafe açılacak.",
  details: {
    targetGrantId: "perakende-2027",
    durationMonths: 12,
    totalBudgetLira: "3000",
    personnelLira: "1000",
    equipmentLira: "1000",
    serviceLira: "1000",
    teamHeadcount: "2",
    teamExpertise: "Servis ve ürün hazırlığı",
    outputGoal: "Günlük servis düzeni kurulur.",
  },
};

function dossierRequest(): Request {
  return new Request("http://localhost/api/tezgah/grant/dossier", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
    },
    body: JSON.stringify(REQUEST_BODY),
  });
}

describe("ücretli hibe dossier HTTP rate-limit mührü", () => {
  beforeEach(() => {
    resetHttpRateLimitBucketsForTests();
    vi.spyOn(sessionApi, "requireSession").mockResolvedValue(SESSION_USER);
    vi.mocked(generatePaidGrantDossier).mockReset().mockResolvedValue({
      ok: false,
      error: "Cüzdan bakiyesi bu dosya için yetmiyor.",
      status: 402,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("kullanıcı başına 10 dakikada 10 istekten sonra üretim ucuna ulaşmadan 429 döner", async () => {
    expect(HTTP_RATE_LIMITS.tezgahGrantDossierUser).toMatchObject({
      keyPrefix: "tezgah-grant-dossier-user",
      limit: 10,
      windowMs: 600_000,
    });

    for (let index = 0; index < HTTP_RATE_LIMITS.tezgahGrantDossierUser.limit; index += 1) {
      const response = await POST(dossierRequest());
      expect(response.status).toBe(402);
    }
    expect(generatePaidGrantDossier).toHaveBeenCalledTimes(HTTP_RATE_LIMITS.tezgahGrantDossierUser.limit);

    const limited = await POST(dossierRequest());
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).not.toBeNull();
    expect(generatePaidGrantDossier).toHaveBeenCalledTimes(HTTP_RATE_LIMITS.tezgahGrantDossierUser.limit);
  });

  it("detail wizard ücretli dosya bilgisini isteğe bağlı göstermez", () => {
    const wizard = readFileSync(join(process.cwd(), "components", "tezgah", "grant-detail-wizard.tsx"), "utf8");
    expect(wizard).toContain("Tam dosya için gerekli");
    expect(wizard).not.toContain("isteğe bağlı");
  });
});
