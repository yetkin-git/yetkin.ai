import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  applyHttpRateLimit,
  consumeHttpRateLimit,
  HTTP_RATE_LIMITS,
  matchEdgeRateLimit,
  resetHttpRateLimitBucketsForTests,
  resolveRequestIp,
} from "@/lib/kernel/security/http-rate-limit";
import {
  createFailClosedRateLimitPort,
  createInMemoryRateLimitPort,
} from "@/lib/kernel/security/rate-limit-port";
import {
  classifyRateLimitStore,
  resolveRateLimitPort,
  resolveRateLimitRedisRestCredentials,
} from "@/lib/kernel/security/rate-limit-runtime";
import { createRedisRestRateLimitPort } from "@/lib/kernel/security/redis-rate-limit-port";
import { UNKNOWN_REQUEST_IP } from "@/lib/kernel/security/trusted-proxy";

describe("HTTP hız tavanı", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetHttpRateLimitBucketsForTests();
  });

  it("limit dolunca allowed false ve Retry-After basar", async () => {
    const config = { keyPrefix: "test", limit: 2, windowMs: 60_000 };
    expect((await consumeHttpRateLimit("ip-1", config, 1_000)).allowed).toBe(true);
    expect((await consumeHttpRateLimit("ip-1", config, 1_001)).allowed).toBe(true);
    const denied = await consumeHttpRateLimit("ip-1", config, 1_002);
    expect(denied.allowed).toBe(false);
    expect(denied.headers["Retry-After"]).toBeTruthy();
  });

  it("farklı kimlikler ayrı kova kullanır", async () => {
    const config = { keyPrefix: "test", limit: 1, windowMs: 60_000 };
    expect((await consumeHttpRateLimit("a", config, 1_000)).allowed).toBe(true);
    expect((await consumeHttpRateLimit("b", config, 1_000)).allowed).toBe(true);
    expect((await consumeHttpRateLimit("a", config, 1_001)).allowed).toBe(false);
  });

  it("kenar POST top-up ve /api/auth/* eşler; OPTIONS eşlemez", () => {
    expect(matchEdgeRateLimit("/api/wallet/top-up", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.walletTopUpIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/v1/wallet/top-up", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.walletTopUpIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/v1/auth/session", "GET")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.authIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/tezgah/checkout", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.checkoutIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/junior-pilot/checkout", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.checkoutIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/commerce/stores/store-1/subscription", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.checkoutIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/commerce/stores/store-1/subscription", "DELETE")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.checkoutIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/v1/tezgah/checkout", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.checkoutIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/wallet/top-up", "GET")).toBeNull();
    expect(matchEdgeRateLimit("/api/auth/session", "GET")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.authIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/auth/login", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.authIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/auth/logout", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.authIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/auth/session", "OPTIONS")).toBeNull();
    expect(matchEdgeRateLimit("/api/studio/generate", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.llmIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/ai/chat", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.llmIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/v1/studio/generate", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.llmIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/academy/courses/c1/purchase", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.financialMutationIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/freelancer/jobs/j1/accept", "POST")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.financialMutationIp.keyPrefix,
    );
    expect(matchEdgeRateLimit("/api/studio/generate", "GET")).toBeNull();
    expect(matchEdgeRateLimit("/api/metrics/event", "POST")).toBeNull();
    expect(HTTP_RATE_LIMITS.metricsEventIpHash.keyPrefix).toBe("metrics-event-ip-hash");
    expect(matchEdgeRateLimit("/api/admin/funnel", "GET")?.keyPrefix).toBe(
      HTTP_RATE_LIMITS.adminIp.keyPrefix,
    );
    expect(HTTP_RATE_LIMITS.adminIp.limit).toBe(20);
  });

  it("applyHttpRateLimit IP + kullanıcı kimliğini birleştirir", async () => {
    const request = new Request("http://localhost/api/wallet/top-up", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.9" },
    });
    const first = await applyHttpRateLimit(
      request,
      { keyPrefix: "u", limit: 1, windowMs: 60_000 },
      "user-1",
    );
    const second = await applyHttpRateLimit(
      request,
      { keyPrefix: "u", limit: 1, windowMs: 60_000 },
      "user-1",
    );
    const otherUser = await applyHttpRateLimit(
      request,
      { keyPrefix: "u", limit: 1, windowMs: 60_000 },
      "user-2",
    );
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(false);
    expect(otherUser.allowed).toBe(true);
  });

  it("X-Forwarded-For spoof solda kalır; trusted hop sağdaki IP'yi alır", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    const spoofed = new Request("http://localhost/api/wallet/top-up", {
      headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.9" },
    });
    expect(resolveRequestIp(spoofed)).toBe("203.0.113.9");

    const first = await applyHttpRateLimit(spoofed, { keyPrefix: "xff", limit: 1, windowMs: 60_000 });
    const sameClient = new Request("http://localhost/api/wallet/top-up", {
      headers: { "x-forwarded-for": "8.8.8.8, 203.0.113.9" },
    });
    const second = await applyHttpRateLimit(sameClient, {
      keyPrefix: "xff",
      limit: 1,
      windowMs: 60_000,
    });
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(false);
  });

  it("TRUSTED_PROXY_HOPS=0 iken XFF yok sayılır", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
    const request = new Request("http://localhost/api/auth/logout", {
      headers: { "x-forwarded-for": "198.51.100.1" },
    });
    expect(resolveRequestIp(request)).toBe(UNKNOWN_REQUEST_IP);
  });

  it("TRUSTED_PROXY_HOPS=2 Cloudflare+Vercel zincirinde müşteri IPv4 alınır", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    const dualHop = new Request("http://localhost/api/wallet/top-up", {
      headers: { "x-forwarded-for": "203.0.113.50, 104.16.1.1" },
    });
    expect(resolveRequestIp(dualHop)).toBe("203.0.113.50");

    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    expect(resolveRequestIp(dualHop)).toBe("104.16.1.1");
  });
});

describe("RateLimitPort", () => {
  it("süreç-içi bellek kovaları birbirine sızmaz", async () => {
    const a = createInMemoryRateLimitPort();
    const b = createInMemoryRateLimitPort();
    const window = { keyPrefix: "port", limit: 1, windowMs: 60_000 };
    expect((await a.consume("x", window, 1_000)).allowed).toBe(true);
    expect((await a.consume("x", window, 1_001)).allowed).toBe(false);
    expect((await b.consume("x", window, 1_001)).allowed).toBe(true);
  });

  it("taşmada tüm haritayı silmez; en eski kovayı düşürür", async () => {
    const port = createInMemoryRateLimitPort(2);
    const window = { keyPrefix: "lru", limit: 5, windowMs: 60_000 };
    expect((await port.consume("a", window, 1_000)).remaining).toBe(4);
    expect((await port.consume("a", window, 1_001)).remaining).toBe(3);
    expect((await port.consume("b", window, 1_002)).remaining).toBe(4);
    expect((await port.consume("c", window, 1_003)).remaining).toBe(4);
    const stillB = await port.consume("b", window, 1_004);
    expect(stillB.remaining).toBe(3);
    const freshA = await port.consume("a", window, 1_005);
    expect(freshA.remaining).toBe(4);
  });

  it("dış önbellek istemcisi hız tavanı portuna ve kenar bağlayıcısına girmez", () => {
    const root = process.cwd();
    const banned = [
      /from\s+["']ioredis["']/,
      /from\s+["']redis["']/,
      /from\s+["']@upstash\/redis["']/,
      /require\(\s*["']ioredis["']\s*\)/,
      /require\(\s*["']redis["']\s*\)/,
    ];
    for (const relative of [
      "lib/kernel/security/rate-limit-port.ts",
      "lib/kernel/security/http-rate-limit.ts",
    ]) {
      const source = readFileSync(join(root, relative), "utf8");
      for (const pattern of banned) {
        expect(source, `${relative} ${pattern}`).not.toMatch(pattern);
      }
    }
    const runtime = readFileSync(join(root, "lib/kernel/security/http-rate-limit.ts"), "utf8");
    expect(runtime).toContain("resolveRateLimitPort");
    expect(runtime).not.toContain("createInMemoryRateLimitPort");
  });

  it("kısmi Redis config fail-closed; boş config bellek", async () => {
    const window = { keyPrefix: "fc", limit: 8, windowMs: 60_000 };
    const closed = createFailClosedRateLimitPort();
    expect((await closed.consume("a", window)).allowed).toBe(false);

    const partial = resolveRateLimitPort({
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
    });
    expect((await partial.consume("a", window)).allowed).toBe(false);

    const memory = resolveRateLimitPort({});
    expect((await memory.consume("a", window)).allowed).toBe(true);
    expect(classifyRateLimitStore({})).toBe("in-process-single-node");
    expect(
      classifyRateLimitStore({
        RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
        RATE_LIMIT_REDIS_REST_TOKEN: "token",
      }),
    ).toBe("redis-rest");
    expect(
      classifyRateLimitStore({ RATE_LIMIT_REDIS_REST_TOKEN: "token" }),
    ).toBe("fail-closed-partial");
  });

  it("RATE_LIMIT boşken tam KV çifti dağıtık moda düşer; kısmi/karışık güvenli kalır", async () => {
    const window = { keyPrefix: "kv-fb", limit: 8, windowMs: 60_000 };

    expect(
      classifyRateLimitStore({
        KV_REST_API_URL: "https://kv.example.upstash.io",
        KV_REST_API_TOKEN: "kv-token",
      }),
    ).toBe("redis-rest");
    expect(
      resolveRateLimitRedisRestCredentials({
        KV_REST_API_URL: "https://kv.example.upstash.io",
        KV_REST_API_TOKEN: "kv-token",
      }),
    ).toEqual({
      restUrl: "https://kv.example.upstash.io",
      token: "kv-token",
      source: "kv",
    });

    // RATE_LIMIT tam dolu → KV yedek kullanılmaz.
    expect(
      resolveRateLimitRedisRestCredentials({
        RATE_LIMIT_REDIS_REST_URL: "https://rate.example.upstash.io",
        RATE_LIMIT_REDIS_REST_TOKEN: "rate-token",
        KV_REST_API_URL: "https://kv.example.upstash.io",
        KV_REST_API_TOKEN: "kv-token",
      }),
    ).toEqual({
      restUrl: "https://rate.example.upstash.io",
      token: "rate-token",
      source: "rate-limit",
    });

    // Kısmi RATE_LIMIT, dolu KV ile tamamlanmaz (kaynak karıştırmak yasak).
    expect(
      classifyRateLimitStore({
        RATE_LIMIT_REDIS_REST_URL: "https://rate.example.upstash.io",
        KV_REST_API_URL: "https://kv.example.upstash.io",
        KV_REST_API_TOKEN: "kv-token",
      }),
    ).toBe("fail-closed-partial");
    const mixedPartial = resolveRateLimitPort({
      RATE_LIMIT_REDIS_REST_TOKEN: "rate-token",
      KV_REST_API_URL: "https://kv.example.upstash.io",
      KV_REST_API_TOKEN: "kv-token",
    });
    expect((await mixedPartial.consume("a", window)).allowed).toBe(false);

    // Kısmi KV de fail-closed.
    expect(
      classifyRateLimitStore({ KV_REST_API_URL: "https://kv.example.upstash.io" }),
    ).toBe("fail-closed-partial");
    const kvPartial = resolveRateLimitPort({
      KV_REST_API_TOKEN: "kv-token",
    });
    expect((await kvPartial.consume("a", window)).allowed).toBe(false);
  });

  it("Redis REST 5xx veya ağ hatasında belleğe düşmez", async () => {
    const window = { keyPrefix: "redis", limit: 8, windowMs: 60_000 };
    const down = createRedisRestRateLimitPort({
      restUrl: "https://example.upstash.io",
      token: "lab-token",
      fetchImpl: async () => new Response("down", { status: 503 }),
    });
    expect((await down.consume("a", window)).allowed).toBe(false);

    const boom = createRedisRestRateLimitPort({
      restUrl: "https://example.upstash.io",
      token: "lab-token",
      fetchImpl: async () => {
        throw new Error("network");
      },
    });
    expect((await boom.consume("a", window)).allowed).toBe(false);
  });

  it("Upstash pipeline {result} sayacını okur; nesneyi dizi sanıp reddetmez", async () => {
    const window = { keyPrefix: "redis-obj", limit: 1, windowMs: 60_000 };
    let calls = 0;
    const port = createRedisRestRateLimitPort({
      restUrl: "https://example.upstash.io",
      token: "lab-token",
      fetchImpl: async () => {
        calls += 1;
        return new Response(JSON.stringify([{ result: calls }, { result: 1 }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });
    const first = await port.consume("a", window);
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(0);
    const denied = await port.consume("a", window);
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSec).toBe(60);
  });

  it("RET kovası Redis ağ/5xx yolunda süreç-içi pencereye düşer", async () => {
    const unsub = HTTP_RATE_LIMITS.outreachUnsubscribeIp;
    const boom = createRedisRestRateLimitPort({
      restUrl: "https://example.upstash.io",
      token: "lab-token",
      fetchImpl: async () => {
        throw new Error("network");
      },
    });
    expect((await boom.consume("person", unsub, 1_000)).allowed).toBe(true);
    for (let i = 1; i < unsub.limit; i += 1) {
      expect((await boom.consume("person", unsub, 1_000 + i)).allowed).toBe(true);
    }
    const denied = await boom.consume("person", unsub, 2_000);
    expect(denied.allowed).toBe(false);
    expect(denied.limit).toBe(unsub.limit);

    const down = createRedisRestRateLimitPort({
      restUrl: "https://example.upstash.io",
      token: "lab-token",
      fetchImpl: async () => new Response("down", { status: 503 }),
    });
    expect((await down.consume("person", unsub, 5_000)).allowed).toBe(true);
    expect((await down.consume("other", unsub, 5_000)).allowed).toBe(true);
  });

  it("RET kovası Redis sayacı doluysa belleğe kaçmaz", async () => {
    const window = { ...HTTP_RATE_LIMITS.outreachUnsubscribeIp, limit: 1 };
    const port = createRedisRestRateLimitPort({
      restUrl: "https://example.upstash.io",
      token: "lab-token",
      fetchImpl: async () =>
        new Response(JSON.stringify([{ result: 5 }, { result: 1 }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    });
    const denied = await port.consume("a", window);
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSec).toBe(600);
  });

  it("kısmi Redis env RET kovasını süreç-içi pencereye indirir", async () => {
    const partial = resolveRateLimitPort({
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
    });
    const unsub = HTTP_RATE_LIMITS.outreachUnsubscribeIp;
    expect((await partial.consume("a", { keyPrefix: "fc", limit: 8, windowMs: 60_000 })).allowed).toBe(
      false,
    );
    expect((await partial.consume("person", unsub, 1_000)).allowed).toBe(true);
    expect(matchEdgeRateLimit("/api/outreach/unsubscribe", "GET")?.keyPrefix).toBe(unsub.keyPrefix);
  });

  it("Redis REST INCR sayacı limiti uygular", async () => {
    const window = { keyPrefix: "redis-ok", limit: 1, windowMs: 60_000 };
    let calls = 0;
    const port = createRedisRestRateLimitPort({
      restUrl: "https://example.upstash.io",
      token: "lab-token",
      fetchImpl: async () => {
        calls += 1;
        return new Response(JSON.stringify([[null, calls], [null, 1]]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });
    expect((await port.consume("a", window)).allowed).toBe(true);
    expect((await port.consume("a", window)).allowed).toBe(false);
  });
});
