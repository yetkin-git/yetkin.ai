import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as sessionApi from "@/lib/kernel/auth/session";
import { resetHttpRateLimitBucketsForTests } from "@/lib/kernel/security/http-rate-limit";
import { HIBE_AGENCY_PACKAGE_REQUIRED_ERROR } from "@/lib/yetkinhibe/agency-entitlement";
import { GET, POST } from "@/app/api/yetkinhibe/clients/route";

const mocks = vi.hoisted(() => ({
  hasAgencyPackage: vi.fn(),
  createHibeClient: vi.fn(),
  listHibeClients: vi.fn(),
  idempotencyBegin: vi.fn(),
  idempotencyComplete: vi.fn(),
  idempotencyAbandon: vi.fn(),
  loadCatalog: vi.fn(),
}));

vi.mock("@/lib/yetkinhibe/agency-entitlement", () => ({
  HIBE_AGENCY_PACKAGE_REQUIRED_ERROR:
    "Aktif YetkinHibe Ajans Paketi gerekli. Müşteri portföyü ve uyum matrisi için önce paketi aç.",
  hasActiveHibeAgencyPackage: mocks.hasAgencyPackage,
}));

vi.mock("@/lib/yetkinhibe/application-service", () => ({
  createHibeClient: mocks.createHibeClient,
  listHibeClients: mocks.listHibeClients,
  hibeWriteResult: async (run: () => Promise<Record<string, unknown>>) => {
    try {
      return { status: 200, body: await run() };
    } catch (error) {
      if (error instanceof Error && "status" in error && typeof error.status === "number") {
        return { status: error.status, body: { error: error.message } };
      }
      throw error;
    }
  },
}));

vi.mock("@/lib/kernel/http/prisma-idempotency-store", () => ({
  createPrismaHttpIdempotencyStore: () => ({
    begin: mocks.idempotencyBegin,
    complete: mocks.idempotencyComplete,
    abandon: mocks.idempotencyAbandon,
  }),
}));

vi.mock("@/lib/yetkinhibe/grant-catalog-live", () => ({
  loadYetkinhibeGrantCatalog: mocks.loadCatalog,
}));

const SESSION_USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "agency-test@example.test",
  emailConfirmedAt: "2026-01-01T00:00:00.000Z",
};

const CLIENT_BODY = {
  companyName: "Müşteri Gıda",
  naceGroup: "10",
  provinceCode: "34",
  audience: "mevcut_kobi",
  employeeCount: 8,
  companyAgeYears: 4,
  rdMaturityLevel: "NONE",
  exportActive: false,
  investmentFocus: "makine_techizat",
};

function postClientRequest(): Request {
  return new Request("http://localhost/api/yetkinhibe/clients", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "Idempotency-Key": "55555555-5555-4555-8555-555555555555",
    },
    body: JSON.stringify(CLIENT_BODY),
  });
}

describe("YetkinHibe ajans paketi entitlement kapısı", () => {
  beforeEach(() => {
    resetHttpRateLimitBucketsForTests();
    vi.spyOn(sessionApi, "requireSession").mockResolvedValue(SESSION_USER);
    mocks.hasAgencyPackage.mockReset();
    mocks.createHibeClient.mockReset();
    mocks.listHibeClients.mockReset();
    mocks.idempotencyBegin.mockReset().mockResolvedValue({ kind: "created" });
    mocks.idempotencyComplete.mockReset().mockResolvedValue(undefined);
    mocks.idempotencyAbandon.mockReset().mockResolvedValue(undefined);
    mocks.loadCatalog.mockReset().mockResolvedValue([]);
    mocks.createHibeClient.mockResolvedValue({ id: "client-1" });
    mocks.listHibeClients.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("paketsiz kullanıcı POST /api/yetkinhibe/clients çağrısında 403 alır ve yazım yapılmaz", async () => {
    mocks.hasAgencyPackage.mockResolvedValue(false);

    const response = await POST(postClientRequest());

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, error: HIBE_AGENCY_PACKAGE_REQUIRED_ERROR });
    expect(mocks.createHibeClient).not.toHaveBeenCalled();
    expect(mocks.idempotencyBegin).not.toHaveBeenCalled();
  });

  it("paketli kullanıcı müşteri kartı oluşturabilir", async () => {
    mocks.hasAgencyPackage.mockResolvedValue(true);

    const response = await POST(postClientRequest());

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, data: { id: "client-1", mode: "agency" } });
    expect(mocks.createHibeClient).toHaveBeenCalledWith(SESSION_USER.id, CLIENT_BODY);
    expect(mocks.idempotencyComplete).toHaveBeenCalledTimes(1);
  });

  it("paketsiz kullanıcıya GET müşteri/matris verisi verilmez", async () => {
    mocks.hasAgencyPackage.mockResolvedValue(false);

    const response = await GET(new Request("http://localhost/api/yetkinhibe/clients?mod=agency"));

    expect(response.status).toBe(403);
    expect(mocks.listHibeClients).not.toHaveBeenCalled();
    expect(mocks.loadCatalog).not.toHaveBeenCalled();
  });

  it("UI formu paketsizken pasiflenir ve sunucu yükü matrisi boşaltır", () => {
    const desk = readFileSync(join(process.cwd(), "components", "hibe", "agency-desk.tsx"), "utf8");
    const load = readFileSync(join(process.cwd(), "lib", "yetkinhibe", "os-load.ts"), "utf8");
    expect(desk).toContain("disabled={!agencyActive}");
    expect(desk).toContain("data-hibe-agency-matrix-locked");
    expect(desk).toContain("pending || !agencyActive");
    expect(load).toContain("if (price.agencyActive)");
    expect(load).toContain("price.agencyActive ? matchAgencyClientsToCatalog(clients, calls, now) : []");
  });
});
