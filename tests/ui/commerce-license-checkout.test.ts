// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LicenseCheckout } from "@/components/commerce/license-checkout";
import type { CockpitLicense, CommerceLicensePlanOption } from "@/lib/commerce/cockpit-types";
import {
  COMMERCE_CHECKOUT_OFFER_HEADER,
  COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE,
} from "@/lib/commerce/subscription-checkout-contract";
import { PROFILE_BILLING_SURFACE_HREF } from "@/lib/kernel/identity/types";
import { formatMinor } from "@/lib/kernel/money/format";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/kernel/paytr-checkout-iframe", () => ({
  PaytrCheckoutIframe: ({ src }: { src: string }) => createElement("div", { "data-test-paytr": src }),
}));

const PRICE = 149_000;
const INTRO_PRICE = 14_900;
const license: CockpitLicense = {
  phase: "absent", expiresAt: null, amountMinor: PRICE, billingReady: true,
  cancelAtPeriodEnd: false, status: null, trialEndsAt: null, trialDaysLeft: null,
  trialEligible: true, trialBlockedReason: null, trialQuota: null,
};
const starter: CommerceLicensePlanOption = {
  unit: "starter", code: "STARTER", title: "Başlangıç", summary: "Test", amountMinor: PRICE,
  live: true, lines: [], featured: false,
};
const growth: CommerceLicensePlanOption = {
  unit: "growth", code: "GROWTH", title: "Büyüme", summary: "Test", amountMinor: 349_000,
  live: true, lines: [], featured: true,
};
const scale: CommerceLicensePlanOption = {
  unit: "scale", code: "SCALE", title: "E-Ticaret Kurumsal", summary: "Test", amountMinor: 749_000,
  live: true, lines: [], featured: false,
};
const PLAN_OPTIONS = [starter, growth, scale] as const;
const fail = { ok: false, apiVersion: "1", error: "Güncel tutarları incele ve yeniden onayla.", data: null };
const success = {
  ok: true, apiVersion: "1", error: null,
  data: { kind: "iframe", iframeUrl: "https://www.paytr.com/odeme/guvenli/test-token" },
};

function billingEnvelope() {
  return Response.json({
    ok: true,
    apiVersion: "1",
    error: null,
    data: { billing: null, profile: {} },
  });
}

function commerceFetchCalls(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.filter(([input]) => !String(input).includes("/api/profile/billing"));
}

function submit() {
  return document.querySelector<HTMLButtonElement>("[data-license-submit]")!;
}

function checkboxes() {
  return [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
}

async function acceptAll() {
  expect(checkboxes()).toHaveLength(3);
  for (const checkbox of checkboxes()) await act(async () => checkbox.click());
}

async function mountCheckout(overrides: {
  license?: Partial<CockpitLicense>;
  planCode?: "starter" | "growth" | "scale" | null;
  planOptions?: readonly CommerceLicensePlanOption[];
} = {}) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(createElement(LicenseCheckout, {
    storeId: "test-store",
    license: { ...license, ...overrides.license },
    planCode: overrides.planCode === undefined ? "starter" : overrides.planCode,
    planOptions: overrides.planOptions ?? [starter],
    amountLabel: formatMinor(PRICE, "TRY"),
    expiresLabel: null,
  })));
  return { host, root };
}

describe("Commerce checkout reconfirmation", () => {
  let host: HTMLDivElement;
  let root: Root;
  const fetchMock = vi.fn();
  const commerceQueue: Array<Response | Error> = [];

  beforeEach(async () => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    commerceQueue.length = 0;
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input) => {
      if (String(input).includes("/api/profile/billing")) {
        return billingEnvelope();
      }
      const next = commerceQueue.shift();
      if (next instanceof Error) {
        throw next;
      }
      if (next) {
        return next;
      }
      throw new Error(`unmocked fetch ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    ({ host, root } = await mountCheckout());
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it("shows fresh paid terms, clears all three consents and requires another explicit submit", async () => {
    const updatedPrice = PRICE + 10_000;
    commerceQueue.push(
      Response.json(fail, {
        status: 409,
        headers: {
          [COMMERCE_CHECKOUT_OFFER_HEADER]: JSON.stringify({
            planCode: "starter", trial: false, initialAmountMinor: updatedPrice,
            renewalAmountMinor: updatedPrice, blockedReason: "consumed",
          }),
        },
      }),
      Response.json(success),
    );
    expect(submit().disabled).toBe(true);
    await acceptAll();
    await act(async () => submit().click());

    expect(commerceFetchCalls(fetchMock)).toHaveLength(1);
    const requestInit = commerceFetchCalls(fetchMock)[0]?.[1];
    expect(JSON.parse(String(requestInit?.body))).toMatchObject({
      expectedTrial: true, expectedInitialAmountMinor: INTRO_PRICE, expectedRenewalAmountMinor: PRICE,
    });
    expect(document.querySelector("[data-test-paytr]")).toBeNull();
    expect(document.querySelector("[data-license-trial-offer]")).toBeNull();
    expect(document.querySelector("[data-license-initial-amount]")?.textContent).toContain(formatMinor(updatedPrice, "TRY"));
    expect(document.querySelector("[data-checkout-auto-renewal]")?.textContent).toContain(formatMinor(updatedPrice, "TRY"));
    expect(checkboxes().map(({ checked }) => checked)).toEqual([false, false, false]);
    expect(submit().disabled).toBe(true);
    await act(async () => submit().click());
    expect(commerceFetchCalls(fetchMock)).toHaveLength(1);

    await acceptAll();
    await act(async () => submit().click());
    expect(commerceFetchCalls(fetchMock)).toHaveLength(2);
    const [original, confirmed] = commerceFetchCalls(fetchMock).map(([, options]) => options);
    expect(confirmed.headers.get("Idempotency-Key")).not.toBe(original.headers.get("Idempotency-Key"));
    expect(JSON.parse(confirmed.body)).toMatchObject({
      expectedTrial: false, expectedInitialAmountMinor: updatedPrice, expectedRenewalAmountMinor: updatedPrice,
    });
    expect(document.querySelector("[data-test-paytr]")).not.toBeNull();
  });

  it("reuses the same idempotency key after a network failure", async () => {
    commerceQueue.push(new Error("network failure"), Response.json(success));
    await acceptAll();
    await act(async () => submit().click());
    expect(document.querySelector("[data-test-paytr]")).toBeNull();
    await act(async () => submit().click());
    expect(commerceFetchCalls(fetchMock)).toHaveLength(2);
    const [original, retry] = commerceFetchCalls(fetchMock).map(([, options]) => options);
    expect(retry.headers.get("Idempotency-Key")).toBe(original.headers.get("Idempotency-Key"));
    expect(document.querySelector("[data-test-paytr]")).not.toBeNull();
  });
});

describe("Commerce license billing + trial gates (P0)", () => {
  let host: HTMLDivElement;
  let root: Root;
  const fetchMock = vi.fn(async () => billingEnvelope());

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it("disables submit and opens inline fatura künyesi when billingReady is false", async () => {
    ({ host, root } = await mountCheckout({
      license: { billingReady: false, trialEligible: false, trialBlockedReason: "no_key" },
    }));

    expect(submit().disabled).toBe(true);
    expect(document.querySelector("[data-license-billing-required]")).not.toBeNull();
    expect(document.querySelector("[data-license-billing-required] input")).not.toBeNull();
    const link = document.querySelector<HTMLAnchorElement>("[data-license-billing-required] a");
    expect(link?.getAttribute("href")).toBe(PROFILE_BILLING_SURFACE_HREF);
    expect(PROFILE_BILLING_SURFACE_HREF).toBe("/profil#fatura-kunyesi");
    expect(document.querySelector("[data-license-initial-amount]")).toBeNull();
    expect(checkboxes()).toHaveLength(0);
  });

  it("blocks silent full-price checkout when trial key is missing (no_key)", async () => {
    ({ host, root } = await mountCheckout({
      license: {
        billingReady: true,
        trialEligible: false,
        trialBlockedReason: "no_key",
      },
    }));

    expect(submit().disabled).toBe(true);
    const blocked = document.querySelector("[data-license-trial-blocked='no_key']");
    expect(blocked).not.toBeNull();
    expect(blocked?.textContent).toContain(COMMERCE_TRIAL_KEY_REQUIRED_MESSAGE);
    expect(blocked?.textContent).toContain("tam tutar çekilmez");
    expect(blocked?.querySelector("[data-license-billing-refresh]")).not.toBeNull();
    const link = blocked?.querySelector("a");
    expect(link?.getAttribute("href")).toBe(PROFILE_BILLING_SURFACE_HREF);
    expect(document.querySelector("[data-license-trial-offer]")).toBeNull();
    expect(document.querySelector("[data-license-initial-amount]")).toBeNull();
    expect(checkboxes()).toHaveLength(0);
  });

  it("keeps held/unknown trails blocked without a payable offer", async () => {
    ({ host, root } = await mountCheckout({
      license: { trialEligible: false, trialBlockedReason: "held" },
    }));
    expect(submit().disabled).toBe(true);
    expect(document.querySelector("[data-license-trial-blocked='held']")).not.toBeNull();
    expect(document.querySelector("[data-license-initial-amount]")).toBeNull();

    act(() => root.unmount());
    host.remove();

    ({ host, root } = await mountCheckout({
      license: { trialEligible: false, trialBlockedReason: "unknown" },
    }));
    expect(submit().disabled).toBe(true);
    expect(document.querySelector("[data-license-trial-blocked='unknown']")).not.toBeNull();
    expect(document.querySelector("[data-license-initial-amount]")).toBeNull();
  });

  it.each([
    { unit: "starter" as const, intro: 14_900, renewal: 149_000, cta: "Başlangıç Planını Başlat" },
    { unit: "growth" as const, intro: 34_900, renewal: 349_000, cta: "Büyüme Planını Başlat" },
    { unit: "scale" as const, intro: 374_500, renewal: 749_000, cta: "Kurumsal Planı Başlat" },
  ])("shows the first-month and renewal amounts for $unit", async ({ unit, intro, renewal, cta }) => {
    ({ host, root } = await mountCheckout({ planCode: unit, planOptions: PLAN_OPTIONS }));

    expect(document.querySelector("[data-license-trial-offer]")).not.toBeNull();
    expect(document.querySelector("[data-license-trial-amount]")?.textContent).toContain(formatMinor(intro, "TRY"));
    expect(document.querySelector("[data-license-initial-amount]")?.textContent).toContain(formatMinor(intro, "TRY"));
    expect(document.querySelector("[data-license-renewal-amount]")?.textContent).toContain(formatMinor(renewal, "TRY"));
    expect(submit().textContent).toContain(cta);
  });

  it("shows full list price and the consumed-right notice when the intro right was used", async () => {
    ({ host, root } = await mountCheckout({
      planCode: "scale",
      planOptions: PLAN_OPTIONS,
      license: { trialEligible: false, trialBlockedReason: "consumed" },
    }));

    expect(document.querySelector("[data-license-trial-offer]")).toBeNull();
    expect(document.querySelector("[data-license-trial-blocked='consumed']")?.textContent).toContain(
      "Bu işletme daha önce ilk ay tanışma fiyatını kullandı",
    );
    expect(document.querySelector("[data-license-initial-amount]")?.textContent).toContain(formatMinor(749_000, "TRY"));
    expect(document.querySelector("[data-license-renewal-amount]")?.textContent).toContain(formatMinor(749_000, "TRY"));
  });
});
