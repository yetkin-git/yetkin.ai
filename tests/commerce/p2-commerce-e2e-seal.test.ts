import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planFulfillmentStatus } from "@/lib/commerce/fulfillment-rules";
import { channelComingSoon, commerceOsHref } from "@/lib/commerce/os-rules";
import { commerceIntroAmountMinor } from "@/lib/commerce/intro-pricing";
import { PROFILE_BILLING_SURFACE_HREF } from "@/lib/kernel/identity/types";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

/**
 * P2.3 — Vitrin → kayıt/fatura künyesi → ilk ay tanışma ödemesi → kanal → sipariş durumu
 * zincirini yüzey + sözleşme mühürüyle kilitler (canlı PayTR/pazaryeri yok).
 */
describe("P2.3 — commerce e2e happy-path mühürü", () => {
  it("vitrin hero'su plan seçimine iner; kayıt/giriş CTA'ları plan kartlarından panele plan taşıyarak gider", () => {
    const page = read("app/(public)/e-ticaret/page.tsx");
    expect(page).toContain('href="#eticaret-planlar"');
    expect(page).toContain('data-sem-surface="ecommerce_hero"');
    expect(page).toContain('{COPY.choosePlanCta}');
    expect(page).toContain("buildCitizenLoginHref(panelPath)");
    expect(page).not.toContain("buildCitizenRegisterHref(planPath)");
    expect(page).toContain("buildCitizenLoginHref(planPath)");
    expect(page).toContain('selectedPlan ? `/panel/e-ticaret?plan=${selectedPlan}` : "/panel/e-ticaret"');
    expect(page).toContain('id="eticaret-planlar"');
  });

  it("fatura künyesi çapası SSOT'tan gelir; lisans ekranı onu kullanır", () => {
    expect(PROFILE_BILLING_SURFACE_HREF).toBe("/profil#fatura-kunyesi");
    const checkout = read("components/commerce/license-checkout.tsx");
    expect(checkout).toContain("PROFILE_BILLING_SURFACE_HREF");
    expect(checkout).toContain("data-license-billing-required");
    expect(checkout).not.toMatch(/href=["']\/profil["']/);
  });

  it("ilk ay tutarları dinamik oranlardır; UI sabit ₺1 doğrulaması okumaz", () => {
    expect(commerceIntroAmountMinor("starter", 149_000)).toBe(14_900);
    expect(commerceIntroAmountMinor("growth", 349_000)).toBe(34_900);
    expect(commerceIntroAmountMinor("scale", 749_000)).toBe(374_500);
    const lifecycle = read("lib/commerce/subscription-lifecycle.ts");
    expect(lifecycle).not.toContain("COMMERCE_TRIAL_VERIFY_MINOR");
    const checkout = read("components/commerce/license-checkout.tsx");
    expect(checkout).not.toContain("COMMERCE_TRIAL_VERIFY_MINOR");
    expect(checkout).toContain("commerceIntroAmountMinor");
    expect(checkout).toContain("commercePlanCheckoutCta");
  });

  it("kanal bağlama OS üzerinden; comingSoon bağlama 422 sözleşmesi kodda durur", () => {
    const service = read("lib/commerce/os-service.ts");
    expect(service).toContain("channelComingSoon(kind)");
    expect(service).toContain('"Bu kanal yakında."');
    expect(channelComingSoon("TRENDYOL")).toBe(false);
    expect(commerceOsHref({ tab: "kanallar", storeId: "store_1" })).toBe(
      "/panel/e-ticaret?sekme=kanallar&magaza=store_1",
    );
  });

  it("sipariş durumu rotası session auth'tadır; NEW→PREPARED→SHIPPED makinesi mühürlüdür", () => {
    expect(ROUTE_AUTH_MAP["/api/commerce/stores/[storeId]/orders/[orderId]/status"]).toBe("session");
    const now = new Date("2026-12-13T09:00:00.000Z");
    const prepared = planFulfillmentStatus({
      from: "NEW",
      to: "PREPARED",
      cargoTrackingCode: "",
      now,
      labelPrintedAt: null,
      shippedAt: null,
    });
    expect(prepared.ok).toBe(true);
    const shipped = planFulfillmentStatus({
      from: "PREPARED",
      to: "SHIPPED",
      cargoTrackingCode: "TRK-E2E-1",
      now,
      labelPrintedAt: now,
      shippedAt: null,
    });
    expect(shipped.ok).toBe(true);
    expect(
      planFulfillmentStatus({
        from: "NEW",
        to: "SHIPPED",
        cargoTrackingCode: "TRK-E2E-1",
        now,
        labelPrintedAt: null,
        shippedAt: null,
      }).ok,
    ).toBe(false);
  });

  it("P2.1 / P2.2 — MrpFlowBar no-op yok; arşiv onayı ve toplu arşiv UX mühürlü", () => {
    const cockpit = read("components/commerce/os-cockpit.tsx");
    expect(cockpit).toContain("onSelect(step.tab)");
    expect(cockpit).not.toContain('step.tab === "siparis" ? "siparis"');
    const editor = read("components/commerce/product-editor.tsx");
    expect(editor).toContain("archiveConfirm");
    expect(editor).toContain("data-archive-policy");
    expect(editor).toContain("data-archive-done");
    const list = read("components/commerce/product-archive-list.tsx");
    expect(list).toContain("data-product-archive-list");
    expect(list).toContain("data-bulk-archive-action");
    expect(list).toContain('status: "ARCHIVED"');
    expect(read("app/(kernel)/magazam/[storeId]/urunler/page.tsx")).toContain("ProductArchiveList");
    const copy = read("lib/copy/sen-voice/magazam.ts");
    expect(copy).toContain("soft-archive");
    expect(copy).toContain("bulkArchiveConfirm");
  });
});
