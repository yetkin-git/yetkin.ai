/**
 * Lisans sapmasından idempotent teslimat onarımı (heal / fulfill).
 * CLEARED sipariş + canlı `license_gap` için ürün kancasını yeniden çalıştırır.
 * Cüzdan CREDIT yazmaz. Serbest tutar / iade yolu değildir.
 * Mühür `license_gap_heal` yazılmazsa işlem geçerli sayılmaz.
 */
import type { SuperAdminAuditWriter } from "@/lib/kernel/admin/audit-log";
import { SUPER_ADMIN_AUDIT_SEAL_MISSED, writeSuperAdminAudit } from "@/lib/kernel/admin/audit-log";
import { ConflictError } from "@/lib/kernel/http/errors";
import { logEvent } from "@/lib/kernel/observability/log";
import { notifyAcademyLicenseHook } from "@/lib/kernel/payments/academy-license-hook";
import { notifyCareerLicenseHook } from "@/lib/kernel/payments/career-license-hook";
import type { PaymentOrderSnapshot } from "@/lib/kernel/payments/clearing";
import { notifyCommerceLicenseHook } from "@/lib/kernel/payments/commerce-license-hook";
import { notifyJuniorLicenseHook } from "@/lib/kernel/payments/junior-license-hook";
import type { LicenseGap, LicenseGapProduct } from "@/lib/kernel/payments/license-gap";
import { notifyTezgahLicenseHook } from "@/lib/kernel/payments/tezgah-license-hook";

export type LicenseGapHealOutcome = "healed" | "replay";

export type LicenseGapHealPorts = {
  audit: SuperAdminAuditWriter;
  /** Heal sonrası canlı sapma hâlâ duruyor mu? */
  isStillGapped: (merchantOid: string) => Promise<boolean>;
};

/**
 * Ürün kovasına göre mevcut idempotent teslimat kancasını yeniden çalıştırır.
 * Hosted abonelik Tezgâh kancası üzerindedir.
 */
export async function notifyLicenseGapProductHooks(
  order: PaymentOrderSnapshot,
  product: LicenseGapProduct,
): Promise<void> {
  switch (product) {
    case "academy":
      await notifyAcademyLicenseHook(order);
      return;
    case "junior":
      await notifyJuniorLicenseHook(order);
      return;
    case "commerce":
      await notifyCommerceLicenseHook(order);
      return;
    case "career":
      await notifyCareerLicenseHook(order);
      return;
    case "hosted":
    case "tezgah":
      await notifyTezgahLicenseHook(order);
      return;
    default: {
      const _exhaustive: never = product;
      throw new ConflictError(`Bilinmeyen lisans ürünü: ${_exhaustive}`);
    }
  }
}

async function sealHeal(
  ports: LicenseGapHealPorts,
  input: {
    actorUserId: string;
    gap: LicenseGap;
    reason: string;
    outcome: LicenseGapHealOutcome;
  },
): Promise<void> {
  const written = await writeSuperAdminAudit(ports.audit, {
    actorUserId: input.actorUserId,
    action: "license_gap_heal",
    target: input.gap.merchantOid,
    detail: [
      `product=${input.gap.product}`,
      `reasonCode=${input.gap.reason}`,
      `outcome=${input.outcome}`,
      `anomaly=license_gap`,
      input.reason,
    ].join(" · "),
  });
  if (!written) {
    throw new ConflictError(SUPER_ADMIN_AUDIT_SEAL_MISSED);
  }
}

/**
 * Sapma satırı için ürün kancasını yeniden çalıştırır.
 * Koltuk açılmazsa (hâlâ gap) mühür yazılmaz ve ConflictError fırlatılır.
 * Koltuk zaten varsa replay + mühür (idempotent).
 */
export async function healLicenseGapExact(
  ports: LicenseGapHealPorts,
  input: {
    actorUserId: string;
    gap: LicenseGap;
    order: PaymentOrderSnapshot;
    reason: string;
  },
): Promise<{ outcome: LicenseGapHealOutcome; product: LicenseGapProduct }> {
  const { gap, order } = input;
  if (order.status !== "CLEARED") {
    throw new ConflictError("Yalnız CLEARED sipariş onarılır.");
  }
  if (order.merchantOid !== gap.merchantOid || order.amountMinor !== gap.amountMinor) {
    throw new ConflictError("Sipariş sapma ile aynı değil. Onarım başlatılmadı.");
  }
  if (!order.userId || order.userId !== gap.userId) {
    throw new ConflictError("Sipariş sahibi sapma ile aynı değil. Onarım başlatılmadı.");
  }

  const alreadySeated = !(await ports.isStillGapped(gap.merchantOid));
  if (alreadySeated) {
    await sealHeal(ports, { ...input, outcome: "replay" });
    logEvent({
      level: "info",
      event: "license.gap.heal",
      userId: gap.userId,
      merchantOid: gap.merchantOid,
      orderId: gap.orderId,
      purpose: gap.purpose,
      action: gap.product,
      reason: "replay",
      applied: false,
    });
    return { outcome: "replay", product: gap.product };
  }

  await notifyLicenseGapProductHooks(order, gap.product);

  const stillGapped = await ports.isStillGapped(gap.merchantOid);
  if (stillGapped) {
    logEvent({
      level: "error",
      event: "license.gap.heal",
      userId: gap.userId,
      merchantOid: gap.merchantOid,
      orderId: gap.orderId,
      purpose: gap.purpose,
      action: gap.product,
      reason: "still_gapped",
      applied: false,
    });
    throw new ConflictError(
      "Lisans kancası çalıştı ama sapma sürüyor. Mühür yazılmadı; iade veya dikey inceleme gerekir.",
    );
  }

  await sealHeal(ports, { ...input, outcome: "healed" });
  logEvent({
    level: "info",
    event: "license.gap.heal",
    userId: gap.userId,
    merchantOid: gap.merchantOid,
    orderId: gap.orderId,
    purpose: gap.purpose,
    action: gap.product,
    reason: "healed",
    applied: true,
  });
  return { outcome: "healed", product: gap.product };
}
