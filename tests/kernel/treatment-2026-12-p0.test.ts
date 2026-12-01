import { describe, expect, it } from "vitest";
import { CUZDAN_SEN } from "@/lib/copy/sen-voice/cuzdan";
import { parseCommerceSubscriptionConsent } from "@/lib/commerce/subscription-checkout";
import {
  CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD,
  CHECKOUT_LEGAL_CONSENT_VERSION,
  checkoutAutoRenewalConsentSchema,
  isKnownCheckoutConsentVersion,
} from "@/lib/kernel/legal/checkout-consent";
import { buildPaytrDronCheckoutReturnUrl } from "@/lib/kernel/payments/wallet-checkout-passport";
import {
  buildHomeProofLines,
  HOME_PROOF_CACHE_TTL_SECONDS,
  HOME_PROOF_MIN_COUNT,
  type HomeSocialProof,
} from "@/lib/pricing/home-social-proof";
import { GUEST_EMAIL_REGISTERED } from "@/lib/tezgah/guest-checkout";

const BASE_CONSENT = {
  distanceContractAccepted: true,
  digitalImmediatePerformanceAccepted: true,
  consentVersion: CHECKOUT_LEGAL_CONSENT_VERSION,
} as const;

const ZERO: HomeSocialProof = {
  verifiedSeals: 0,
  publicCards: 0,
  documents: 0,
  verifiedExperts: 0,
};

describe("P0-03 otomatik yenileme rızası", () => {
  it("sürüm 2026-12-01; yenileme onayı yoksa abonelik rızası geçmez", () => {
    expect(CHECKOUT_LEGAL_CONSENT_VERSION).toBe("2026-12-01");
    expect(parseCommerceSubscriptionConsent(BASE_CONSENT)).toBeNull();
    expect(parseCommerceSubscriptionConsent({ ...BASE_CONSENT, autoRenewalAccepted: false })).toBeNull();
    expect(parseCommerceSubscriptionConsent({ ...BASE_CONSENT, autoRenewalAccepted: "true" })).toBeNull();
    expect(parseCommerceSubscriptionConsent(null)).toBeNull();
  });

  it("açık yenileme onayı ile geçer; eski sürümle yeni abonelik açılamaz", () => {
    expect(parseCommerceSubscriptionConsent({ ...BASE_CONSENT, autoRenewalAccepted: true })).toMatchObject(
      BASE_CONSENT,
    );
    expect(
      checkoutAutoRenewalConsentSchema.safeParse({
        ...BASE_CONSENT,
        consentVersion: "2026-09-08",
        autoRenewalAccepted: true,
      }).success,
    ).toBe(false);
  });

  it("istemci payload'ı yenileme onayını açıkça taşır; geçmiş sürümler kanıt olarak okunur", () => {
    expect(CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD.autoRenewalAccepted).toBe(true);
    expect(isKnownCheckoutConsentVersion("2026-09-08")).toBe(true);
    expect(isKnownCheckoutConsentVersion("2025-01-01")).toBe(false);
    expect(isKnownCheckoutConsentVersion(null)).toBe(false);
  });
});

describe("P0-01 dron kasa dönüşü", () => {
  it("merchant_oid yalnız başarılı ve geçerli biçimli dönüşte eklenir", () => {
    const ok = new URL(buildPaytrDronCheckoutReturnUrl("https://yetkin.ai", "ok", null, "ORD_abc123"));
    expect(ok.pathname).toBe("/kasa/donus");
    expect(ok.searchParams.get("sonuc")).toBe("ok");
    expect(ok.searchParams.get("merchant_oid")).toBe("ORD_abc123");

    const fail = new URL(buildPaytrDronCheckoutReturnUrl("https://yetkin.ai", "fail", null, "ORD_abc123"));
    expect(fail.searchParams.get("sonuc")).toBe("fail");
    expect(fail.searchParams.get("merchant_oid")).toBeNull();

    const malformed = new URL(buildPaytrDronCheckoutReturnUrl("https://yetkin.ai", "ok", null, "x y"));
    expect(malformed.searchParams.get("merchant_oid")).toBeNull();
  });
});

describe("P0-02 ana sayfa kanıt sayaçları", () => {
  it("sıfır sayaçlarda satır üretmez", () => {
    expect(buildHomeProofLines(ZERO)).toEqual([]);
  });

  it("eşik altı sayaç yayımlanmaz, eşiği aşan sayaç yayımlanır", () => {
    const belowThreshold = buildHomeProofLines({
      ...ZERO,
      verifiedSeals: HOME_PROOF_MIN_COUNT - 1,
      publicCards: HOME_PROOF_MIN_COUNT,
    });
    expect(belowThreshold.map((line) => line.id)).toEqual(["cards"]);
  });

  it("uzman sayacı k-anonimlik ve ürün tabanının büyüğünü aşmadan yayımlanmaz", () => {
    expect(buildHomeProofLines({ ...ZERO, verifiedExperts: HOME_PROOF_MIN_COUNT - 1 })).toEqual([]);
    expect(
      buildHomeProofLines({ ...ZERO, verifiedExperts: HOME_PROOF_MIN_COUNT }).map((line) => line.id),
    ).toEqual(["experts"]);
  });

  it("sayaç önbelleği 600 saniyedir", () => {
    expect(HOME_PROOF_CACHE_TTL_SECONDS).toBe(600);
  });
});

describe("P0-04 cüzdan dili", () => {
  it("kart iadesi vaadi yok; bakiye platform içi dijital üretim kredisi olarak konumlanır", () => {
    expect(CUZDAN_SEN.refundBody).not.toContain("karta iade edilir");
    expect(CUZDAN_SEN.refundBody).not.toContain("self-servis");
    expect(CUZDAN_SEN.refundBody).toContain("nakde çevrilmez");
    expect(CUZDAN_SEN.refundBody).toContain("ön ödemeli dijital üretim kredisidir");
    expect(CUZDAN_SEN.refundBody).toContain("hesap kapatma veya destek kanalı");
    expect(CUZDAN_SEN.description).toContain("platform içi dijital üretim kredisidir");
    expect(CUZDAN_SEN.description).toContain("ön ödemeli kullanım hakkı");
  });

  it("yüklenemeyen bakiye dürüst durumu gösterir; örnek düzen ibaresi yoktur", () => {
    expect(CUZDAN_SEN.balanceGuestValue).toContain("yüklenemedi");
    expect(CUZDAN_SEN.unboundBadge).toBe("Hareket listesi yüklenemedi");
    expect(CUZDAN_SEN.unboundBadge).not.toContain("örnek düzen");
  });
});

describe("P1-09 misafir e-posta çakışması", () => {
  it("hesap varlığını ifşa etmeyen genel metni basar", () => {
    expect(GUEST_EMAIL_REGISTERED).toBe(
      "Bu e-posta adresiyle misafir işlemine devam edilemiyor. Mevcut hesabınla giriş yapabilir veya farklı bir e-posta kullanabilirsin.",
    );
  });
});
