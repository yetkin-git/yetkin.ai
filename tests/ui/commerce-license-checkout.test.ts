// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LicenseCheckout } from "@/components/commerce/license-checkout";
import type { CockpitLicense, CommerceLicensePlanOption } from "@/lib/commerce/cockpit-types";
import { COMMERCE_CHECKOUT_OFFER_HEADER } from "@/lib/commerce/subscription-checkout-contract";
import { COMMERCE_TRIAL_VERIFY_MINOR } from "@/lib/commerce/subscription-lifecycle";
import { formatMinor } from "@/lib/kernel/money/format";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/kernel/paytr-checkout-iframe", () => ({
  PaytrCheckoutIframe: ({ src }: { src: string }) => createElement("div", { "data-test-paytr": src }),
}));

const PRICE = 199_000;
const license: CockpitLicense = {
  phase: "absent", expiresAt: null, amountMinor: PRICE, billingReady: true,
  cancelAtPeriodEnd: false, status: null, trialEndsAt: null, trialDaysLeft: null,
  trialEligible: true, trialBlockedReason: null,
};
const starter: CommerceLicensePlanOption = {
  unit: "starter", code: "STARTER", title: "Başlangıç", summary: "Test", amountMinor: PRICE,
  live: true, lines: [], featured: false,
};
const fail = { ok: false, apiVersion: "1", error: "Güncel tutarları incele ve yeniden onayla.", data: null };
const success = {
  ok: true, apiVersion: "1", error: null,
  data: { kind: "iframe", iframeUrl: "https://www.paytr.com/odeme/guvenli/test-token" },
};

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

describe("Commerce checkout reconfirmation", () => {
  let host: HTMLDivElement;
  let root: Root;
  const fetchMock = vi.fn();

  beforeEach(async () => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root.render(createElement(LicenseCheckout, {
      storeId: "test-store", license, planCode: "starter", planOptions: [starter],
      amountLabel: formatMinor(PRICE, "TRY"), expiresLabel: null,
    })));
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it("shows fresh paid terms, clears all three consents and requires another explicit submit", async () => {
    const updatedPrice = PRICE + 10_000;
    fetchMock.mockResolvedValueOnce(Response.json(fail, {
      status: 409,
      headers: {
        [COMMERCE_CHECKOUT_OFFER_HEADER]: JSON.stringify({
          planCode: "starter", trial: false, initialAmountMinor: updatedPrice,
          renewalAmountMinor: updatedPrice, blockedReason: "consumed",
        }),
      },
    })).mockResolvedValueOnce(Response.json(success));
    expect(submit().disabled).toBe(true);
    await acceptAll();
    await act(async () => submit().click());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestInit = fetchMock.mock.calls[0]?.[1];
    expect(JSON.parse(String(requestInit?.body))).toMatchObject({
      expectedTrial: true, expectedInitialAmountMinor: COMMERCE_TRIAL_VERIFY_MINOR, expectedRenewalAmountMinor: PRICE,
    });
    expect(document.querySelector("[data-test-paytr]")).toBeNull();
    expect(document.querySelector("[data-license-trial-offer]")).toBeNull();
    expect(document.querySelector("[data-license-initial-amount]")?.textContent).toContain(formatMinor(updatedPrice, "TRY"));
    expect(document.querySelector("[data-checkout-auto-renewal]")?.textContent).toContain(formatMinor(updatedPrice, "TRY"));
    expect(checkboxes().map(({ checked }) => checked)).toEqual([false, false, false]);
    expect(submit().disabled).toBe(true);
    await act(async () => submit().click());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await acceptAll();
    await act(async () => submit().click());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [original, confirmed] = fetchMock.mock.calls.map(([, options]) => options);
    expect(confirmed.headers.get("Idempotency-Key")).not.toBe(original.headers.get("Idempotency-Key"));
    expect(JSON.parse(confirmed.body)).toMatchObject({
      expectedTrial: false, expectedInitialAmountMinor: updatedPrice, expectedRenewalAmountMinor: updatedPrice,
    });
    expect(document.querySelector("[data-test-paytr]")).not.toBeNull();
  });

  it("reuses the same idempotency key after a network failure", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network failure")).mockResolvedValueOnce(Response.json(success));
    await acceptAll();
    await act(async () => submit().click());
    expect(document.querySelector("[data-test-paytr]")).toBeNull();
    await act(async () => submit().click());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [original, retry] = fetchMock.mock.calls.map(([, options]) => options);
    expect(retry.headers.get("Idempotency-Key")).toBe(original.headers.get("Idempotency-Key"));
    expect(document.querySelector("[data-test-paytr]")).not.toBeNull();
  });
});
