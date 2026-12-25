import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession } from "@/lib/kernel/auth/session";
import { resolveTezgahActor } from "@/lib/tezgah/guest-device";
import { guardTezgahGenerateRate } from "@/lib/tezgah/generate-guard";
import { generateGrantProject, type GrantGenerateResult } from "@/lib/tezgah/grant/engine";
import type { GrantGenerateRequest } from "@/lib/tezgah/grant/schema";
import { recordSignedTezgahOutput } from "@/lib/tezgah/record-output";
import { POST } from "@/app/api/tezgah/grant/generate/route";

vi.mock("@/lib/kernel/auth/session", () => ({
  requireSession: vi.fn(),
}));

vi.mock("@/lib/tezgah/guest-device", () => ({
  resolveTezgahActor: vi.fn(),
}));

vi.mock("@/lib/tezgah/generate-guard", () => ({
  guardTezgahGenerateRate: vi.fn(),
}));

vi.mock("@/lib/tezgah/grant/engine", () => ({
  generateGrantProject: vi.fn(),
}));

vi.mock("@/lib/tezgah/record-output", () => ({
  recordSignedTezgahOutput: vi.fn(),
}));

const PUBLIC_GRANT_DOSSIER_MESSAGE =
  "Tam proje başvuru dosyası tek seferlik paket ile /panel/hibe üzerinden üretilir.";
const COMMAND_KEY = "11111111-1111-4111-8111-111111111111";

const REQUEST: GrantGenerateRequest = {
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

function briefRequest(): GrantGenerateRequest {
  const body = { ...REQUEST };
  delete body.details;
  return body;
}

function postRequest(body: unknown): Request {
  return new Request("http://localhost/api/tezgah/grant/generate", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "Idempotency-Key": COMMAND_KEY,
    },
    body: JSON.stringify(body),
  });
}

function successfulBriefResult(): Extract<GrantGenerateResult, { ok: true }> {
  return {
    ok: true,
    remaining: 0,
    limit: 1,
    guest: true,
    tool: "grant",
    disclaimer: "Katalogdan doğrulanmayan bilgi yazılmadı.",
    preparedAt: "2026-12-25T10:00:00.000Z",
    businessName: "Kahve Dükkanı",
    freelancerName: "Ayşe Kaya",
    provinceLabel: "İstanbul",
    audienceLabel: "Mevcut KOBİ",
    naceLabel: "Perakende ticaret",
    investmentFocusLabel: "Makine ve teçhizat",
    employeeCount: 4,
    companyAgeYears: 2,
    rdLabel: "Ar-Ge olgunluğu yok",
    exportLabel: "İhracat aktif değil",
    patentLabel: "Patent yok",
    eligible: [],
    closed: [],
    unverified: [],
    purpose: "İşletme kapasitesi kurulur.",
    market: "Mahalle müşterilerine servis verilir.",
    schedule: [],
    investments: [],
    risk: "Kira ve personel riski izlenir.",
    dossier: null,
  };
}

describe("public hibe generate tam dosya kapısı", () => {
  beforeEach(() => {
    vi.mocked(generateGrantProject).mockReset();
    vi.mocked(requireSession).mockReset().mockRejectedValue(new Error("oturum yok"));
    vi.mocked(resolveTezgahActor).mockReset().mockResolvedValue({
      userId: "guest:test",
      guest: true,
      email: null,
      emailConfirmedAt: null,
    });
    vi.mocked(guardTezgahGenerateRate).mockReset().mockResolvedValue({
      allowed: true,
      remaining: 29,
      retryAfterSec: 0,
      limit: 30,
      headers: { "X-RateLimit-Limit": "30", "X-RateLimit-Remaining": "29" },
    });
    vi.mocked(recordSignedTezgahOutput).mockReset().mockResolvedValue("output-1");
  });

  it("details gövdesini 402 ile reddeder ve LLM motorunu çağırmaz", async () => {
    const response = await POST(postRequest(REQUEST));

    expect(response.status).toBe(402);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, error: PUBLIC_GRANT_DOSSIER_MESSAGE, data: null });
    expect(generateGrantProject).not.toHaveBeenCalled();
  });

  it("bozuk details alanında bile aynı ücretli akış mesajı döner ve motor çağrılmaz", async () => {
    const response = await POST(postRequest({ ...briefRequest(), details: { targetGrantId: 7 } }));

    expect(response.status).toBe(402);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, error: PUBLIC_GRANT_DOSSIER_MESSAGE, data: null });
    expect(generateGrantProject).not.toHaveBeenCalled();
  });

  it("details içermeyen meşru public kısa dosya isteği motora ulaşır", async () => {
    vi.mocked(generateGrantProject).mockResolvedValue(successfulBriefResult());

    const response = await POST(postRequest(briefRequest()));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ ok: true });
    expect(generateGrantProject).toHaveBeenCalledTimes(1);
    const engineInput = vi.mocked(generateGrantProject).mock.calls[0]?.[0];
    expect(engineInput).toMatchObject({ guest: true, commandKey: COMMAND_KEY });
    expect(engineInput?.request).not.toHaveProperty("details");
  });

  it("paid akış aynı motoru prepaid kota kipinde çağırmaya devam eder", () => {
    const paid = readFileSync(join(process.cwd(), "lib/tezgah/grant/paid-dossier.ts"), "utf8");
    expect(paid).toContain('quotaMode: "prepaid"');
  });
});
