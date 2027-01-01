import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD,
  CHECKOUT_LEGAL_CONSENT_PAYLOAD,
  CHECKOUT_LEGAL_CONSENT_VERSION,
  resolveAutoRenewalConsentStamp,
  toAutoRenewalConsentEvidence,
  toCheckoutConsentEvidence,
} from "@/lib/kernel/legal/checkout-consent";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("kasa rızası delil sicili", () => {
  it("Zod rızasını PaymentOrder / AcademyPurchase kolonlarına birebir basar", () => {
    expect(toCheckoutConsentEvidence(CHECKOUT_LEGAL_CONSENT_PAYLOAD)).toEqual({
      consentVersion: CHECKOUT_LEGAL_CONSENT_VERSION,
      distanceContractAccepted: true,
      digitalImmediatePerformanceAccepted: true,
    });
  });

  it("şema ve migrasyon kasa rıza kolonlarını taşır", () => {
    const kernel = readSrc("prisma/schema/kernel.prisma");
    const academy = readSrc("prisma/schema/academy.prisma");
    const commerce = readSrc("prisma/schema/commerce.prisma");
    const sql = readSrc("prisma/migrations/20260905010000_checkout_consent_evidence/migration.sql");
    const renewalSql = readSrc("prisma/migrations/20261201190000_auto_renewal_consent_evidence/migration.sql");
    expect(kernel).toContain("consentVersion");
    expect(kernel).toContain("distanceContractAccepted");
    expect(kernel).toContain("digitalImmediatePerformanceAccepted");
    expect(kernel).toContain("autoRenewalAccepted");
    expect(kernel).toContain("autoRenewalConsentAt");
    expect(commerce).toContain("model CommerceSubscription");
    expect(commerce).toContain("autoRenewalAccepted");
    expect(commerce).toContain("autoRenewalConsentAt");
    expect(academy).toContain("consentVersion");
    expect(academy).toContain('@@map("academy_purchases")');
    expect(sql).toContain('ALTER TABLE "payment_orders"');
    expect(sql).toContain('ALTER TABLE "academy_purchases"');
    expect(sql).toContain('"consent_version"');
    expect(sql).toContain('"distance_contract_accepted"');
    expect(sql).toContain('"digital_immediate_performance_accepted"');
    expect(renewalSql).toContain('ALTER TABLE "payment_orders"');
    expect(renewalSql).toContain('ALTER TABLE "commerce_subscriptions"');
    expect(renewalSql).toContain('"auto_renewal_accepted" BOOLEAN NOT NULL DEFAULT false');
    expect(renewalSql).toContain('"auto_renewal_consent_at" TIMESTAMP(3)');
  });

  it("yenileme kanıtı çağıranın zaman damgasını yazar; damgasız true üretilmez", () => {
    const at = new Date("2026-12-01T15:47:00.000Z");
    const earlier = new Date("2026-12-01T12:00:00.000Z");
    expect(toAutoRenewalConsentEvidence(CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD, at)).toEqual({
      consentVersion: CHECKOUT_LEGAL_CONSENT_VERSION,
      distanceContractAccepted: true,
      digitalImmediatePerformanceAccepted: true,
      autoRenewalAccepted: true,
      autoRenewalConsentAt: at,
    });
    expect(toCheckoutConsentEvidence({
      ...CHECKOUT_LEGAL_CONSENT_PAYLOAD,
      autoRenewalAccepted: true,
      autoRenewalConsentAt: at,
    }).autoRenewalConsentAt).toBe(at);
    expect(resolveAutoRenewalConsentStamp(null, at)).toEqual({
      autoRenewalAccepted: true,
      autoRenewalConsentAt: at,
    });
    expect(resolveAutoRenewalConsentStamp({ autoRenewalConsentAt: earlier }, at)).toEqual({
      autoRenewalAccepted: true,
      autoRenewalConsentAt: earlier,
    });
    expect(() => toAutoRenewalConsentEvidence(CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD, new Date(Number.NaN))).toThrow(
      /zaman damgası/,
    );
  });

  it("abonelik kasası yenileme onayını sipariş ve abonelik satırına yazar", () => {
    const route = readSrc("app/api/commerce/stores/[storeId]/subscription/route.ts");
    const checkout = readSrc("lib/commerce/subscription-checkout.ts");
    const bridge = readSrc("lib/commerce/paytr-license-bridge.ts");
    expect(route).toContain("toAutoRenewalConsentEvidence(consent, new Date())");
    expect(route).toContain("consent: renewalEvidence");
    expect(checkout).toContain("autoRenewalAccepted: renewalStamp.autoRenewalAccepted");
    expect(checkout).toContain("autoRenewalConsentAt: renewalStamp.autoRenewalConsentAt");
    expect(checkout).toContain("consentedAt: input.consent.autoRenewalConsentAt");
    expect(checkout).toContain("storeCard: input.consent.autoRenewalAccepted === true");
    expect(checkout).not.toContain("storeCard: trial");
    expect(bridge).toContain("autoRenewalAccepted: current?.autoRenewalAccepted ?? false");
    expect(bridge).toContain("autoRenewalConsentAt: current?.autoRenewalConsentAt ?? null");
  });

  it("cüzdan yükleme ve akademi satın alma rızayı kalıcı yazar; yalnız logEvent yetmez", () => {
    const topUp = readSrc("app/api/(kernel)/wallet/top-up/route.ts");
    const purchase = readSrc("app/api/academy/courses/[id]/purchase/route.ts");
    const engine = readSrc("lib/academy/engine.ts");
    expect(topUp).toContain("toCheckoutConsentEvidence(parsed.data)");
    expect(topUp).toContain("paymentOrder.create");
    expect(topUp.indexOf("toCheckoutConsentEvidence")).toBeLessThan(topUp.indexOf("paymentOrder.create"));
    expect(purchase).toContain("consent: toCheckoutConsentEvidence(parsed.data)");
    expect(engine).toContain("command.consent");
    expect(engine).toContain("toCheckoutConsentEvidence(command.consent)");
  });
});
