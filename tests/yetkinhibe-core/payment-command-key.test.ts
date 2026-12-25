import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { requireRailV1IdempotencyKey } from "@/lib/kernel/http/v1-runtime-shield";
import {
  parseHibePaymentCommandKey,
  resolveHibeDossierCommandKey,
} from "@/lib/yetkinhibe/payment-command-key";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";
const FRESH_UUID = "22222222-2222-4222-8222-222222222222";

describe("YetkinHibe ödeme dönüşü dossier command-key mührü", () => {
  it("merchantOid biçimindeki odeme değeri Idempotency-Key adayı olamaz", () => {
    expect(parseHibePaymentCommandKey("TZG12345")).toBeNull();
    expect(resolveHibeDossierCommandKey("TZG12345", FRESH_UUID)).toBe(FRESH_UUID);
    expect(resolveHibeDossierCommandKey(null, FRESH_UUID)).toBe(FRESH_UUID);
  });

  it("geçerli UUID ödeme anahtarı korunur", () => {
    expect(parseHibePaymentCommandKey(VALID_UUID)).toBe(VALID_UUID);
    expect(resolveHibeDossierCommandKey(VALID_UUID, FRESH_UUID)).toBe(VALID_UUID);
  });

  it("odeme=TZG12345 dönüşünde üretilen taze UUID dossier API idempotency kapısından geçer", () => {
    const key = resolveHibeDossierCommandKey("TZG12345", FRESH_UUID);
    expect(key).toBe(FRESH_UUID);
    const guard = requireRailV1IdempotencyKey(
      new Request("http://localhost/api/tezgah/grant/dossier", {
        method: "POST",
        headers: { "Idempotency-Key": key },
      }),
      "req-payment-command-key-test",
    );
    expect(guard).toEqual({ ok: true, key: FRESH_UUID });
  });

  it("panel ve proje masası yalnız doğrulanmış UUID zincirini kullanır", () => {
    const page = readFileSync(join(process.cwd(), "app", "(kernel)", "panel", "hibe", "page.tsx"), "utf8");
    const desk = readFileSync(join(process.cwd(), "components", "hibe", "project-desk.tsx"), "utf8");
    expect(page).toContain("parseHibePaymentCommandKey(one(\"odeme\"))");
    expect(desk).toContain("resolveHibeDossierCommandKey(paymentCommandKey, freshDossierKey)");
    expect(desk).toContain('"Idempotency-Key": details ? dossierCommandKey : generateKey');
    expect(desk).not.toContain("paymentCommandKey ?? crypto.randomUUID()");
  });

  it("ödeme sonrası copy kullanıcıyı dosya üretim adımına yönlendirir", () => {
    const buy = readFileSync(join(process.cwd(), "components", "hibe", "grant-dossier-buy.tsx"), "utf8");
    expect(buy).toContain("Ödemen cüzdana işlendi; şimdi program bilgilerini tamamlayıp dosyanı üret.");
    expect(buy).not.toContain("Dosyan hazır olunca hesabında görünür");
  });
});
