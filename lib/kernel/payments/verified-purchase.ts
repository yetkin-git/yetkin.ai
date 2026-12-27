import "server-only";

import { isSupabaseUserId } from "@/lib/kernel/auth/ids";
import { getPrisma } from "@/lib/kernel/db";
import { logEvent } from "@/lib/kernel/observability/log";
import { classifyPaymentOrderPurpose, PAYMENT_ORDER_PURPOSE } from "@/lib/kernel/payments/order-purpose";

/**
 * Ödeme dönüşü doğrulaması — `/cuzdan?merchant_oid=…` (ve `masa`).
 *
 * CRO/GA4 (P0): tarayıcı `sonuc` parametresi başarı değildir; web dönüş URL'i onu
 * eklemez. GA4 `purchase` yalnız sunucuda **gerçekten kapanmış** bir ödeme emri
 * (`PaymentOrder.status` ∈ {PAID, CLEARED}) ve o emrin bu oturuma ait olması
 * hâlinde basılır. Aksi hâlde dönüşüm şişirilir ve reklam ROI'si yalan söyler.
 *
 * Okuma dar ve fail-safe: `merchant_oid` yoksa `null` döner; DB yoksa `null` döner;
 * sorgu patlarsa `null` döner (sahte satır üretilmez, dönüşüm basılmaz).
 */

export type VerifiedPurchase = {
  merchantOid: string;
  /** Ödeme emrinin ticari niyeti (`PaymentOrder.purpose`). */
  purpose: string;
  status: string;
  amountMinor: number;
  currencyCode: string;
};

/** PayTR `merchant_oid` biçimi: 10–64 karakter, alfanümerik. */
const MERCHANT_OID_RE = /^[A-Za-z0-9_-]{6,64}$/u;

export function isWellFormedMerchantOid(raw: string | null | undefined): boolean {
  return MERCHANT_OID_RE.test(raw?.trim() ?? "");
}

const SETTLED = new Set(["PAID", "CLEARED"]);

/**
 * Bu oturuma ait, kapanmış (`PAID`/`CLEARED`) bir ödeme emri var mı?
 * Başka kullanıcının emri asla dönmez (IDOR kilidi: `userId` her zaman oturumdan).
 */
export async function loadVerifiedPurchase(input: {
  userId: string;
  merchantOid: string | null | undefined;
}): Promise<VerifiedPurchase | null> {
  const merchantOid = input.merchantOid?.trim() ?? "";
  if (!isSupabaseUserId(input.userId) || !isWellFormedMerchantOid(merchantOid)) {
    return null;
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return null;
  }
  try {
    const order = await getPrisma().paymentOrder.findUnique({
      where: { merchantOid },
      select: {
        userId: true,
        merchantOid: true,
        purpose: true,
        status: true,
        amountMinor: true,
        currencyCode: true,
      },
    });
    // IDOR: başka oturumun emri dönüşüm üretmez; varlık da sızdırılmaz.
    if (!order || order.userId !== input.userId) {
      return null;
    }
    if (!SETTLED.has(order.status)) {
      return null;
    }
    return {
      merchantOid: order.merchantOid,
      purpose: order.purpose,
      status: order.status,
      amountMinor: order.amountMinor,
      currencyCode: order.currencyCode,
    };
  } catch (error) {
    logEvent({
      level: "warn",
      event: "cuzdan.return.verify_failed",
      reason: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

/**
 * Misafir (oturumsuz) ödeme doğrulaması — `/fiyatlandirma?merchant_oid=…` (P0-1).
 *
 * Üye akışındaki `loadVerifiedPurchase` oturum `userId`'sine bağlanır; misafirin
 * oturumu yoktur. Burada bağ `merchant_oid` + `guestEmail` + CLEARED durumudur:
 * `merchant_oid` 24+ bit rastgele önektir (tahmin edilemez) ve `guestEmail` yalnız
 * misafir checkout'unda yazılır. Başka hiçbir yüzey bu üçlüyle band basamaz.
 * Fail-safe: emir yoksa, sahipseiz değilse, CLEARED değilse `null` döner.
 */
export type VerifiedGuestPurchase = {
  merchantOid: string;
  amountMinor: number;
  currencyCode: string;
  /**
   * SMTP claim bağlantısı gerçekten kabul edildiyse true. `claimMailSentAt` yoksa
   * ödeme doğrulanmış olsa bile e-posta gönderildi iddiası basılmaz.
   */
  claimMailSent: boolean;
};

export async function loadVerifiedGuestPurchase(input: {
  merchantOid: string | null | undefined;
}): Promise<VerifiedGuestPurchase | null> {
  const merchantOid = input.merchantOid?.trim() ?? "";
  if (!isWellFormedMerchantOid(merchantOid)) {
    return null;
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return null;
  }
  try {
    const order = await getPrisma().paymentOrder.findUnique({
      where: { merchantOid },
      select: {
        merchantOid: true,
        guestEmail: true,
        userId: true,
        purpose: true,
        orderPurpose: true,
        status: true,
        amountMinor: true,
        currencyCode: true,
        claimMailSentAt: true,
      },
    });
    if (!order || order.userId !== null || !order.guestEmail) {
      return null;
    }
    // Bağ yalnız misafir Tezgâh Pro siparişidir. İleride başka bir misafir ürünü
    // aynı "userId null + guestEmail" şemasını kullanırsa fiyatlandırma bandı ve
    // GA4 purchase'ı yanlış ürüne yazılmaz.
    const tezgahProPurpose =
      order.orderPurpose === PAYMENT_ORDER_PURPOSE.TEZGAH_PRO ||
      classifyPaymentOrderPurpose(order.purpose) === PAYMENT_ORDER_PURPOSE.TEZGAH_PRO;
    if (!tezgahProPurpose) {
      return null;
    }
    if (order.status !== "CLEARED") {
      return null;
    }
    return {
      merchantOid: order.merchantOid,
      amountMinor: order.amountMinor,
      currencyCode: order.currencyCode,
      claimMailSent: order.claimMailSentAt != null,
    };
  } catch (error) {
    logEvent({
      level: "warn",
      event: "fiyatlandirma.guest.return.verify_failed",
      reason: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

/** Ödeme emri niyeti → GA4 masa kimliği. */
export function deskForPurpose(purpose: string | null | undefined): string {
  const value = purpose?.trim() ?? "";
  const folded = value.toLowerCase();
  if (folded.startsWith("hosted-site:") || value === "HOSTED_SITE") {
    return "sitelerim";
  }
  if (
    folded.startsWith("tezgah-license") ||
    value === "TEZGAH_PRO" ||
    value === "TEZGAH_CREDIT"
  ) {
    return "tezgah";
  }
  if (folded.startsWith("commerce-license") || value === "COMMERCE_LICENSE") {
    return "e-ticaret";
  }
  if (folded.startsWith("junior")) {
    return "junior";
  }
  if (
    folded.startsWith("career") ||
    value === "CAREER_PUBLICATION" ||
    folded.startsWith("career-license:")
  ) {
    return "career";
  }
  if (folded.startsWith("kurumsal-license:") || folded.startsWith("kurumsal")) {
    return "kurumsal";
  }
  // Hibe: kanonik enum da legacy dizgi de hibe masasına düşer.
  if (
    folded.startsWith("grant") ||
    folded.startsWith("hibe") ||
    value === "GRANT_DOSSIER" ||
    value === "HIBE_AGENCY"
  ) {
    return "hibe";
  }
  return "cuzdan";
}
