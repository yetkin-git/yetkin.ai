// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminOutreachDesk } from "@/components/kernel/admin-outreach-desk";
import { ADMIN_SEN } from "@/lib/copy/sen-voice/admin";
import { ADMIN_OUTREACH_PATH } from "@/lib/kernel/admin/types";
import type { OutreachBoardView } from "@/lib/kernel/outreach/policy";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

const copy = ADMIN_SEN.outreach;

function board(isEnabled: boolean): OutreachBoardView {
  return {
    isEnabled,
    dailyLimit: 15,
    sendHourTrt: 9,
    fromEmail: null,
    senderReady: false,
    senderIssue: "Gönderen alan adı yok.",
    counts: {
      PENDING_APPROVAL: 0,
      APPROVED: 0,
      SENT: 0,
      REJECTED: 0,
      FAILED: 0,
    },
    drafts: [],
    suppressed: [],
  };
}

function envelope(isEnabled: boolean | undefined) {
  return {
    ok: true,
    error: null,
    requestId: "req-outreach-switch",
    apiVersion: "1",
    data:
      isEnabled === undefined
        ? { settings: { dailyLimit: 15 } }
        : { settings: { isEnabled, dailyLimit: 15, sendHourTrt: 9 } },
  };
}

function switchButton(): HTMLButtonElement {
  const found = document.querySelector("button[role='switch']");
  if (!(found instanceof HTMLButtonElement)) {
    throw new Error("Otonom gönderim şalteri yok.");
  }
  return found;
}

function track(button: HTMLButtonElement): HTMLElement {
  const found = button.querySelector("[aria-hidden='true']");
  if (!(found instanceof HTMLElement)) {
    throw new Error("Şalter izi yok.");
  }
  return found;
}

function thumb(rail: HTMLElement): HTMLElement {
  const found = rail.querySelector("span");
  if (!(found instanceof HTMLElement)) {
    throw new Error("Şalter tutamağı yok.");
  }
  return found;
}

describe("outreach otonom gönderim şalteri", () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    host?.remove();
    root = null;
    host = null;
    vi.unstubAllGlobals();
  });

  async function mount(isEnabled: boolean) {
    await act(async () => {
      root?.render(createElement(AdminOutreachDesk, { board: board(isEnabled) }));
    });
  }

  async function clickSwitch() {
    await act(async () => {
      switchButton().click();
    });
    await act(async () => {
      await Promise.resolve();
    });
  }

  it("açıkken iz ve tutamak görünür sınıflarda kalır", async () => {
    await mount(true);
    const button = switchButton();
    const rail = track(button);
    const knob = thumb(rail);

    expect(button.getAttribute("aria-checked")).toBe("true");
    expect(button.getAttribute("aria-label")).toBe(copy.switchOn);
    expect(button.textContent).toContain(copy.switchOn);
    expect(button.className).toContain("border-[var(--border-strong)]");
    expect(button.className).toContain("bg-[var(--surface)]");
    expect(rail.className).toContain("bg-[var(--emerald)]");
    expect(rail.className).toContain("overflow-hidden");
    expect(rail.className).not.toContain("var(--ink)");
    expect(knob.className).toContain("right-1");
    expect(knob.className).toContain("bg-white");
    expect(knob.className).not.toContain("translate-x-");
  });

  it("kapalıyken iz sol tutamakla görünür kalır", async () => {
    await mount(false);
    const button = switchButton();
    const rail = track(button);
    const knob = thumb(rail);

    expect(button.getAttribute("aria-checked")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe(copy.switchOff);
    expect(button.textContent).toContain(copy.switchOff);
    expect(rail.className).toContain("bg-[color-mix(in_srgb,var(--foreground)_32%,var(--surface))]");
    expect(rail.className).not.toContain("bg-[var(--emerald)]");
    expect(knob.className).toContain("left-1");
    expect(knob.className).toContain("bg-white");
  });

  it("kapatma yanıtındaki false değeri şalteri Kapalı yapar", async () => {
    fetchMock.mockResolvedValue({ json: async () => envelope(false) });
    await mount(true);

    await clickSwitch();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(ADMIN_OUTREACH_PATH);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ isEnabled: false });

    const button = switchButton();
    expect(button.getAttribute("aria-checked")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe(copy.switchOff);
    expect(button.textContent).toContain(copy.switchOff);
    expect(track(button).className).not.toContain("bg-[var(--emerald)]");
    expect(thumb(track(button)).className).toContain("left-1");
  });

  it("boolean şalter dönmezse açık tahmini uygulanmaz", async () => {
    fetchMock.mockResolvedValue({ json: async () => envelope(undefined) });
    await mount(true);

    await clickSwitch();

    const button = switchButton();
    expect(button.getAttribute("aria-checked")).toBe("true");
    expect(button.textContent).toContain(copy.switchOn);
    expect(document.body.textContent).toContain(copy.failed);
  });
});
