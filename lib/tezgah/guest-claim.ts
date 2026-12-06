import "server-only";

import { getPrisma } from "@/lib/kernel/db";
import { classifyPaymentOrderPurpose, PAYMENT_ORDER_PURPOSE } from "@/lib/kernel/payments/order-purpose";
import {
  CLAIM_TOKEN_TTL_MS,
  createClaimToken,
  tezgahGuestMerchantOid,
} from "@/lib/tezgah/guest-checkout";

export const CLAIM_TOKEN_ALREADY_USED =
  "Bu bağlantı kullanıldı. Giriş yapıp Tezgâh'a geç." as const;
export const CLAIM_TOKEN_EXPIRED =
  "Bu bağlantının süresi doldu. Yeni bir bağlantı için destekle iletişime geç." as const;
export const CLAIM_TOKEN_UNKNOWN = "Bu bağlantı eksik veya bozuk." as const;
export const CLAIM_ORDER_NOT_CLEARED =
  "Ödeme henüz onaylanmadı. Birkaç dakika sonra bağlantıyı yeniden aç." as const;

export function isGuestProOrder(row: {
  provider: string;
  currencyCode: string;
  guestEmail: string | null;
  purpose: string;
}): row is typeof row & { guestEmail: string } {
  return row.provider === "paytr" && row.currencyCode === "TRY" && !!row.guestEmail?.trim() &&
    classifyPaymentOrderPurpose(row.purpose) === PAYMENT_ORDER_PURPOSE.TEZGAH_PRO;
}

export type GuestClaimOrder = {
  id: string;
  merchantOid: string;
  guestEmail: string;
  userId: string | null;
  claimDeliveredAt: Date | null;
  claimTokenUsedAt: Date | null;
};

export type ClaimLookup =
  | { ok: true; order: GuestClaimOrder }
  | { ok: false; reason: "unknown" | "used" | "expired" | "not_cleared"; message: string };

/** `/claim/[token]` sayfası ve redeem rotası aynı kapıyı okur. */
export async function loadClaimOrder(
  token: string,
  now: Date = new Date(),
  allowAuthenticatedReplay = false,
): Promise<ClaimLookup> {
  const clean = token.trim();
  if (!isClaimTokenShaped(clean)) {
    return { ok: false, reason: "unknown", message: CLAIM_TOKEN_UNKNOWN };
  }
  const row = await getPrisma().paymentOrder.findUnique({
    where: { claimToken: clean },
    select: {
      id: true, merchantOid: true, provider: true, guestEmail: true, currencyCode: true,
      purpose: true, status: true, userId: true, claimTokenExpiresAt: true,
      claimTokenUsedAt: true, claimDeliveredAt: true,
    },
  });
  if (!row || !isGuestProOrder(row)) {
    return { ok: false, reason: "unknown", message: CLAIM_TOKEN_UNKNOWN };
  }
  // Legacy orders could have a user and even a used token without a delivered product.
  if ((row.claimDeliveredAt && (!allowAuthenticatedReplay || !row.userId)) ||
      (row.claimTokenUsedAt && !row.userId)) {
    return { ok: false, reason: "used", message: CLAIM_TOKEN_ALREADY_USED };
  }
  if (!row.claimTokenExpiresAt || row.claimTokenExpiresAt.getTime() <= now.getTime()) {
    return { ok: false, reason: "expired", message: CLAIM_TOKEN_EXPIRED };
  }
  if (row.status !== "CLEARED") {
    return { ok: false, reason: "not_cleared", message: CLAIM_ORDER_NOT_CLEARED };
  }
  return { ok: true, order: row };
}

/** `tezgahGuestMerchantOid` — e-posta + anahtar. Ops ve test için dışa açılır. */
export { tezgahGuestMerchantOid };

/** Claim token biçimi: base64url 43 karakter (32 bayt). Kaba kuvvet yüzeyini daraltır. */
export function isClaimTokenShaped(raw: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/u.test(raw.trim());
}

/** Tek kullanımlık token üreticisi ve ömrü — claim yüzeyinin tek okuma noktası. */
export { CLAIM_TOKEN_TTL_MS, createClaimToken } from "@/lib/tezgah/guest-checkout";
