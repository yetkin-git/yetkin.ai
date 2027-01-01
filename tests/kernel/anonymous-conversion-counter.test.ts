import { readFileSync } from "node:fs";
import { join } from "node:path";

import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/metrics/event/route";
import { resetHttpRateLimitBucketsForTests } from "@/lib/kernel/security/http-rate-limit";
import { emitSemConversion } from "@/lib/kernel/sem/conversion";
import { recordAnonymousConversionEvent } from "@/lib/kernel/sem/conversion-counter";
import {
  ANONYMOUS_CONVERSION_EVENT_NAMES,
  ANONYMOUS_CONVERSION_PLAN_SLUGS,
  ANONYMOUS_CONVERSION_SURFACES,
  normalizeAnonymousConversionPayload,
} from "@/lib/kernel/sem/conversion-counter-contract";

const dbMock = vi.hoisted(() => ({
  executeRaw: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({ $executeRaw: dbMock.executeRaw }),
}));

function metricRequest(body: unknown): NextRequest {
  return new NextRequest("https://yetkin.test/api/metrics/event", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("COM-05 anonim dönüşüm sayacı", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetHttpRateLimitBucketsForTests();
    dbMock.executeRaw.mockReset();
  });

  it("yalnız yedi allowlist olayı kabul eder; boyutlar sabit enumdur", () => {
    expect(ANONYMOUS_CONVERSION_EVENT_NAMES).toEqual([
      "pricing_view",
      "pricing_cta_click",
      "sign_up",
      "tezgah_first_output",
      "free_tool_result",
      "purchase",
      "generate_lead",
    ]);
    const parsed = normalizeAnonymousConversionPayload({
      eventName: "pricing_cta_click",
      surface: "pricing",
      planSlug: "commerce-starter",
    });
    expect(parsed).toEqual({
      ok: true,
      value: { eventName: "pricing_cta_click", surface: "pricing", planSlug: "commerce-starter" },
    });
    expect(normalizeAnonymousConversionPayload({ eventName: "page_view" }).ok).toBe(false);
    expect(normalizeAnonymousConversionPayload({ eventName: "purchase", surface: "www" }).ok).toBe(false);
    expect(normalizeAnonymousConversionPayload({ eventName: "purchase", planSlug: "custom-plan" }).ok).toBe(false);
  });

  it("PII veya beklenmeyen alan taşıyan gövdeyi reddeder", () => {
    for (const key of ["email", "userId", "user_id", "ip", "userAgent", "cookie", "sessionId", "transactionId"]) {
      const parsed = normalizeAnonymousConversionPayload({ eventName: "purchase", [key]: "x" });
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.reason).toBe("unexpected_field");
    }
  });

  it("migration şeması kişisel korelasyon kolonu taşımaz ve RLS FORCE kapalıdır", () => {
    const sql = readFileSync(
      join(process.cwd(), "prisma/migrations/20261229140000_conversion_daily_counters/migration.sql"),
      "utf8",
    );
    const createBlock = sql.match(/CREATE TABLE "conversion_daily_counters" \(([\s\S]*?)\n\);/)?.[1] ?? "";
    expect(createBlock).toContain('"day_utc" DATE NOT NULL');
    expect(createBlock).toContain('"event_name" TEXT NOT NULL');
    expect(createBlock).toContain('"count" INTEGER NOT NULL');
    expect(createBlock).not.toMatch(/user|email|ip|agent|cookie|session|transaction/i);
    for (const value of [
      ...ANONYMOUS_CONVERSION_EVENT_NAMES,
      ...ANONYMOUS_CONVERSION_SURFACES,
      ...ANONYMOUS_CONVERSION_PLAN_SLUGS,
    ]) {
      expect(sql).toContain(`'${value}'`);
    }
    expect(sql).toContain('ALTER TABLE "conversion_daily_counters" ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('ALTER TABLE "conversion_daily_counters" FORCE ROW LEVEL SECURITY;');
  });

  it("kamu POST rate-limit kovasında ham IP değil tuzlu özet kullanır", () => {
    const route = readFileSync(join(process.cwd(), "app/api/metrics/event/route.ts"), "utf8");
    expect(route).toContain("hashGuestSubjectKey(resolveRequestIp(request))");
    expect(route).toContain("consumeHttpRateLimit");
    expect(route).not.toContain("applyHttpRateLimit");
  });

  it("POST geçerli olayı 202 kabul eder; ek PII alanını 400 ile reddeder", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://unit-test.invalid/db");
    const accepted = await POST(metricRequest({
      eventName: "free_tool_result",
      surface: "profit-audit",
    }));
    expect(accepted.status).toBe(202);
    expect(dbMock.executeRaw).toHaveBeenCalledTimes(1);

    const rejected = await POST(metricRequest({
      eventName: "free_tool_result",
      surface: "profit-audit",
      email: "kisi@example.com",
    }));
    expect(rejected.status).toBe(400);

    // purchase ancak PSP clearing sunucusunda yazılır; kamu ucu kritik metrik şişiremez.
    const forgedPurchase = await POST(metricRequest({ eventName: "purchase", surface: "checkout" }));
    expect(forgedPurchase.status).toBe(400);
  });

  it("sunucu-kritik olaylar tek geçişli gerçek yazım noktalarına bağlıdır", () => {
    const register = readFileSync(join(process.cwd(), "app/api/(kernel)/auth/register/route.ts"), "utf8");
    const engine = readFileSync(join(process.cwd(), "lib/tezgah/engine.ts"), "utf8");
    const webhook = readFileSync(join(process.cwd(), "lib/kernel/payments/paytr/webhook-settle.ts"), "utf8");
    const reconcile = readFileSync(join(process.cwd(), "lib/kernel/payments/paytr/reconcile.ts"), "utf8");
    expect(register).toContain('eventName: "sign_up"');
    expect(engine).toContain('eventName: "tezgah_first_output"');
    expect(webhook).toContain('cleared.becameCleared');
    expect(webhook).toContain('eventName: "purchase"');
    expect(reconcile).toContain('result.becameCleared');
    expect(reconcile).toContain('eventName: "purchase"');
  });

  it("sayaç yazımı DB/migration hatasında fail-open kalır", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://unit-test.invalid/db");
    dbMock.executeRaw.mockRejectedValueOnce(new Error("relation conversion_daily_counters does not exist"));
    await expect(recordAnonymousConversionEvent({ eventName: "purchase", surface: "checkout" })).resolves.toBeUndefined();
  });

  it("istemci yükü çerezsiz fetch ile yalnız izinli alanları gönderir", () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("window", {
      dispatchEvent: vi.fn(),
      fetch: fetchMock,
    });

    emitSemConversion("pricingCtaClick", {
      item_id: "commerce:starter",
      intent: "register",
      email: "sizinle@example.com",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/metrics/event");
    expect(init.credentials).toBe("omit");
    expect(JSON.parse(String(init.body))).toEqual({
      eventName: "pricing_cta_click",
      surface: "pricing",
      planSlug: "commerce-starter",
    });
    expect(String(init.body)).not.toContain("email");
  });

  it("kamu lead submit GA4 adını korurken sayaca generate_lead olarak düşer", () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("window", {
      dispatchEvent: vi.fn(),
      fetch: fetchMock,
    });

    emitSemConversion("leadSubmit", {
      source: "profit-audit",
      duplicate: false,
      lead_id: "lead-secret-id",
      email_status: "sent",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      eventName: "generate_lead",
      surface: "profit-audit",
    });
    expect(String(init.body)).not.toContain("lead-secret-id");
  });

  it("sunucu-kritik olaylar istemciden ikinci kez sayılmaz", () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("window", {
      dispatchEvent: vi.fn(),
      fetch: fetchMock,
    });

    emitSemConversion("register");
    emitSemConversion("purchase", { itemId: "commerce:starter" });
    emitSemConversion("tezgahFirstOutput", { tool: "ecommerce" });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
