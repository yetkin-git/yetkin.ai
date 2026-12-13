import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sealStorePosCredential } from "@/lib/commerce/storefront-pos/seal";
import { verifySellerPaytrWebhookHash } from "@/lib/commerce/storefront-pos/paytr-merchant";

const ROOT = join(process.cwd());
const ENV = {
  COMMERCE_CREDENTIAL_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  NODE_ENV: "test",
} as NodeJS.ProcessEnv;

const mocks = vi.hoisted(() => ({
  findOrder: vi.fn(),
  findPos: vi.fn(),
  updateOrder: vi.fn(),
  commitStock: vi.fn(),
  autoForward: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    commerceFulfillmentOrder: {
      findFirst: mocks.findOrder,
      update: mocks.updateOrder,
    },
    commerceStorePosCredential: {
      findUnique: mocks.findPos,
    },
  }),
}));

vi.mock("@/lib/commerce/channel-stock-prisma", () => ({
  commitChannelOrderPrisma: mocks.commitStock,
}));

vi.mock("@/lib/commerce/supplier/forward", () => ({
  autoForwardSuppliersForFulfillment: mocks.autoForward,
}));

describe("storefront POS webhook", () => {
  beforeEach(() => {
    mocks.findOrder.mockReset();
    mocks.findPos.mockReset();
    mocks.updateOrder.mockReset();
    mocks.commitStock.mockReset();
    mocks.autoForward.mockReset();
  });

  it("sahte PayTR imzası 401", async () => {
    const sealed = sealStorePosCredential(
      "store-1",
      "PAYTR",
      {
        merchantId: "999001",
        apiKey: "real-key",
        salt: "real-salt",
      },
      ENV,
    );
    expect(sealed.ok).toBe(true);
    if (!sealed.ok) {
      return;
    }
    mocks.findOrder.mockResolvedValue({
      id: "ord-1",
      storeId: "store-1",
      status: "NEW",
      totalMinor: 15_000,
      externalOrderNo: "BYOTESTOID",
      customerName: "Ali",
      shippingAddress: "Adres",
      itemsJson: [{ sku: "SKU1", title: "Ürün", variant: "SKU1", quantity: 1 }],
      store: { ownerUserId: "user-1" },
    });
    mocks.findPos.mockResolvedValue({
      storeId: "store-1",
      provider: "PAYTR",
      ...sealed.value,
      status: "CONNECTED",
      lastError: "",
    });

    const { handleStorefrontPosWebhook } = await import("@/lib/commerce/storefront-pos/webhook");
    const raw = new URLSearchParams({
      merchant_oid: "BYOTESTOID",
      status: "success",
      total_amount: "15000",
      hash: "forged-hash-value==============",
    }).toString();
    const result = await handleStorefrontPosWebhook(
      "paytr",
      new Request("https://yetkin.ai/api/commerce/webhooks/storefront-pos/paytr", {
        method: "POST",
        body: raw,
        headers: { "content-type": "application/x-www-form-urlencoded" },
      }),
      ENV,
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.status).toBe(401);
    expect(mocks.updateOrder).not.toHaveBeenCalled();
    expect(mocks.commitStock).not.toHaveBeenCalled();
  });

  it("geçerli imza PREPARED + stok + mükerrer idempotent", async () => {
    const sealed = sealStorePosCredential(
      "store-1",
      "PAYTR",
      {
        merchantId: "999001",
        apiKey: "real-key",
        salt: "real-salt",
      },
      ENV,
    );
    expect(sealed.ok).toBe(true);
    if (!sealed.ok) {
      return;
    }
    const order = {
      id: "ord-1",
      storeId: "store-1",
      status: "NEW",
      totalMinor: 15_000,
      externalOrderNo: "BYOTESTOID",
      customerName: "Ali",
      shippingAddress: "Adres satırı",
      itemsJson: [{ sku: "SKU1", title: "Ürün", variant: "SKU1", quantity: 2 }],
      store: { ownerUserId: "user-1" },
    };
    mocks.findOrder.mockResolvedValue(order);
    mocks.findPos.mockResolvedValue({
      storeId: "store-1",
      provider: "PAYTR",
      ...sealed.value,
      status: "CONNECTED",
      lastError: "",
    });
    mocks.updateOrder.mockResolvedValue({});
    mocks.commitStock.mockResolvedValue({ ok: true, replayed: false });
    mocks.autoForward.mockResolvedValue([]);

    const hashStr = `BYOTESTOIDreal-saltsuccess15000`;
    const hash = createHmac("sha256", "real-key").update(hashStr, "utf8").digest("base64");
    expect(
      verifySellerPaytrWebhookHash(
        {
          merchantOid: "BYOTESTOID",
          status: "success",
          totalAmount: "15000",
          hash,
          event: null,
          transferStatus: null,
        },
        { merchantKey: "real-key", merchantSalt: "real-salt" },
      ),
    ).toBe(true);

    const { handleStorefrontPosWebhook } = await import("@/lib/commerce/storefront-pos/webhook");
    const raw = new URLSearchParams({
      merchant_oid: "BYOTESTOID",
      status: "success",
      total_amount: "15000",
      hash,
    }).toString();
    const first = await handleStorefrontPosWebhook(
      "paytr",
      new Request("https://yetkin.ai/hook", { method: "POST", body: raw }),
      ENV,
    );
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }
    expect(first.status).toBe("PREPARED");
    expect(first.replayed).toBe(false);
    expect(first.platformWalletTouched).toBe(false);
    expect(mocks.updateOrder).toHaveBeenCalled();
    expect(mocks.commitStock).toHaveBeenCalled();

    mocks.findOrder.mockResolvedValue({ ...order, status: "PREPARED" });
    const second = await handleStorefrontPosWebhook(
      "paytr",
      new Request("https://yetkin.ai/hook", { method: "POST", body: raw }),
      ENV,
    );
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(second.replayed).toBe(true);
    expect(second.stockMutated).toBe(false);
  });

  it("platform PayTR lisans/cüzdan yollarına dokunulmaz (negatif)", () => {
    const webhook = readFileSync(join(ROOT, "lib/commerce/storefront-pos/webhook.ts"), "utf8");
    const route = readFileSync(
      join(ROOT, "app/api/commerce/webhooks/storefront-pos/[provider]/route.ts"),
      "utf8",
    );
    for (const source of [webhook, route]) {
      expect(source).not.toContain("@/lib/commerce/paytr-license-bridge");
      expect(source).not.toContain("createPaymentOrder");
      expect(source).not.toContain("fulfillCommerceLicenseFromClearedOrder");
      expect(source).not.toContain("ledgerCredit");
      expect(source).not.toContain("getPaytrCheckoutCredentials");
      expect(source).not.toContain("PAYTR_MERCHANT_ID");
    }
    expect(route).toContain('auth = "webhook"');
    expect(webhook).toContain("platformWalletTouched: false");
  });
});
