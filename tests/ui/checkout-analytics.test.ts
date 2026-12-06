// @vitest-environment happy-dom

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Ga4ConsentScripts } from "@/components/kernel/ga4-consent-scripts";
import { PricingCheckoutTracker } from "@/components/pricing/pricing-checkout-tracker";
import { SEM_CONVERSION_EVENT } from "@/lib/kernel/sem/conversion";

vi.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next/script", () => ({
  default: ({ id, src }: { id: string; src?: string }) => createElement("span", { id, "data-src": src }),
}));

describe("Kasa analitiği bileşenleri", () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    document.cookie = "yetkin_cookie_consent=analytics; Path=/";
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    delete (window as unknown as Record<string, unknown>)["ga-disable-G-ABCDE123"];
    document.cookie = "yetkin_cookie_consent=; Path=/; Max-Age=0";
    vi.unstubAllGlobals();
  });

  it("yüklü etiketin opt-out bayrağı SPA geçişinde React yeniden çizmeden kapanır", async () => {
    const render = () => root.render(createElement(Ga4ConsentScripts, {
      measurementId: "G-ABCDE123", config: "", initialAllowed: true,
    }));
    history.replaceState(null, "", "/");
    await act(async () => render());
    expect(Reflect.get(window, "ga-disable-G-ABCDE123")).toBe(false);
    expect(host.querySelector("[data-src]")).not.toBeNull();

    history.pushState(null, "", "/claim/misafir-sirri");
    expect(Reflect.get(window, "ga-disable-G-ABCDE123")).toBe(true);
    await act(async () => render());
    expect(host.querySelector("[data-src]")).toBeNull();
  });

  it("fiyat kartı tıklaması yalnız ürün ve sonraki adım niyetini taşır", async () => {
    const seen: unknown[] = [];
    function listener(event: Event) {
      seen.push((event as CustomEvent).detail);
    }
    window.addEventListener(SEM_CONVERSION_EVENT, listener);
    try {
      await act(async () => root.render(createElement("div", {},
        createElement(PricingCheckoutTracker),
        createElement("a", {
          href: "#",
          "data-pricing-cta": "free-start",
          "data-pricing-intent": "try_free_tool",
        }, createElement("span", {}, "Ücretsiz başla")),
      )));
      host.querySelector("span")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(seen).toEqual([
        { event: "pricing_view", itemCount: 1 },
        { event: "pricing_cta_click", item_id: "free-start", intent: "try_free_tool" },
      ]);
    } finally {
      window.removeEventListener(SEM_CONVERSION_EVENT, listener);
    }
  });
});
