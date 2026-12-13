import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();

const mocks = vi.hoisted(() => ({
  storeFindFirst: vi.fn(),
  subscriptionFindUnique: vi.fn(),
  orderFindFirst: vi.fn(),
  productFindMany: vi.fn(),
  linkFindMany: vi.fn(),
  forwardFindUnique: vi.fn(),
  forwardCreate: vi.fn(),
  forwardFindFirst: vi.fn(),
  forwardUpdate: vi.fn(),
  supplierFindFirst: vi.fn(),
  inboxCreate: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => ({
    commerceStore: { findFirst: mocks.storeFindFirst },
    commerceSubscription: { findUnique: mocks.subscriptionFindUnique },
    commerceFulfillmentOrder: { findFirst: mocks.orderFindFirst },
    commerceProduct: { findMany: mocks.productFindMany },
    storeSupplierLink: { findMany: mocks.linkFindMany },
    supplierOrderForward: {
      findUnique: mocks.forwardFindUnique,
      findFirst: mocks.forwardFindFirst,
      create: mocks.forwardCreate,
      update: mocks.forwardUpdate,
    },
    supplierProfile: { findFirst: mocks.supplierFindFirst },
    commerceInboxEntry: { create: mocks.inboxCreate },
  }),
}));

vi.mock("@/lib/commerce/subscription-prisma", () => ({
  createPrismaCommerceSubscriptionStore: () => ({
    findByStoreId: mocks.subscriptionFindUnique,
  }),
}));

vi.mock("@/lib/commerce/subscription", () => ({
  commerceLicenseActive: (row: { status?: string } | null) =>
    row != null && (row.status === "ACTIVE" || row.status === "TRIALING"),
}));

const OWNER = "11111111-1111-4111-8111-111111111111";
const STORE = "22222222-2222-4222-8222-222222222222";
const SUPPLIER = "33333333-3333-4333-8333-333333333333";
const ORDER = "44444444-4444-4444-8444-444444444444";
const LINK = "55555555-5555-4555-8555-555555555555";

describe("tedarik sipariş iletimi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mocks.fetch);
    mocks.subscriptionFindUnique.mockResolvedValue({
      status: "ACTIVE",
      expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      trialEndsAt: null,
      currentPeriodEnd: new Date("2099-01-01T00:00:00.000Z"),
    });
    mocks.storeFindFirst.mockResolvedValue({ id: STORE, planCode: "GROWTH", status: "ACTIVE" });
    mocks.inboxCreate.mockResolvedValue({ id: "inbox-1" });
    mocks.linkFindMany.mockResolvedValue([]);
  });

  function stubLinkedProduct(forwardMode: "MANUAL_ONE_CLICK" | "AUTO_ON_ORDER") {
    mocks.productFindMany.mockResolvedValue([
      {
        id: "prod-1",
        sku: "SKU-1",
        supplierLinkId: LINK,
        supplierLink: {
          id: LINK,
          supplierId: SUPPLIER,
          forwardMode,
          catalogItem: { externalSku: "EXT-1", title: "Kalem" },
        },
        variants: [{ sku: "SKU-1" }],
      },
    ]);
  }

  function stubWebhookDelivery() {
    mocks.forwardFindUnique.mockResolvedValue(null);
    mocks.forwardCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...data,
      sentAt: null,
      ackedAt: null,
    }));
    mocks.forwardFindFirst.mockResolvedValue({
      id: "fwd-1",
      storeId: STORE,
      supplierId: SUPPLIER,
      fulfillmentOrderId: ORDER,
      linkId: LINK,
      status: "QUEUED",
      payloadJson: JSON.stringify({ lines: [] }),
      attemptCount: 0,
      lastError: "",
      externalAckRef: "",
      cargoTrackingCode: "",
      sentAt: null,
      ackedAt: null,
      createdAt: new Date(),
    });
    mocks.supplierFindFirst.mockResolvedValue({
      orderWebhookUrl: "https://supplier.example/hook",
      orderNotifyEmail: null,
      orderWebhookSeal: "",
      contactEmail: "a@b.co",
    });
    mocks.fetch.mockResolvedValue({ ok: true, status: 200 });
    mocks.forwardUpdate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "fwd-1",
      storeId: STORE,
      supplierId: SUPPLIER,
      fulfillmentOrderId: ORDER,
      linkId: LINK,
      status: data.status,
      payloadJson: "{}",
      attemptCount: data.attemptCount,
      lastError: data.lastError ?? "",
      externalAckRef: "",
      cargoTrackingCode: "",
      sentAt: data.sentAt ?? null,
      ackedAt: null,
      createdAt: new Date(),
    }));
  }

  it("supplierLinkId’li ürün için QUEUED forward oluşturur ve webhook ile SENT yapar", async () => {
    mocks.orderFindFirst.mockResolvedValue({
      id: ORDER,
      storeId: STORE,
      customerName: "Ayşe",
      shippingAddress: "İstanbul",
      itemsJson: [{ sku: "SKU-1", title: "Kalem", variant: "", quantity: 2 }],
    });
    stubLinkedProduct("MANUAL_ONE_CLICK");
    stubWebhookDelivery();

    const { forwardFulfillmentToSuppliers } = await import("@/lib/commerce/supplier/forward");
    const result = await forwardFulfillmentToSuppliers(OWNER, STORE, ORDER);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.forwards[0]?.status).toBe("SENT");
    expect(mocks.fetch).toHaveBeenCalled();
  });

  it("AUTO_ON_ORDER sipariş oluşunca anında iletir", async () => {
    stubLinkedProduct("AUTO_ON_ORDER");
    stubWebhookDelivery();
    mocks.linkFindMany.mockResolvedValue([
      { supplierId: SUPPLIER, forwardMode: "AUTO_ON_ORDER" },
    ]);

    const { autoForwardSuppliersForFulfillment } = await import("@/lib/commerce/supplier/forward");
    const forwards = await autoForwardSuppliersForFulfillment({
      storeId: STORE,
      fulfillmentOrderId: ORDER,
      itemsJson: [{ sku: "SKU-1", title: "Kalem", variant: "", quantity: 1 }],
      customerName: "Ayşe",
      shippingAddress: "İstanbul",
    });
    expect(forwards).toHaveLength(1);
    expect(forwards[0]?.status).toBe("SENT");
    expect(mocks.forwardCreate).toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalled();
  });

  it("MANUAL_ONE_CLICK otomatik yolda kuyruk oluşturmaz; tek tıkla iletir", async () => {
    stubLinkedProduct("MANUAL_ONE_CLICK");
    mocks.linkFindMany.mockResolvedValue([
      { supplierId: SUPPLIER, forwardMode: "MANUAL_ONE_CLICK" },
    ]);

    const { autoForwardSuppliersForFulfillment, forwardFulfillmentToSuppliers } = await import(
      "@/lib/commerce/supplier/forward"
    );
    const auto = await autoForwardSuppliersForFulfillment({
      storeId: STORE,
      fulfillmentOrderId: ORDER,
      itemsJson: [{ sku: "SKU-1", title: "Kalem", variant: "", quantity: 1 }],
      customerName: "Ayşe",
      shippingAddress: "İstanbul",
    });
    expect(auto).toHaveLength(0);
    expect(mocks.forwardCreate).not.toHaveBeenCalled();

    mocks.orderFindFirst.mockResolvedValue({
      id: ORDER,
      storeId: STORE,
      customerName: "Ayşe",
      shippingAddress: "İstanbul",
      itemsJson: [{ sku: "SKU-1", title: "Kalem", variant: "", quantity: 1 }],
    });
    stubWebhookDelivery();
    const manual = await forwardFulfillmentToSuppliers(OWNER, STORE, ORDER);
    expect(manual.ok).toBe(true);
    if (!manual.ok) {
      return;
    }
    expect(manual.data.forwards[0]?.status).toBe("SENT");
    expect(mocks.forwardCreate).toHaveBeenCalled();
  });

  it("webhook yoksa ve e-posta yoksa FAILED + inbox uyarısı", async () => {
    mocks.forwardFindFirst.mockResolvedValue({
      id: "fwd-2",
      storeId: STORE,
      supplierId: SUPPLIER,
      fulfillmentOrderId: ORDER,
      linkId: LINK,
      status: "QUEUED",
      payloadJson: "{}",
      attemptCount: 0,
      lastError: "",
      externalAckRef: "",
      cargoTrackingCode: "",
      sentAt: null,
      ackedAt: null,
      createdAt: new Date(),
    });
    mocks.supplierFindFirst.mockResolvedValue({
      orderWebhookUrl: null,
      orderNotifyEmail: null,
      orderWebhookSeal: "",
      contactEmail: null,
    });
    mocks.forwardUpdate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "fwd-2",
      storeId: STORE,
      supplierId: SUPPLIER,
      fulfillmentOrderId: ORDER,
      linkId: LINK,
      status: data.status,
      payloadJson: "{}",
      attemptCount: data.attemptCount,
      lastError: data.lastError ?? "",
      externalAckRef: "",
      cargoTrackingCode: "",
      sentAt: null,
      ackedAt: null,
      createdAt: new Date(),
    }));

    const { dispatchSupplierForward } = await import("@/lib/commerce/supplier/forward");
    const saved = await dispatchSupplierForward("fwd-2");
    expect(saved?.status).toBe("FAILED");
    expect(mocks.inboxCreate).toHaveBeenCalled();
  });

  it("platform kasa yazma yolu eklenmez", () => {
    const source = readFileSync(join(ROOT, "lib/commerce/supplier/forward.ts"), "utf8");
    expect(source).not.toContain("paytr-license-bridge");
    expect(source).not.toContain("@/lib/kernel/money");
    expect(source).not.toContain("createPaymentOrder");
  });
});
