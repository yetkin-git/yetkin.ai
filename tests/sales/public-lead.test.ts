import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPrisma: vi.fn(),
  transaction: vi.fn(),
  executeRaw: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  sendPublicLeadResultMail: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({ getPrisma: mocks.getPrisma }));
vi.mock("@/lib/kernel/public-lead-mail", () => ({
  sendPublicLeadResultMail: mocks.sendPublicLeadResultMail,
}));

import { POST } from "@/app/api/public-lead/route";
import {
  buildPublicLeadDuplicateFingerprint,
  PUBLIC_LEAD_CONTEXT_KEYS,
  sanitizePublicLeadContext,
} from "@/lib/kernel/public-lead-context";
import {
  PUBLIC_LEAD_CONSENT_VERSION,
  PUBLIC_LEAD_SOURCES,
} from "@/lib/kernel/public-lead";
import {
  readPublicLeadAttribution,
  rememberPublicLeadAttribution,
} from "@/lib/kernel/public-lead-attribution";
import {
  HTTP_RATE_LIMITS,
  matchEdgeRateLimit,
  resetHttpRateLimitBucketsForTests,
} from "@/lib/kernel/security/http-rate-limit";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";
import { RLS_FORCE_TABLES } from "@/lib/kernel/security/rls-policy-registry";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";

const ROOT = process.cwd();
const PATH = "/api/public-lead";
const URL = `http://localhost${PATH}`;

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function leadRequest(body: unknown): Request {
  return new Request(URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    email: "Owner@Example.com",
    source: "profit-audit",
    consentVersion: PUBLIC_LEAD_CONSENT_VERSION,
    transactionalConsent: true,
    marketingConsent: true,
    context: {
      marketplace: "trendyol",
      commissionMinor: 1_250,
      netMinor: 4_300,
      marginBps: 1_800,
      breakEvenMinor: 5_000,
      productName: "Kişisel ürün adı saklanmamalı",
      customerEmail: "musteri@example.com",
      note: "Bana kisi@example.com adresinden ulaş",
      nested: { url: "https://ornek.test/gizli" },
    },
    ...overrides,
  };
}

function installTransaction() {
  mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
    callback({
      $executeRaw: mocks.executeRaw,
      publicLead: {
        findFirst: mocks.findFirst,
        create: mocks.create,
      },
    }),
  );
  mocks.getPrisma.mockReturnValue({ $transaction: mocks.transaction });
}

describe("Faz 3 public lead — context minimizasyonu", () => {
  it("kişisel veri anahtarlarını ve serbest metin kimliklerini düşürür", () => {
    const result = sanitizePublicLeadContext(
      {
        marketplace: "trendyol kisi@example.com",
        commissionMinor: 1_250,
        productName: "ham ürün adı",
        customerEmail: "musteri@example.com",
        note: "Bana kisi@example.com yaz",
        nested: { url: "https://ornek.test", billableDesi: 2.5 },
      },
      "profit-audit",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({
      commissionMinor: 1_250,
    });
    expect(JSON.stringify(result.value)).not.toContain("musteri@example.com");
    expect(JSON.stringify(result.value)).not.toContain("ham ürün adı");
    expect(JSON.stringify(result.value)).not.toContain("https://ornek.test");
  });

  it("hibe-scan whitelist'i yalnız sayısal uygunluk özetini saklar", () => {
    const result = sanitizePublicLeadContext(
      {
        matchCount: 3,
        openCallCount: 12,
        eligibleCount: 3,
        matchScorePct: 75,
        passedConstrained: 2,
        constrainedCount: 4,
        idea: "Kişisel iş fikri saklanmamalı",
        companyName: "Firma adı saklanmamalı",
        sectorCode: "yazilim",
        topCalls: [{ title: "Çağrı başlığı saklanmamalı" }],
      },
      "hibe-scan",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({
      matchCount: 3,
      openCallCount: 12,
      eligibleCount: 3,
      matchScorePct: 75,
      passedConstrained: 2,
      constrainedCount: 4,
    });
    expect(JSON.stringify(result.value)).not.toContain("Kişisel iş fikri");
    expect(JSON.stringify(result.value)).not.toContain("Firma adı");
    expect(JSON.stringify(result.value)).not.toContain("Çağrı başlığı");
  });

  it("kök object olmayanı ve boyut sınırını aşanı reddeder", () => {
    expect(sanitizePublicLeadContext(null, "profit-audit").ok).toBe(false);
    expect(sanitizePublicLeadContext([], "profit-audit").ok).toBe(false);
    expect(
      sanitizePublicLeadContext(
        Object.fromEntries(
          PUBLIC_LEAD_CONTEXT_KEYS.tetkik.map((key) => [key, "😀".repeat(180)]),
        ),
        "tetkik",
      ).ok,
    ).toBe(false);
  });

  it("duplicate fingerprint raw e-posta taşımaz ve deterministic sha256 üretir", () => {
    const first = buildPublicLeadDuplicateFingerprint("owner@example.com", "profit-audit");
    const second = buildPublicLeadDuplicateFingerprint("owner@example.com", "profit-audit");
    expect(first).toBe(second);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(first).not.toContain("owner@example.com");
  });
});

describe("Faz 3 public lead API", () => {
  beforeEach(() => {
    resetHttpRateLimitBucketsForTests();
    vi.clearAllMocks();
    installTransaction();
    mocks.executeRaw.mockResolvedValue(1);
    mocks.findFirst.mockResolvedValue(null);
    mocks.create.mockImplementation(async ({ data }: { data: { status: string } }) => ({
      id: "cleadtest12345678901234",
      status: data.status,
    }));
    mocks.sendPublicLeadResultMail.mockResolvedValue("sent");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("honeypot doluysa veritabanına yazmadan sahte 200/cuid döner", async () => {
    const response = await POST(leadRequest({ ...validBody(), website: "https://bot.test" }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.data.received).toBe(true);
    expect(body.data.emailStatus).toBe("not_sent");
    expect(body.data.lead.id).toMatch(/^c[a-z0-9]{24}$/);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.sendPublicLeadResultMail).not.toHaveBeenCalled();
  });

  it("geçerli izinli kaydı transaction + advisory lock ile yazar ve context'i minimize eder", async () => {
    const response = await POST(leadRequest(validBody()));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.data.duplicate).toBe(false);
    expect(body.data.emailStatus).toBe("sent");
    expect(body.data.lead).toEqual({
      id: "cleadtest12345678901234",
      status: "NEW",
      source: "profit-audit",
    });
    expect(mocks.sendPublicLeadResultMail).toHaveBeenCalledTimes(1);
    expect(mocks.sendPublicLeadResultMail).toHaveBeenCalledWith(expect.objectContaining({
      to: "owner@example.com",
      source: "profit-audit",
      context: {
        marketplace: "trendyol",
        commissionMinor: 1_250,
        netMinor: 4_300,
        marginBps: 1_800,
        breakEvenMinor: 5_000,
      },
    }));
    expect(mocks.executeRaw).toHaveBeenCalledTimes(1);
    expect(mocks.create).toHaveBeenCalledTimes(1);

    const createArgs = mocks.create.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };
    expect(createArgs.data.email).toBe("owner@example.com");
    expect(createArgs.data.source).toBe("profit-audit");
    expect(createArgs.data.consentVersion).toBe(PUBLIC_LEAD_CONSENT_VERSION);
    expect(createArgs.data.transactionalConsentVersion).toBe(PUBLIC_LEAD_CONSENT_VERSION);
    expect(createArgs.data.marketingConsentVersion).toBe(PUBLIC_LEAD_CONSENT_VERSION);
    expect(createArgs.data.marketingConsent).toBe(true);
    expect(createArgs.data.status).toBe("NEW");
    expect(String(createArgs.data.duplicateFingerprint)).toMatch(/^[0-9a-f]{64}$/);
    expect(createArgs.data.contextJson).toEqual({
      marketplace: "trendyol",
      commissionMinor: 1_250,
      netMinor: 4_300,
      marginBps: 1_800,
      breakEvenMinor: 5_000,
    });
  });

  it("24 saat penceresinde mevcut kayıt varsa create çağırmadan duplicate döner", async () => {
    mocks.findFirst.mockResolvedValue({ id: "cdup12345678901234567890", status: "NEW" });

    const response = await POST(leadRequest(validBody()));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.duplicate).toBe(true);
    expect(body.data.emailStatus).toBe("not_sent");
    expect(body.data.lead.id).toBe("cdup12345678901234567890");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.sendPublicLeadResultMail).not.toHaveBeenCalled();
  });

  it.each(["unconfigured", "failed"] as const)("posta durumu %s yanıtta gizlenmez", async (emailStatus) => {
    mocks.sendPublicLeadResultMail.mockResolvedValue(emailStatus);

    const response = await POST(leadRequest(validBody()));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.received).toBe(true);
    expect(body.data.emailStatus).toBe(emailStatus);
    expect(body.data.lead.id).toBe("cleadtest12345678901234");
  });

  it("ticari ileti rızası olmadan işlemsel kaydı kabul eder ve false değerini olduğu gibi yazar", async () => {
    const response = await POST(leadRequest(validBody({ marketingConsent: false })));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.received).toBe(true);
    expect(mocks.create).toHaveBeenCalledTimes(1);
    const createArgs = mocks.create.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(createArgs.data.marketingConsent).toBe(false);
    expect(createArgs.data.transactionalConsentVersion).toBe(PUBLIC_LEAD_CONSENT_VERSION);
    expect(createArgs.data.marketingConsentVersion).toBeNull();
  });

  it("işlemsel gönderim onayı veya güncel izin sürümü yoksa 400 döner", async () => {
    for (const bodyInput of [
      validBody({ transactionalConsent: false }),
      validBody({ transactionalConsent: undefined }),
      validBody({ consentVersion: "eski-surum" }),
    ]) {
      const response = await POST(leadRequest(bodyInput));
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe("Araç özeti gönderimi için onay gerekli.");
    }
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("object olmayan JSON gövdesini validation hatasıyla reddeder", async () => {
    const response = await POST(
      new Request(URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "null",
      }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("Geçerli bir e-posta adresi gerekli.");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("source whitelist dışındaki değeri reddeder", async () => {
    const response = await POST(leadRequest(validBody({ source: "TETKIK" })));

    expect(response.status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(PUBLIC_LEAD_SOURCES).toEqual([
      "tetkik",
      "profit-audit",
      "pos-audit",
      "desi-audit",
      "hibe-scan",
      "pilot",
      "newsletter",
    ]);
  });

  it("IP başına public lead limiti uygulanır", async () => {
    for (let index = 0; index < HTTP_RATE_LIMITS.publicLeadIp.limit; index += 1) {
      const response = await POST(leadRequest(validBody({ email: `owner${index}@example.com` })));
      expect(response.status).toBe(200);
    }

    const limited = await POST(leadRequest(validBody({ email: "owner-extra@example.com" })));
    expect(limited.status).toBe(429);
  });
});

describe("Faz 3 public lead — sicil ve yüzey mühürleri", () => {
  it("Prisma şeması ve migration RLS/constraint/index disiplinini taşır", () => {
    const schema = readSrc("prisma/schema/b2b.prisma");
    expect(schema).toContain("model PublicLead");
    expect(schema).toContain("enum PublicLeadStatus");
    expect(schema).toContain('@@map("public_leads")');

    const migration = readSrc("prisma/migrations/20261225010000_public_leads/migration.sql");
    expect(migration).toContain('CREATE TYPE "PublicLeadStatus"');
    expect(migration).toContain('CREATE TABLE "public_leads"');
    expect(migration).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migration).toContain("FORCE ROW LEVEL SECURITY");
    expect(migration).toContain("rls_deny_unscoped");
    expect(migration).toContain("public_leads_marketing_consent_state");
    expect(migration).toContain("\"marketing_consent\" = true OR \"status\" = 'UNSUBSCRIBED'");
    expect(migration).toContain("public_leads_context_object");

    const dualConsentMigration = readSrc("prisma/migrations/20261229130000_public_leads_dual_consent/migration.sql");
    expect(dualConsentMigration).toContain('ADD COLUMN IF NOT EXISTS "transactional_consent_version"');
    expect(dualConsentMigration).toContain('ADD COLUMN IF NOT EXISTS "marketing_consent_version"');
    expect(dualConsentMigration).toContain("\"marketing_consent\" = true OR \"status\" IN ('NEW', 'UNSUBSCRIBED')");
    expect(dualConsentMigration).not.toContain("DROP TABLE");
    expect(dualConsentMigration).not.toContain("DROP COLUMN");
    expect(schema).toContain("transactionalConsentVersion String?");
    expect(schema).toContain("marketingConsentVersion String?");
    expect(RLS_FORCE_TABLES).toContain("public_leads");
  });

  it("rota auth ve web-only yazma sicilindedir; kenar rate limit eşleşir", () => {
    expect(ROUTE_AUTH_MAP[PATH]).toBe("public");
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.method === "POST" && row.path === PATH && row.status === "product-write",
      ),
    ).toBe(true);
    expect(matchEdgeRateLimit(PATH, "POST")?.keyPrefix).toBe("public-lead-ip");
    expect(matchEdgeRateLimit(PATH, "GET")).toBeNull();
  });

  it("lead capture beş yüksek niyetli yüzeye bağlıdır ve kişisel girdi context'e girmez", () => {
    const tetkik = readSrc("app/(public)/tetkik/[hash]/page.tsx");
    expect(tetkik).toContain("LeadCaptureInline");
    expect(tetkik).toContain('source="tetkik"');
    expect(tetkik).toContain("FreeToolResultBeacon");
    expect(tetkik).not.toContain("url: report.url");

    const profit = readSrc("components/commerce/marketplace-profit-audit-form.tsx");
    expect(profit).toContain("LeadCaptureInline");
    expect(profit).toContain('source="profit-audit"');
    expect(profit).not.toContain("productName: output");

    const pos = readSrc("components/commerce/pos-fee-audit-form.tsx");
    expect(pos).toContain("LeadCaptureInline");
    expect(pos).toContain('source="pos-audit"');
    expect(pos).toContain("provider: output.audit.provider");
    expect(pos).toContain("effectiveCostBps: output.audit.effectiveCostBps");

    const desi = readSrc("components/commerce/desi-shipping-audit-form.tsx");
    expect(desi).toContain("LeadCaptureInline");
    expect(desi).toContain('source="desi-audit"');
    expect(desi).toContain("billableDesi: output.audit.billableDesi");
    expect(desi).toContain("cargoMinor: output.audit.cargoMinor");

    const hibe = readSrc("components/hibe/grant-eligibility-widget.tsx");
    expect(hibe).toContain("LeadCaptureInline");
    expect(hibe).toContain('source="hibe-scan"');
    expect(hibe).toContain("eligibleCount: result.eligibleCount ?? null");
    expect(hibe).not.toContain("companyName: result");
    expect(hibe).not.toContain("idea: result");
  });

  it("başarı metni e-posta durumuna göre dürüsttür; lead attribution yalnız kimlik/kaynak taşır", () => {
    const component = readSrc("components/public/lead-capture-inline.tsx");
    expect(component).toContain('input.emailStatus === "sent"');
    expect(component).toContain("Sonuç özeti e-postana gönderildi.");
    expect(component).toContain("E-posta gönderimi şu an kapalı");
    expect(component).toContain("E-posta gönderimi tamamlanamadı");
    expect(component).not.toContain("Sonuç e-posta hazırlığına alındı");
    expect(component).toContain("rememberPublicLeadAttribution");
    expect(component).toContain("lead_id: leadId");

    const attribution = readSrc("lib/kernel/public-lead-attribution.ts");
    expect(attribution).toContain("yetkin:public-lead-attribution");
    expect(attribution).toContain("leadId");
    expect(attribution).toContain("source");
    expect(attribution).not.toContain("email");
    expect(attribution).not.toContain("message");
  });

  it("attribution localStorage erişimi kapalıyken sessionStorage yedeğine düşer ve akışı kırmaz", () => {
    const backing = new Map<string, string>();
    const sessionStorageLike = {
      get length() { return backing.size; },
      clear: () => backing.clear(),
      getItem: (key: string) => backing.get(key) ?? null,
      key: (index: number) => Array.from(backing.keys())[index] ?? null,
      removeItem: (key: string) => { backing.delete(key); },
      setItem: (key: string, value: string) => { backing.set(key, value); },
    } as Storage;
    const fakeWindow = {} as Window;
    Object.defineProperty(fakeWindow, "localStorage", {
      configurable: true,
      get() { throw new Error("storage denied"); },
    });
    Object.defineProperty(fakeWindow, "sessionStorage", {
      configurable: true,
      value: sessionStorageLike,
    });
    vi.stubGlobal("window", fakeWindow);

    expect(() => rememberPublicLeadAttribution({ leadId: "cabc123def456", source: "tetkik" })).not.toThrow();
    expect(readPublicLeadAttribution()).toMatchObject({ leadId: "cabc123def456", source: "tetkik" });
    vi.unstubAllGlobals();
    expect(readPublicLeadAttribution()).toBeNull();
  });

  it("izin copy'si unchecked checkbox taşır ve hukuk metni açık rıza modeliyle uyumludur", () => {
    const component = readSrc("components/public/lead-capture-inline.tsx");
    expect(component).toContain("checked={transactionalConsent}");
    expect(component).toContain("checked={marketingConsent}");
    expect(component).toContain("useState(false)");
    expect(component).toContain("transactionalConsent,");
    expect(component).toContain("marketingConsent,");
    expect(component).toContain("Araç özetimin e-posta adresime gönderilmesini onaylıyorum.");
    expect(component).toContain("Benzer ürün ve içerikler için ticari elektronik ileti almak istiyorum.");
    expect(component).not.toContain("setMarketingConsent(true)");
    expect(component).toContain("KVKK aydınlatması");

    const legal = readSrc("lib/copy/legal-launch.ts");
    expect(legal).toContain("Açık rıza verilmeden pazarlama amaçlı ileti gönderilmez");
    expect(legal).not.toContain("Pazarlama izni alınmaz; pazarlama e-postası gönderilmez");
  });

  it("ücretsiz araç sonuç eventleri beş yüzeyde tetiklenir", () => {
    expect(readSrc("app/(public)/tetkik/[hash]/page.tsx")).toContain('tool="tetkik"');
    expect(readSrc("components/commerce/marketplace-profit-audit-form.tsx")).toContain(
      'tool: "profit-audit"',
    );
    expect(readSrc("components/commerce/pos-fee-audit-form.tsx")).toContain('tool: "pos-audit"');
    expect(readSrc("components/commerce/desi-shipping-audit-form.tsx")).toContain('tool: "desi-audit"');
    expect(readSrc("components/hibe/grant-eligibility-widget.tsx")).toContain('tool: "hibe-scan"');
    expect(readSrc("components/public/lead-capture-inline.tsx")).toContain('emitSemConversion("leadSubmit"');
  });
});
