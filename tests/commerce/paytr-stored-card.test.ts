import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chargeStoredPaytrCard } from "@/lib/commerce/paytr-stored-card";

const INPUT = {
  merchantOid: "RNTEST1",
  email: "owner@example.com",
  userIp: "85.105.141.10",
  amountMinor: 9_900,
  utoken: "utok-1",
  ctoken: "ctok-1",
} as const;

beforeEach(() => {
  vi.stubEnv("PAYTR_MERCHANT_ID", "merchant-1");
  vi.stubEnv("PAYTR_MERCHANT_KEY", "merchant-key");
  vi.stubEnv("PAYTR_MERCHANT_SALT", "merchant-salt");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("PayTR kayıtlı kart sonuç ayrımı", () => {
  it("token eksikliği, kimlik eksikliği, ağ hatası ve sağlayıcı reddi ayrı sınıflanır", async () => {
    await expect(chargeStoredPaytrCard({ ...INPUT, utoken: " " })).resolves.toEqual({
      ok: false,
      reason: "missing_tokens",
    });

    vi.stubEnv("PAYTR_MERCHANT_KEY", "");
    await expect(chargeStoredPaytrCard(INPUT)).resolves.toEqual({
      ok: false,
      reason: "missing_credentials",
    });
    vi.stubEnv("PAYTR_MERCHANT_KEY", "merchant-key");

    const networkFetch = vi.fn(async () => {
      throw new Error("socket closed");
    }) as unknown as typeof fetch;
    await expect(chargeStoredPaytrCard(INPUT, networkFetch)).resolves.toEqual({
      ok: false,
      reason: "network_error",
    });

    const rejectedFetch = vi.fn(async () =>
      new Response(JSON.stringify({ status: "failed" }), { status: 200 }),
    ) as unknown as typeof fetch;
    await expect(chargeStoredPaytrCard(INPUT, rejectedFetch)).resolves.toEqual({
      ok: false,
      reason: "provider_rejected",
    });

    const malformedFetch = vi.fn(async () => new Response("not-json", { status: 200 })) as unknown as typeof fetch;
    await expect(chargeStoredPaytrCard(INPUT, malformedFetch)).resolves.toEqual({
      ok: false,
      reason: "provider_rejected",
    });

    const okFetch = vi.fn(async () =>
      new Response(JSON.stringify({ status: "success" }), { status: 200 }),
    ) as unknown as typeof fetch;
    await expect(chargeStoredPaytrCard(INPUT, okFetch)).resolves.toEqual({ ok: true });
  });
});
