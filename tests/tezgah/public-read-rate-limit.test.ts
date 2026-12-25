import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession } from "@/lib/kernel/auth/session";
import {
  consumeHttpRateLimit,
  HTTP_RATE_LIMITS,
  resetHttpRateLimitBucketsForTests,
  type HttpRateLimitConfig,
} from "@/lib/kernel/security/http-rate-limit";
import { resolveTezgahActor } from "@/lib/tezgah/guest-device";
import { loadTezgahOffers } from "@/lib/tezgah/offers";
import { peekTezgahQuota } from "@/lib/tezgah/quota";
import { GET as getOffers } from "@/app/api/tezgah/offers/route";
import { GET as getQuota } from "@/app/api/tezgah/quota/route";

vi.mock("@/lib/kernel/auth/session", () => ({
  requireSession: vi.fn(),
}));

vi.mock("@/lib/tezgah/guest-device", () => ({
  resolveTezgahActor: vi.fn(),
}));

vi.mock("@/lib/tezgah/offers", () => ({
  loadTezgahOffers: vi.fn(),
}));

vi.mock("@/lib/tezgah/quota", () => ({
  peekTezgahQuota: vi.fn(),
}));

const IP = "203.0.113.80";

function readRequest(path: string): Request {
  return new Request(`http://localhost${path}`, {
    headers: { "x-forwarded-for": IP },
  });
}

async function fillBucket(config: HttpRateLimitConfig): Promise<void> {
  for (let index = 0; index < config.limit; index += 1) {
    const result = await consumeHttpRateLimit(IP, config);
    expect(result.allowed).toBe(true);
  }
}

describe("Tezgâh public okuma uçları hız tavanı", () => {
  beforeEach(() => {
    resetHttpRateLimitBucketsForTests();
    vi.mocked(requireSession).mockReset();
    vi.mocked(resolveTezgahActor).mockReset();
    vi.mocked(loadTezgahOffers).mockReset();
    vi.mocked(peekTezgahQuota).mockReset();
  });

  it("60 istek / 10 dakika IP kovaları tanımlıdır", () => {
    expect(HTTP_RATE_LIMITS.tezgahQuotaReadIp).toMatchObject({
      keyPrefix: "tezgah-quota-read-ip",
      limit: 60,
      windowMs: 10 * 60_000,
    });
    expect(HTTP_RATE_LIMITS.tezgahOffersReadIp).toMatchObject({
      keyPrefix: "tezgah-offers-read-ip",
      limit: 60,
      windowMs: 10 * 60_000,
    });
  });

  it("quota kovası dolunca 429 döner; oturum, aktör ve kota okuması çalışmaz", async () => {
    await fillBucket(HTTP_RATE_LIMITS.tezgahQuotaReadIp);

    const response = await getQuota(readRequest("/api/tezgah/quota?tool=proposal"));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeTruthy();
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, data: null });
    expect(requireSession).not.toHaveBeenCalled();
    expect(resolveTezgahActor).not.toHaveBeenCalled();
    expect(peekTezgahQuota).not.toHaveBeenCalled();
  });

  it("offers kovası dolunca 429 döner; oturum ve katalog okuması çalışmaz", async () => {
    await fillBucket(HTTP_RATE_LIMITS.tezgahOffersReadIp);

    const response = await getOffers(readRequest("/api/tezgah/offers"));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeTruthy();
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, data: null });
    expect(requireSession).not.toHaveBeenCalled();
    expect(loadTezgahOffers).not.toHaveBeenCalled();
  });
});
