// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SupplierCatalogPanel } from "@/components/commerce/supplier-catalog-panel";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const ROOT = process.cwd();
const STORE = "store_supplier_ui_1";

const trustScore = {
  score: 72,
  tier: "RELIABLE" as const,
  taxVerified: true,
  freshnessLabel: "FRESH_72H" as const,
  avgShipHours: 28.5,
  onTimeRatePct: 90,
  hasEnoughOrderHistory: true,
};

const existingSupplier = {
  id: "sup_existing_1",
  displayName: "Atlas Tedarik",
  contactEmail: "atlas@example.com",
  contactPhone: null,
  feedUrl: null,
  feedFormat: "CSV" as const,
  feedAuthHint: "",
  orderNotifyEmail: null,
  orderWebhookUrl: null,
  isPublicDirectory: false,
  categorySummary: "",
  city: "",
  taxVerified: false,
  lastSyncedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  trustScore: {
    ...trustScore,
    score: 40,
    tier: "NEW_SUPPLIER" as const,
    taxVerified: false,
    freshnessLabel: "NEVER" as const,
    avgShipHours: null,
    onTimeRatePct: null,
    hasEnoughOrderHistory: false,
  },
};

const directoryEntry = {
  id: "sup_public_1",
  displayName: "Ege Tedarik",
  categorySummary: "Gıda",
  city: "İzmir",
  feedFormat: "CSV" as const,
  activeItemCount: 12,
  lastSyncedAt: "2026-12-10T00:00:00.000Z",
  trustScore,
};

function envelope<T extends Record<string, unknown>>(data: T) {
  return { ok: true, apiVersion: "1", error: null, data };
}

function mockJson(data: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(envelope(data)), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function mountPanel() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(createElement(SupplierCatalogPanel, { storeId: STORE }));
  });
  await flush();
  return { host, root };
}

describe("SupplierCatalogPanel tedarikçi seçim UX", () => {
  let host: HTMLDivElement;
  let root: Root;
  const fetchMock = vi.fn();

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      true;
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes(`/api/commerce/stores/${STORE}/suppliers/catalog`)) {
        return mockJson({ items: [], links: [] });
      }
      if (url.includes("/api/commerce/suppliers/directory")) {
        return mockJson({ suppliers: [directoryEntry] });
      }
      if (url.endsWith("/api/commerce/suppliers") || url.includes("/api/commerce/suppliers?")) {
        return mockJson({ suppliers: [existingSupplier] });
      }
      return mockJson({ error: "beklenmeyen" }, 500);
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it("panel açılışında tedarikçi listesini çeker ve select'te gösterir", async () => {
    ({ host, root } = await mountPanel());
    const select = document.querySelector<HTMLSelectElement>("[data-supplier-select]");
    expect(select).toBeTruthy();
    expect(select?.value).toBe(existingSupplier.id);
    expect(select?.textContent).toContain("Atlas Tedarik");
    expect(select?.textContent).toContain("CSV");
    expect(document.body.textContent).toContain("Ödemeye Yetkin aracılık etmez");
    const supplierGets = fetchMock.mock.calls.filter(([url]) => {
      const path = String(url);
      return path.includes("/api/commerce/suppliers") && !path.includes("/stores/");
    });
    expect(supplierGets.length).toBeGreaterThanOrEqual(1);
  });

  it("manuel ID girişi ile listeden seçim arasında geçiş yapar", async () => {
    ({ host, root } = await mountPanel());
    const manualToggle = document.querySelector<HTMLButtonElement>("[data-supplier-manual-toggle]");
    expect(manualToggle).toBeTruthy();
    await act(async () => manualToggle!.click());
    expect(document.querySelector("[data-supplier-manual-id]")).toBeTruthy();
    expect(document.querySelector("[data-supplier-select]")).toBeNull();
    const listToggle = document.querySelector<HTMLButtonElement>("[data-supplier-list-toggle]");
    await act(async () => listToggle!.click());
    expect(document.querySelector("[data-supplier-select]")).toBeTruthy();
  });

  it("satır içi formla profil oluşturur, seçer ve feed adımını açar", async () => {
    const created = {
      ...existingSupplier,
      id: "sup_new_9",
      displayName: "Yeni Depo",
      feedFormat: "XML" as const,
    };
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      if (url.includes(`/api/commerce/stores/${STORE}/suppliers/catalog`)) {
        return mockJson({ items: [], links: [] });
      }
      if (url.includes("/api/commerce/suppliers/directory")) {
        return mockJson({ suppliers: [directoryEntry] });
      }
      if (url.includes("/api/commerce/suppliers") && method === "POST") {
        return mockJson({ supplier: created });
      }
      if (url.includes("/api/commerce/suppliers") && method === "GET") {
        return mockJson({ suppliers: [created, existingSupplier] });
      }
      return mockJson({ error: "beklenmeyen" }, 500);
    });

    ({ host, root } = await mountPanel());
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-supplier-create-toggle]")!.click();
    });
    const form = document.querySelector<HTMLFormElement>("[data-supplier-create-form]");
    expect(form).toBeTruthy();

    const name = document.querySelector<HTMLInputElement>("#supplier-create-name")!;
    const email = document.querySelector<HTMLInputElement>("#supplier-create-email")!;
    const format = document.querySelector<HTMLSelectElement>("#supplier-create-format")!;
    const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    const selectSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    await act(async () => {
      inputSetter?.call(name, "Yeni Depo");
      name.dispatchEvent(new Event("input", { bubbles: true }));
      inputSetter?.call(email, "yeni@example.com");
      email.dispatchEvent(new Event("input", { bubbles: true }));
      selectSetter?.call(format, "XML");
      format.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      form!.requestSubmit();
    });
    await flush();

    const select = document.querySelector<HTMLSelectElement>("[data-supplier-select]");
    expect(select?.value).toBe(created.id);
    expect(document.querySelector("[data-supplier-feed-step]")).toBeTruthy();
    expect(document.querySelector("[data-supplier-message]")?.textContent).toContain("Yeni Depo");
    const posts = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).includes("/api/commerce/suppliers") &&
        String((init as RequestInit | undefined)?.method ?? "GET").toUpperCase() === "POST",
    );
    expect(posts).toHaveLength(1);
  });

  it("bağlı tedarikçide Sipariş İletimi seçicisini PATCH ile kaydeder", async () => {
    const boundLink = {
      id: "link_bound_1",
      storeId: STORE,
      supplierId: existingSupplier.id,
      catalogItemId: null,
      commerceProductId: null,
      status: "ACTIVE" as const,
      forwardMode: "MANUAL_ONE_CLICK" as const,
      targetMarginBps: 1500,
      floorLocked: true,
      rewrittenHash: "",
      lastStockSyncAt: null,
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      if (url.includes(`/api/commerce/stores/${STORE}/suppliers/catalog`)) {
        return mockJson({ items: [], links: [boundLink] });
      }
      if (url.includes(`/api/commerce/stores/${STORE}/suppliers/${boundLink.id}`) && method === "PATCH") {
        return mockJson({
          link: { ...boundLink, forwardMode: "AUTO_ON_ORDER" },
        });
      }
      if (url.includes("/api/commerce/suppliers/directory")) {
        return mockJson({ suppliers: [directoryEntry] });
      }
      if (url.endsWith("/api/commerce/suppliers") || url.includes("/api/commerce/suppliers?")) {
        return mockJson({ suppliers: [existingSupplier] });
      }
      return mockJson({ error: "beklenmeyen" }, 500);
    });

    ({ host, root } = await mountPanel());
    expect(document.querySelector("[data-supplier-bound-links]")).toBeTruthy();
    const select = document.querySelector<HTMLSelectElement>(
      `[data-supplier-forward-mode="${boundLink.id}"]`,
    );
    expect(select?.value).toBe("MANUAL_ONE_CLICK");
    const selectSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    await act(async () => {
      selectSetter?.call(select!, "AUTO_ON_ORDER");
      select!.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await flush();
    const patches = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).includes(`/suppliers/${boundLink.id}`) &&
        String((init as RequestInit | undefined)?.method ?? "GET").toUpperCase() === "PATCH",
    );
    expect(patches).toHaveLength(1);
    expect(document.querySelector("[data-supplier-message]")?.textContent).toContain("otomatik");
  });

  it("dizin kartında güven skoru ve VKN rozeti gösterir", async () => {
    ({ host, root } = await mountPanel());
    expect(document.body.textContent).toContain("Güven 72/100");
    expect(document.body.textContent).toContain("VKN Doğrulandı");
    expect(document.body.textContent).toContain("Feed ≤72s");
    expect(document.body.textContent).toContain("Ort. kargo 28.5s");
    expect(document.querySelector("[data-supplier-create-tax]")).toBeNull();
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-supplier-create-toggle]")!.click();
    });
    expect(document.querySelector("[data-supplier-create-tax]")).toBeTruthy();
    expect(document.body.textContent).toContain("Kimlik Doğrulama Rozeti");
  });

  it("açık dizinden Kataloğu Bağla ile link POST eder", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      if (url.includes(`/api/commerce/stores/${STORE}/suppliers/catalog`)) {
        return mockJson({ items: [], links: [] });
      }
      if (url.includes("/api/commerce/suppliers/directory")) {
        return mockJson({ suppliers: [directoryEntry] });
      }
      if (url.endsWith("/api/commerce/suppliers") || url.includes("/api/commerce/suppliers?")) {
        return mockJson({ suppliers: [existingSupplier] });
      }
      if (url.includes(`/api/commerce/stores/${STORE}/suppliers/link`) && method === "POST") {
        return mockJson({
          link: {
            id: "link_dir_1",
            storeId: STORE,
            supplierId: directoryEntry.id,
            catalogItemId: null,
            commerceProductId: null,
            status: "ACTIVE",
            forwardMode: "MANUAL_ONE_CLICK",
            targetMarginBps: 1500,
            floorLocked: true,
            rewrittenHash: "",
            lastStockSyncAt: null,
            createdAt: "2026-12-13T00:00:00.000Z",
          },
        });
      }
      return mockJson({ error: "beklenmeyen" }, 500);
    });

    ({ host, root } = await mountPanel());
    expect(document.querySelector("[data-supplier-directory-list]")).toBeTruthy();
    expect(document.body.textContent).toContain("Ege Tedarik");
    const linkBtn = document.querySelector<HTMLButtonElement>(
      `[data-supplier-directory-link="${directoryEntry.id}"]`,
    );
    expect(linkBtn?.textContent).toContain("Kataloğu Bağla");
    await act(async () => linkBtn!.click());
    await flush();
    const posts = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).includes(`/stores/${STORE}/suppliers/link`) &&
        String((init as RequestInit | undefined)?.method ?? "GET").toUpperCase() === "POST",
    );
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String((posts[0]?.[1] as RequestInit).body))).toEqual({
      supplierId: directoryEntry.id,
    });
  });

  it("yüzey mühürü: liste + oluştur + dizin + sıfır aracılık metni korunur", () => {
    const source = readFileSync(join(ROOT, "components/commerce/supplier-catalog-panel.tsx"), "utf8");
    expect(source).toContain("/api/commerce/suppliers");
    expect(source).toContain("/api/commerce/suppliers/directory");
    expect(source).toContain("data-supplier-select");
    expect(source).toContain("data-supplier-create-form");
    expect(source).toContain("data-supplier-directory");
    expect(source).toContain("Kataloğu Bağla");
    expect(source).toContain("Tedarikçi Dizininde Listele");
    expect(source).toContain("data-supplier-forward-mode");
    expect(source).toContain("data-supplier-create-tax");
    expect(source).toContain("data-supplier-trust-score");
    expect(source).toContain("VKN Doğrulandı");
    expect(source).toContain("Farklı tedarikçi ID gir");
    expect(source).toContain("Ödemeye Yetkin aracılık etmez");
    expect(source).toContain("feed/upload");
    expect(source).not.toContain("paytr");
    expect(source).not.toContain("createPaymentOrder");
  });
});
