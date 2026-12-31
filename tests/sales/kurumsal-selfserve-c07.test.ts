import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCitizenLoginHref } from "@/lib/kernel/auth/redirects";
import { KURUMSAL_SCREENING_PURCHASE_PATH } from "@/lib/sales/kurumsal-screening-purpose";

function src(path: string): string {
  return readFileSync(join(process.cwd(), path), "utf8");
}

describe("C-07 kurumsal self-serve yolu", () => {
  it("paket kartı oturumlu ve oturumsuz kullanıcıyı gerçek satın alma çapasına taşır", () => {
    expect(buildCitizenLoginHref("/kurumsal/ilanlar#kurumsal-paket")).toBe(
      "/login?next=%2Fkurumsal%2Filanlar%23kurumsal-paket",
    );

    const page = src("app/(public)/kurumsal/page.tsx");
    expect(page).toContain('const KURUMSAL_SELF_SERVE_PATH = "/kurumsal/ilanlar#kurumsal-paket"');
    expect(page).toContain("buildCitizenLoginHref(KURUMSAL_SELF_SERVE_PATH)");
    expect(page).toContain("signedIn ? KURUMSAL_SELF_SERVE_PATH");
    expect(page).toContain("Giriş yap ve paketi aç");
    expect(page).toContain("Paketi satın al");
    expect(page).toContain("Ön talep bırak");
  });

  it("kayıtlı fatura künyesi sunucuda okunup kokpitte hadSaved/collapsible olarak kullanılır", () => {
    const page = src("app/(kernel)/kurumsal/ilanlar/page.tsx");
    expect(page).toContain("readKurumsalCheckoutBillingSeed");
    expect(page).toContain("initialBilling={initialBilling}");
    expect(page).toContain("billingHadSaved={billingHadSaved}");

    const billingSeed = src("lib/sales/kurumsal-checkout-billing.ts");
    expect(billingSeed).toContain("readBillingInfo");
    expect(billingSeed).toContain("readUserProfileBillingSeed");
    expect(billingSeed).toContain("checkoutBillingFormSeed");

    const deck = src("components/kurumsal/ops-deck.tsx");
    expect(deck).toContain("initialBilling?: CheckoutBillingFormState");
    expect(deck).toContain("billingHadSaved?: boolean");
    expect(deck).toContain("initialBilling={initialBilling}");
    expect(deck).toContain("billingHadSaved={billingHadSaved}");

    const cockpit = src("components/kurumsal/screening-cockpit.tsx");
    expect(cockpit).toContain("useState<CheckoutBillingFormState>(initialBilling)");
    expect(cockpit).toContain("hadSaved={billingHadSaved} collapsible");
  });

  it("402 purchasePath gerçek kasa çapasıdır; katalog kapalı mesajı ön talebi ayrı gösterir", () => {
    expect(KURUMSAL_SCREENING_PURCHASE_PATH).toBe("/kurumsal/ilanlar#kurumsal-paket");
    const purpose = src("lib/sales/kurumsal-screening-purpose.ts");
    expect(purpose).not.toContain('PURCHASE_PATH = "/kurumsal#kurumsal-teklif"');

    const load = src("lib/sales/kurumsal-screening-load.ts");
    expect(load).toContain("entitlement.purchasePath || KURUMSAL_SCREENING_PURCHASE_PATH");

    const checkout = src("app/api/kurumsal/satin-al/route.ts");
    expect(checkout).toContain("Ön talep: /kurumsal#kurumsal-teklif");
    expect(checkout).not.toContain("Ön talep: ${KURUMSAL_SCREENING_PURCHASE_PATH}");
  });
});
