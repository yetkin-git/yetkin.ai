import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE } from "@/lib/tezgah/catalog";
import { resetTezgahEntitlementReadersForTests, setTezgahEntitlementReadersForTests } from "@/lib/tezgah/paid-lane";
import { consumeTezgahPaidOnlySlot, resetTezgahQuotaForTests } from "@/lib/tezgah/quota";
import {
  isMarkedTemplatePreview,
  markTemplatePreview,
  TEMPLATE_PREVIEW_MARK_TEXT,
} from "@/lib/tezgah/template-preview";

const NOW = new Date("2026-11-14T12:00:00+03:00");

describe("şablon önizleme filigranı", () => {
  it("gövdeden hemen sonra sabit bant ekler; iki kez eklemez; temiz HTML işaretli sayılmaz", () => {
    const clean = "<!DOCTYPE html><html><body><main>Merhaba</main></body></html>";
    expect(isMarkedTemplatePreview(clean)).toBe(false);
    const marked = markTemplatePreview(clean);
    expect(isMarkedTemplatePreview(marked)).toBe(true);
    expect(marked).toContain(TEMPLATE_PREVIEW_MARK_TEXT);
    expect(marked).not.toMatch(/<script/i);
    expect(marked.indexOf("data-tezgah-preview-mark")).toBeGreaterThan(marked.indexOf("<body"));
    expect(marked.indexOf("data-tezgah-preview-mark")).toBeLessThan(marked.indexOf("<main>"));
    expect(markTemplatePreview(marked)).toBe(marked);
  });
});

describe("yalnız satın almayla açılan slot", () => {
  beforeEach(() => resetTezgahQuotaForTests());
  afterEach(() => resetTezgahEntitlementReadersForTests());

  it("misafir ve ücretsiz üye 402 alır; hak düşmez", async () => {
    const guest = await consumeTezgahPaidOnlySlot(
      "guest:paid-a",
      true,
      NOW,
      null,
      "lite",
      TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
    );
    expect(guest).toMatchObject({ allowed: false, status: 402, lane: "closed", error: TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE });

    setTezgahEntitlementReadersForTests({ proActive: async () => false });
    const member = await consumeTezgahPaidOnlySlot(
      "user-paid-b",
      false,
      NOW,
      null,
      "lite",
      TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE,
    );
    expect(member).toMatchObject({ allowed: false, status: 402 });
  });

  it("Pro penceresi açıksa slot verilir ve aylık sayaç düşer", async () => {
    setTezgahEntitlementReadersForTests({ proActive: async () => true });
    const first = await consumeTezgahPaidOnlySlot("user-paid-c", false, NOW, null, "lite");
    expect(first).toMatchObject({ allowed: true, lane: "pro" });
    const second = await consumeTezgahPaidOnlySlot("user-paid-c", false, NOW, null, "lite");
    expect(second.remaining).toBe(first.remaining - 1);
  });

  it("açık metinler: Standart/Kurumsal satın almayla açılır, Basit önizleme ücretsizdir", () => {
    expect(TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE).toContain("Standart ve Kurumsal");
    expect(TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE).toContain("satın almayla");
    expect(TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE).toContain("Basit seviyede önizleme ücretsizdir");
  });
});
