import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { commerceOsHref } from "@/lib/commerce/os-rules";
import { readCommerceTrialQuotaSnapshot } from "@/lib/commerce/subscription-lifecycle";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("P1 — magazam ↔ kokpit köprüsü ve yüzey ayrımı", () => {
  it("P1.3 — StoreSubnav operasyon paneline deep-link eder", () => {
    const subnav = read("components/commerce/store-subnav.tsx");
    expect(subnav).toContain("data-store-operations-bridge");
    expect(subnav).toContain("commerceOsHref");
    expect(subnav).toContain('tab: "siparis"');
    expect(subnav).toContain("data-surface-split");
    expect(commerceOsHref({ tab: "siparis", storeId: "store_1" })).toBe(
      "/panel/e-ticaret?sekme=siparis&magaza=store_1",
    );
    expect(commerceOsHref({ tab: "kargo", storeId: "store_1" })).toBe(
      "/panel/e-ticaret?sekme=kargo&magaza=store_1",
    );
    expect(commerceOsHref({ tab: "kanallar", storeId: "store_1" })).toBe(
      "/panel/e-ticaret?sekme=kanallar&magaza=store_1",
    );
  });

  it("P1.1 / P1.2 — magazam kanalları TY/HB CRUD; Amazon/N11 panel deep-link", () => {
    const page = read("app/(kernel)/magazam/[storeId]/kanallar/page.tsx");
    expect(page).toContain("data-channels-os-bridge");
    expect(page).toContain('tab: "kanallar"');
    expect(page).toContain("ChannelDesk");
    expect(page).toContain('"TRENDYOL"');
    expect(page).toContain('"HEPSIBURADA"');
    expect(page).not.toContain('channel="AMAZON"');
    expect(page).not.toContain('channel="N11"');
    const cockpit = read("components/commerce/os-cockpit.tsx");
    expect(cockpit).toContain("data-channel-os-only");
    expect(cockpit).toContain("TY/HB ürün eşlemesi (CRUD mağazam)");
  });

  it("P1.6 — CRUD mağazam · operasyon panel bilgilendirmesi her iki yüzeyde", () => {
    const copy = read("lib/copy/sen-voice/magazam.ts");
    expect(copy).toContain("surfaceSplit");
    expect(copy).toContain("CRUD mağazam");
    expect(read("components/commerce/store-subnav.tsx")).toContain("surfaceSplit");
    expect(read("components/commerce/os-cockpit.tsx")).toContain("CRUD mağazam · operasyon bu panel");
    expect(read("app/(kernel)/panel/e-ticaret/page.tsx")).toContain("Operasyon paneli");
  });
});

describe("P1.4 — deneme kota sayacı", () => {
  it("TRIALING satırda kalan/limit üretir; diğer durumlarda null", () => {
    expect(readCommerceTrialQuotaSnapshot(null)).toBeNull();
    expect(readCommerceTrialQuotaSnapshot({ status: "ACTIVE", trialQuestionsUsed: 10 })).toBeNull();
    const snap = readCommerceTrialQuotaSnapshot({
      status: "TRIALING",
      trialQuestionsUsed: 40,
      trialOptimizationsUsed: 15,
    });
    expect(snap).toEqual({
      questionsUsed: 40,
      questionsLimit: 250,
      questionsRemaining: 210,
      optimizationsUsed: 15,
      optimizationsLimit: 100,
      optimizationsRemaining: 85,
    });
  });

  it("kokpit lisans şeridi kota özetini basar", () => {
    const ui = read("components/commerce/os-cockpit.tsx");
    expect(ui).toContain("data-trial-quota");
    expect(ui).toContain("Soru:");
    expect(ui).toContain("Optimizasyon:");
    expect(read("lib/commerce/os-license-band.ts")).toContain("trialQuota");
    expect(read("lib/commerce/cockpit-load.ts")).toContain("readCommerceTrialQuotaSnapshot");
  });
});

describe("P1.5 — soft-close / slug çakışması UX", () => {
  it("kimlik formu soft-close politikası ve slug uyarıları taşır", () => {
    const form = read("components/commerce/store-identity-form.tsx");
    expect(form).toContain("data-soft-close-policy");
    expect(form).toContain("data-soft-close-action");
    expect(form).toContain("softCloseConfirm");
    expect(form).toContain("slugConflictHint");
    const create = read("components/commerce/store-create-form.tsx");
    expect(create).toContain("data-slug-conflict");
    expect(create).toContain("slugConflictHint");
    const copy = read("lib/copy/sen-voice/magazam.ts");
    expect(copy).toContain("Mağaza silinmez");
    expect(copy).toContain("soft-close");
  });
});
