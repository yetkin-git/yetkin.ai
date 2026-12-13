import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  collectSupplierWebhookSecrets,
  parseSupplierWebhookAck,
  supplierWebhookAuthorized,
  supplierWebhookSignature,
} from "@/lib/commerce/supplier/forward";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";

const ROOT = process.cwd();

const mocks = vi.hoisted(() => ({
  forwardFindUnique: vi.fn(),
  forwardUpdate: vi.fn(),
  fulfillmentUpdate: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    supplierOrderForward: {
      findUnique: mocks.forwardFindUnique,
      update: mocks.forwardUpdate,
    },
    commerceFulfillmentOrder: {
      update: mocks.fulfillmentUpdate,
    },
  }),
}));

describe("tedarikçi ACK webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("route-auth-map webhook + web-only yazma satırı vardır", () => {
    expect(ROUTE_AUTH_MAP["/api/commerce/webhooks/supplier/[supplierId]"]).toBe("webhook");
    expect(ROUTE_AUTH_MAP["/api/commerce/stores/[storeId]/suppliers/stock-sync"]).toBe("session");
    expect(ROUTE_AUTH_MAP["/api/commerce/stores/[storeId]/suppliers/[linkId]"]).toBe("session");
    expect(ROUTE_AUTH_MAP["/api/commerce/stores/[storeId]/orders/[orderId]/forward-supplier"]).toBe(
      "session",
    );
    const paths = WEB_ONLY_WRITE_ROUTES.map((row) => row.path);
    expect(paths).toContain("/api/commerce/webhooks/supplier/[supplierId]");
    expect(paths).toContain("/api/commerce/stores/[storeId]/suppliers/stock-sync");
    expect(paths).toContain("/api/commerce/stores/[storeId]/suppliers/[linkId]");
    expect(paths).toContain("/api/commerce/stores/[storeId]/orders/[orderId]/forward-supplier");
  });

  it("route.ts auth=webhook export eder", () => {
    const source = readFileSync(
      join(ROOT, "app/api/commerce/webhooks/supplier/[supplierId]/route.ts"),
      "utf8",
    );
    expect(source).toContain('export const auth = "webhook"');
  });

  it("secret yoksa fail-closed", () => {
    const closed = collectSupplierWebhookSecrets({
      supplierId: "sup-1",
      orderWebhookSeal: "",
      env: { ...process.env, COMMERCE_SUPPLIER_WEBHOOK_SECRET: "" },
    });
    expect(closed.ok).toBe(false);
  });

  it("imza doğrulaması geçer / geçmez", () => {
    const secret = "supplier-secret-value";
    const body = JSON.stringify({ fulfillmentOrderId: "ord-1", cargoTrackingCode: "TRK-9" });
    const signature = supplierWebhookSignature(secret, body);
    expect(supplierWebhookAuthorized([secret], body, signature, "")).toBe(true);
    expect(supplierWebhookAuthorized([secret], body, "deadbeef", "")).toBe(false);
    expect(supplierWebhookAuthorized([secret], body, "", secret)).toBe(true);
    expect(supplierWebhookAuthorized([secret], body, "", "")).toBe(false);
  });

  it("ACK gövdesi fulfillmentOrderId + kargo kodu okur", () => {
    const ok = parseSupplierWebhookAck({
      fulfillmentOrderId: "ord-1",
      cargoTrackingCode: "YT123",
      externalAckRef: "ack-7",
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value).toMatchObject({
        fulfillmentOrderId: "ord-1",
        cargoTrackingCode: "YT123",
        externalAckRef: "ack-7",
      });
    }
    expect(parseSupplierWebhookAck({}).ok).toBe(false);
  });

  it("ACK forward’u ACKED yapar ve kargo kodunu fulfillment’a yazar", async () => {
    mocks.forwardFindUnique.mockResolvedValue({
      id: "fwd-1",
      storeId: "store-1",
      supplierId: "sup-1",
      fulfillmentOrderId: "ord-1",
      linkId: null,
      status: "SENT",
      payloadJson: "{}",
      attemptCount: 1,
      lastError: "",
      externalAckRef: "",
      cargoTrackingCode: "",
      sentAt: new Date(),
      ackedAt: null,
      createdAt: new Date(),
    });
    mocks.forwardUpdate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "fwd-1",
      storeId: "store-1",
      supplierId: "sup-1",
      fulfillmentOrderId: "ord-1",
      linkId: null,
      status: data.status,
      payloadJson: "{}",
      attemptCount: 1,
      lastError: "",
      externalAckRef: data.externalAckRef,
      cargoTrackingCode: data.cargoTrackingCode,
      sentAt: new Date(),
      ackedAt: data.ackedAt,
      createdAt: new Date(),
    }));
    mocks.fulfillmentUpdate.mockResolvedValue({});

    const { ackSupplierOrderForward } = await import("@/lib/commerce/supplier/forward");
    const result = await ackSupplierOrderForward({
      supplierId: "sup-1",
      fulfillmentOrderId: "ord-1",
      externalAckRef: "ack-1",
      cargoTrackingCode: "TRK-42",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.forward.status).toBe("ACKED");
    expect(result.data.forward.cargoTrackingCode).toBe("TRK-42");
    expect(mocks.fulfillmentUpdate).toHaveBeenCalledWith({
      where: { id: "ord-1" },
      data: { cargoTrackingCode: "TRK-42" },
    });
  });
});
