import { z } from "zod";

/**
 * Kasa / cüzdan yükleme rızası — 6502 ve Mesafeli Sözleşmeler Yönetmeliği.
 * Tik olmadan ifa başlamaz.
 *
 * Sürüm, kasa rıza metninin sürümüdür (yürürlük etiketi bu günden türetilir).
 * `2026-12-01`: otomatik yenilemeli abonelikler için ayrı, önceden işaretlenmemiş
 * yenileme onayı eklendi (P0-03). Tek seferlik ödemelerde bu onay istenmez.
 */
export const CHECKOUT_LEGAL_CONSENT_VERSION = "2026-12-01" as const;

/**
 * Geçmiş kasa sürümleri. Yalnız kanıt okumak için kullanılır: eski bir siparişin
 * rızası, o siparişin yazıldığı sürümle okunur. Yeni rıza bu sürümlerle alınmaz.
 */
export const CHECKOUT_LEGAL_CONSENT_VERSION_HISTORY = ["2026-09-08", "2026-12-01"] as const;

export const CHECKOUT_LEGAL_CONSENT_REQUIRED =
  "Mesafeli Satış Sözleşmesi, Ön Bilgilendirme Formu ve dijital içeriğin anında ifası için açık rıza zorunludur.";

export const CHECKOUT_AUTO_RENEWAL_CONSENT_REQUIRED =
  "Otomatik yenilemeli abonelikte yenileme tutarı, periyodu ve iptal yolu için ayrı açık onay zorunludur.";

export const checkoutLegalConsentSchema = z.object({
  distanceContractAccepted: z.literal(true),
  digitalImmediatePerformanceAccepted: z.literal(true),
  consentVersion: z.literal(CHECKOUT_LEGAL_CONSENT_VERSION),
});

export type CheckoutLegalConsent = z.infer<typeof checkoutLegalConsentSchema>;

export const CHECKOUT_LEGAL_CONSENT_PAYLOAD: CheckoutLegalConsent = {
  distanceContractAccepted: true,
  digitalImmediatePerformanceAccepted: true,
  consentVersion: CHECKOUT_LEGAL_CONSENT_VERSION,
};

/**
 * Otomatik yenilemeli plan/abonelik rızası (P0-03). Yalnız yenilemeli planlarda istenir;
 * tek seferlik ödemelerde şema bu alanı zorunlu tutmaz. Onay önceden işaretli gelemez:
 * alan yalnızca kullanıcı kutuyu işaretlediğinde `true` olur.
 */
export const checkoutAutoRenewalConsentSchema = checkoutLegalConsentSchema.extend({
  autoRenewalAccepted: z.literal(true),
});

export type CheckoutAutoRenewalConsent = z.infer<typeof checkoutAutoRenewalConsentSchema>;

export const CHECKOUT_AUTO_RENEWAL_CONSENT_PAYLOAD: CheckoutAutoRenewalConsent = {
  ...CHECKOUT_LEGAL_CONSENT_PAYLOAD,
  autoRenewalAccepted: true,
};

/**
 * Siparişe yazılan rıza kanıtı (`PaymentOrder.consentVersion` + onay alanları).
 * `distanceContractAccepted`: mesafeli satış + ön bilgilendirme onayı.
 * `digitalImmediatePerformanceAccepted`: dijital içeriğin anında ifasına onay.
 * `autoRenewalAccepted` + `autoRenewalConsentAt`: yalnız otomatik yenilemeli
 * abonelik kasasında birlikte yazılır. Tek seferlik ödemede bu iki alan yoktur.
 * Zaman damgası çağırandan gelir; bu katman `new Date()` üretmez.
 */
export type CheckoutConsentVersion = (typeof CHECKOUT_LEGAL_CONSENT_VERSION_HISTORY)[number];

export type CheckoutConsentEvidence = {
  consentVersion: CheckoutConsentVersion;
  distanceContractAccepted: true;
  digitalImmediatePerformanceAccepted: true;
  autoRenewalAccepted?: true;
  autoRenewalConsentAt?: Date;
};

export type CheckoutAutoRenewalConsentEvidence = CheckoutConsentEvidence & {
  autoRenewalAccepted: true;
  autoRenewalConsentAt: Date;
};

export function requireAutoRenewalConsentInstant(value: Date | null | undefined): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new Error("Otomatik yenileme onayı zaman damgası zorunludur.");
  }
  return value;
}

/**
 * Abonelik satırında duran ilk onay anı korunur. Damga yoksa bu kasadaki an yazılır.
 * Çağrı, kullanıcının yenilemeyi kabul ettiği istektedir; dönüş her zaman true'dur.
 */
export function resolveAutoRenewalConsentStamp(
  existing: { autoRenewalConsentAt?: Date | null } | null | undefined,
  consentedAt: Date,
): { autoRenewalAccepted: true; autoRenewalConsentAt: Date } {
  const instant = existing?.autoRenewalConsentAt
    ? requireAutoRenewalConsentInstant(existing.autoRenewalConsentAt)
    : requireAutoRenewalConsentInstant(consentedAt);
  return { autoRenewalAccepted: true, autoRenewalConsentAt: instant };
}

/** Güncel rıza da geçmiş sürüm kanıtı da bu tipe uyar (sürüm kendi metniyle yazılır). */
export function toCheckoutConsentEvidence(consent: CheckoutConsentEvidence): CheckoutConsentEvidence {
  const evidence: CheckoutConsentEvidence = {
    consentVersion: consent.consentVersion,
    distanceContractAccepted: consent.distanceContractAccepted,
    digitalImmediatePerformanceAccepted: consent.digitalImmediatePerformanceAccepted,
  };
  if (consent.autoRenewalAccepted === true) {
    evidence.autoRenewalAccepted = true;
    evidence.autoRenewalConsentAt = requireAutoRenewalConsentInstant(consent.autoRenewalConsentAt);
  }
  return evidence;
}

/** Yenileme tikini, çağıranın verdiği gerçek zaman damgasıyla kanıta bağlar. */
export function toAutoRenewalConsentEvidence(
  consent: CheckoutAutoRenewalConsent,
  consentedAt: Date,
): CheckoutAutoRenewalConsentEvidence {
  return {
    consentVersion: consent.consentVersion,
    distanceContractAccepted: consent.distanceContractAccepted,
    digitalImmediatePerformanceAccepted: consent.digitalImmediatePerformanceAccepted,
    autoRenewalAccepted: true,
    autoRenewalConsentAt: requireAutoRenewalConsentInstant(consentedAt),
  };
}

export function isKnownCheckoutConsentVersion(value: string | null | undefined): value is CheckoutConsentVersion {
  return (CHECKOUT_LEGAL_CONSENT_VERSION_HISTORY as readonly string[]).includes(value ?? "");
}

export function isCheckoutLegalConsentIssue(error: z.ZodError): boolean {
  return error.issues.some((issue) => {
    const key = issue.path[0];
    return (
      key === "distanceContractAccepted" ||
      key === "digitalImmediatePerformanceAccepted" ||
      key === "consentVersion" ||
      key === "autoRenewalAccepted"
    );
  });
}
