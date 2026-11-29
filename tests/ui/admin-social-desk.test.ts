// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminSocialDesk } from "@/components/kernel/admin-social-desk";
import { ADMIN_SEN } from "@/lib/copy/sen-voice/admin";
import type { SocialBoardView, SocialQueueItemView } from "@/lib/kernel/admin/social-desk";
import { ADMIN_SOCIAL_PATH, ADMIN_SOCIAL_REPLY_PATH } from "@/lib/kernel/admin/types";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
}));

const copy = ADMIN_SEN.social;

function sampleRow(overrides: Partial<SocialQueueItemView> = {}): SocialQueueItemView {
  return {
    id: "draft-row-01",
    module: "AI_TEZGAH",
    platform: "LINKEDIN",
    title: "Başlık",
    body: "Gövde metni https://yetkin.ai/tezgah",
    imageUrl: null,
    imagePrompt: "",
    targetUrl: "https://yetkin.ai/tezgah",
    status: "DRAFT",
    externalPostId: null,
    lastError: "Platform hata verdi",
    scheduledAt: null,
    autoApproved: false,
    attempts: 0,
    nextRetryAt: null,
    createdAt: "2026-11-29T00:00:00.000Z",
    ...overrides,
  };
}

function autonomy(): SocialBoardView["autonomy"] {
  return {
    enabled: false,
    dailyLimit: 4,
    publishedToday: 0,
    remaining: 4,
    platformHourlyLimit: 1,
  };
}

function envelope(data: Record<string, unknown>) {
  return {
    ok: true,
    error: null,
    requestId: "req-social-ui",
    apiVersion: "1",
    data,
  };
}

describe("admin sosyal masa UI", () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;
  const fetchMock = vi.fn();
  const confirmMock = vi.fn(() => true);

  beforeEach(() => {
    fetchMock.mockReset();
    refresh.mockReset();
    confirmMock.mockReset();
    confirmMock.mockReturnValue(true);
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", confirmMock);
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

  async function mount(row = sampleRow()) {
    await act(async () => {
      root?.render(
        createElement(AdminSocialDesk, {
          connections: [],
          items: [row],
          queue: {
            items: [row],
            page: 1,
            pageSize: 20,
            total: 1,
            status: "ALL",
            platform: "ALL",
          },
          inbound: [],
          autonomy: autonomy(),
        }),
      );
    });
  }

  it("satır hatasını role=alert ile satırın yanında basar", async () => {
    await mount();
    const alerts = Array.from(document.querySelectorAll('[role="alert"]'));
    expect(alerts.some((node) => node.textContent?.includes("Platform hata verdi"))).toBe(true);
  });

  it("yanıt modülünü sunucu cevabından senkronlar", async () => {
    fetchMock.mockResolvedValue({
      json: async () =>
        envelope({
          draft: "Yanıt taslağı https://yetkin.ai/hibe",
          module: "TUBITAK_1507",
          note: "ok",
        }),
    });
    await mount();
    const selects = Array.from(document.querySelectorAll("select"));
    const replySelect = selects[selects.length - 1];
    if (!(replySelect instanceof HTMLSelectElement)) {
      throw new Error("Yanıt modül seçimi yok.");
    }
    await act(async () => {
      replySelect.value = "AI_TEZGAH";
      replySelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const buttons = Array.from(document.querySelectorAll("button"));
    const replyButton = buttons.find((button) => button.textContent === copy.reply);
    if (!(replyButton instanceof HTMLButtonElement)) {
      throw new Error("Yanıt düğmesi yok.");
    }
    await act(async () => {
      replyButton.click();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalled();
    const call = fetchMock.mock.calls.find((entry) => String(entry[0]).includes(ADMIN_SOCIAL_REPLY_PATH));
    expect(call).toBeTruthy();
    expect(replySelect.value).toBe("TUBITAK_1507");
    expect(document.body.textContent).toContain(copy.replyModuleNote("TÜBİTAK 1507 Hibe"));
  });

  it("kaydedilmemiş değişiklik varken yenilemeden önce uyarır", async () => {
    await mount();
    const titleInput = document.querySelector("input");
    if (!(titleInput instanceof HTMLInputElement)) {
      throw new Error("Başlık alanı yok.");
    }
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      setter?.call(titleInput, "Değişti");
      titleInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const generate = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent === copy.generate,
    );
    if (!(generate instanceof HTMLButtonElement)) {
      throw new Error("Paket düğmesi yok.");
    }
    fetchMock.mockResolvedValue({
      json: async () => envelope({ created: 4, note: "ok" }),
    });
    confirmMock.mockReturnValue(false);
    await act(async () => {
      generate.click();
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock.mock.calls.some((entry) => String(entry[0]).includes(ADMIN_SOCIAL_PATH))).toBe(
      true,
    );
    expect(confirmMock).toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("süzgeç kontrolleri ve sayfalama etiketleri görünür", async () => {
    await mount();
    expect(document.body.textContent).toContain(copy.filterStatus);
    expect(document.body.textContent).toContain(copy.filterPlatform);
    expect(document.body.textContent).toContain(copy.archive);
    expect(document.body.textContent).toContain(copy.pageLabel(1, 1, 1));
  });
});
