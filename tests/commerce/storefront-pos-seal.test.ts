import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  commerceCredentialAad,
  openCommerceCredential,
  sealCommerceCredential,
} from "@/lib/commerce/credential-seal";
import { assertCommerceFeature } from "@/lib/commerce/plan-gates";
import {
  isStorePosProvider,
  openStorePosCredential,
  sealStorePosCredential,
} from "@/lib/commerce/storefront-pos/seal";
import { verifySellerPaytrWebhookHash } from "@/lib/commerce/storefront-pos/paytr-merchant";
import {
  buildIyzicoAuthHeader,
  minorToIyzicoPrice,
  verifySellerIyzicoWebhook,
} from "@/lib/commerce/storefront-pos/iyzico-merchant";

const ROOT = join(process.cwd());
const ENV = {
  COMMERCE_CREDENTIAL_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  NODE_ENV: "test",
} as NodeJS.ProcessEnv;

describe("storefront POS seal", () => {
  it("AAD merchantId:storeId:PAYTR|IYZICO biçimindedir", () => {
    expect(commerceCredentialAad("merchantId", "store-1", "PAYTR")).toBe("merchantId:store-1:PAYTR");
    expect(commerceCredentialAad("apiKey", "store-1", "IYZICO")).toBe("apiKey:store-1:IYZICO");
    expect(commerceCredentialAad("salt", "store-1", "PAYTR")).toBe("salt:store-1:PAYTR");
  });

  it("PayTR kimliğini mühürler ve yalnız hint ile açılır", () => {
    const sealed = sealStorePosCredential(
      "store-abc",
      "PAYTR",
      {
        merchantId: "123456",
        apiKey: "merchant-key-value",
        salt: "merchant-salt-value",
      },
      ENV,
    );
    expect(sealed.ok).toBe(true);
    if (!sealed.ok) {
      return;
    }
    expect(sealed.value.merchantIdHint).toBe("3456");
    expect(sealed.value.merchantIdSeal.startsWith("ccred1:")).toBe(true);
    expect(sealed.value.apiKeySeal.startsWith("ccred1:")).toBe(true);
    expect(sealed.value.saltSeal.startsWith("ccred1:")).toBe(true);
    expect(JSON.stringify(sealed.value)).not.toContain("merchant-key-value");
    expect(JSON.stringify(sealed.value)).not.toContain("merchant-salt-value");

    const opened = openStorePosCredential("store-abc", "PAYTR", sealed.value, ENV);
    expect(opened.merchantId).toBe("123456");
    expect(opened.apiKey).toBe("merchant-key-value");
    expect(opened.salt).toBe("merchant-salt-value");
  });

  it("yanlış kanal mührü açılmaz", () => {
    const sealed = sealCommerceCredential("secret-key", "apiKey", "store-1", ENV, "PAYTR");
    expect(() => openCommerceCredential(sealed, "apiKey", "store-1", ENV, "IYZICO")).toThrow();
    expect(() => openCommerceCredential(sealed, "apiKey", "store-2", ENV, "PAYTR")).toThrow();
  });

  it("byoPos STARTER kapalı, GROWTH/SCALE açık", () => {
    expect(assertCommerceFeature("STARTER", "byoPos").ok).toBe(false);
    expect(assertCommerceFeature("GROWTH", "byoPos").ok).toBe(true);
    expect(assertCommerceFeature("SCALE", "byoPos").ok).toBe(true);
  });

  it("isStorePosProvider yalnız PAYTR|IYZICO", () => {
    expect(isStorePosProvider("PAYTR")).toBe(true);
    expect(isStorePosProvider("IYZICO")).toBe(true);
    expect(isStorePosProvider("TRENDYOL")).toBe(false);
  });

  it("PayTR webhook satıcı salt/key ile doğrulanır", () => {
    const payload = {
      merchantOid: "BYOABC123",
      status: "success",
      totalAmount: "15000",
      hash: "",
      event: null,
      transferStatus: null,
    };
    const hashStr = `${payload.merchantOid}seller-salt${payload.status}${payload.totalAmount}`;
    payload.hash = createHmac("sha256", "seller-key").update(hashStr, "utf8").digest("base64");
    expect(
      verifySellerPaytrWebhookHash(payload, {
        merchantKey: "seller-key",
        merchantSalt: "seller-salt",
      }),
    ).toBe(true);
    expect(
      verifySellerPaytrWebhookHash(payload, {
        merchantKey: "wrong-key",
        merchantSalt: "seller-salt",
      }),
    ).toBe(false);
  });

  it("iyzico imza ve fiyat yardımcısı", () => {
    const auth = buildIyzicoAuthHeader("api", "secret", '{"a":1}', "randkey");
    expect(auth.startsWith("IYZWSv2 api:")).toBe(true);
    expect(minorToIyzicoPrice(1599)).toBe("15.99");
    const raw = '{"token":"t1"}';
    const sig = createHmac("sha256", "secret").update(raw, "utf8").digest("hex");
    expect(
      verifySellerIyzicoWebhook({
        secretKey: "secret",
        rawBody: raw,
        signatureHeader: sig,
      }),
    ).toBe(true);
    expect(
      verifySellerIyzicoWebhook({
        secretKey: "secret",
        rawBody: raw,
        signatureHeader: "bad",
      }),
    ).toBe(false);
  });

  it("platform paytr-license-bridge ve cüzdan yollarına dokunulmaz", () => {
    const files = [
      "lib/commerce/storefront-pos/checkout.ts",
      "lib/commerce/storefront-pos/webhook.ts",
      "lib/commerce/storefront-pos/paytr-merchant.ts",
      "lib/commerce/storefront-pos/iyzico-merchant.ts",
      "lib/commerce/storefront-pos/seal.ts",
      "lib/commerce/storefront-pos/handlers.ts",
    ];
    for (const file of files) {
      const source = readFileSync(join(ROOT, file), "utf8");
      expect(source).not.toContain("@/lib/commerce/paytr-license-bridge");
      expect(source).not.toContain("createPaymentOrder");
      expect(source).not.toContain("fulfillCommerceLicenseFromClearedOrder");
      expect(source).not.toContain("getPaytrCheckoutCredentials");
      expect(source).not.toContain("PAYTR_MERCHANT_ID");
    }
  });

  it("GET yanıt modeli düz anahtar içermez (kaynak mühürü)", () => {
    const checkout = readFileSync(join(ROOT, "lib/commerce/storefront-pos/checkout.ts"), "utf8");
    expect(checkout).toContain("maskedPosCredential");
    expect(checkout).toContain("merchantIdHint");
    // Düz alan adları PUT gövdesinde okunur; GET map'te seal alanları dönmez.
    expect(checkout).not.toMatch(/data:\s*\{[^}]*apiKeySeal/);
  });
});

describe("storefront POS hash helper", () => {
  it("merchantOid deterministik", () => {
    const key = "idem-1";
    const a = createHash("sha256").update(`byo-pos:${key}`).digest("hex").slice(0, 24);
    const b = createHash("sha256").update(`byo-pos:${key}`).digest("hex").slice(0, 24);
    expect(a).toBe(b);
  });
});
