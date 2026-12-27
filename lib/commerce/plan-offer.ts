import type { PriceCatalogStore } from "@/lib/kernel/pricing/catalog";
import {
  COMMERCE_PLANS,
  commercePlanSpec,
  type CommercePlanCode,
  type CommercePlanUnit,
} from "@/lib/commerce/plan-gates";
import { COMMERCE_MONTHLY_MODULE } from "@/lib/commerce/subscription";

/**
 * E-ticaret paket tahsilatının tek doğruluk kaynağı.
 *
 * Vitrin ve PayTR aynı fonksiyonu okur.
 * Katalogda `commerce/<unit>` satırı aktifse tutar satırdandır ve vitrin `live` basar.
 * Satır yoksa veya kapalıysa vitrin `planned` basar; tahsilat 422 vermez,
 * `plan-gates` açılış tutarına (`listPriceMinor`) düşer. İki yüzey farklı rakam uydurmaz.
 */

export { COMMERCE_PLAN_UNITS, type CommercePlanUnit } from "@/lib/commerce/plan-gates";

/**
 * Varsayılan katalog birimi.
 *
 * H1 tedavisi: plansız açılan lisans ekranı sessizce Büyüme'ye (3.990 TL)
 * kilitlenmesin. Ekran **üç paketi** karşılaştırmalı gösterir; hiçbir paket
 * varsayılan olarak "seçilmiş" sayılmaz. Bu sabit yalnız tutar okumasında
 * (katalog önizlemesi, eski istemci gövdesi) kullanılan **en ucuz** kademedir.
 */
export const DEFAULT_COMMERCE_PLAN_UNIT: CommercePlanUnit = "starter";

const COMMERCE_LICENSE_PURPOSE_PREFIX = "commerce-license:" as const;

export function parseCommercePlanUnit(value: unknown): CommercePlanUnit | null {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "starter" || raw === "growth" || raw === "scale") {
    return raw;
  }
  return null;
}

/** Plan kodundan katalog birimi. Tanınmayan kod **starter** (fail-closed). */
export function commercePlanUnitForCode(code: unknown): CommercePlanUnit {
  if (code === "GROWTH") {
    return "growth";
  }
  if (code === "SCALE") {
    return "scale";
  }
  return "starter";
}

/** Gövde boşsa veya tanınmazsa **starter**. Satın alma isteği plansız kalmaz. */
export function commercePlanUnitOrDefault(value: unknown): CommercePlanUnit {
  return parseCommercePlanUnit(value) ?? DEFAULT_COMMERCE_PLAN_UNIT;
}

export function commercePlanCodeForUnit(unit: CommercePlanUnit): CommercePlanCode {
  if (unit === "starter") {
    return "STARTER";
  }
  if (unit === "scale") {
    return "SCALE";
  }
  return "GROWTH";
}

export function commerceLicensePurpose(unit: CommercePlanUnit): string {
  return `${COMMERCE_LICENSE_PURPOSE_PREFIX}${unit}`;
}

/** `commerce-license:starter|growth|scale`. Eski `monthly` burada `null` döner. */
export function commercePlanUnitFromPurpose(purpose: string | null | undefined): CommercePlanUnit | null {
  if (!purpose?.startsWith(COMMERCE_LICENSE_PURPOSE_PREFIX)) {
    return null;
  }
  return parseCommercePlanUnit(purpose.slice(COMMERCE_LICENSE_PURPOSE_PREFIX.length));
}

export type CommercePlanOffer = {
  code: CommercePlanCode;
  unit: CommercePlanUnit;
  title: string;
  /** Kod sözleşmesindeki açılış tutarı. Katalog satırı bunu ezebilir. */
  listPriceMinor: number;
  /** Tahsil edilecek tutar: aktif katalog satırı, yoksa açılış tutarı. */
  amountMinor: number;
  honesty: "live" | "planned";
  catalogActive: boolean;
};

function catalogAmountLive(entry: {
  isActive: boolean;
  unitType: string;
  currencyCode: string;
  amountMinor: number;
} | null): number | null {
  if (!entry || !entry.isActive || entry.unitType !== "MINOR" || entry.currencyCode !== "TRY") {
    return null;
  }
  if (!Number.isInteger(entry.amountMinor) || entry.amountMinor <= 0) {
    return null;
  }
  return entry.amountMinor;
}

export async function resolveCommercePlanOffer(
  catalog: Pick<PriceCatalogStore, "findActiveEntry">,
  unit: CommercePlanUnit,
): Promise<CommercePlanOffer> {
  const spec = COMMERCE_PLANS.find((row) => row.unit === unit) ?? commercePlanSpec(commercePlanCodeForUnit(unit));
  const entry = await catalog.findActiveEntry(COMMERCE_MONTHLY_MODULE, unit);
  const liveAmount = catalogAmountLive(entry);
  const catalogActive = liveAmount != null;
  return {
    code: spec.code,
    unit: spec.unit,
    title: spec.title,
    listPriceMinor: spec.listPriceMinor,
    amountMinor: liveAmount ?? spec.listPriceMinor,
    honesty: catalogActive ? "live" : "planned",
    catalogActive,
  };
}

export type CommerceLicenseCharge = {
  amountMinor: number;
  planCode: CommercePlanCode;
  unit: CommercePlanUnit;
  honesty: "live" | "planned";
  /** Eski `commerce/monthly` satırı. Yeni sipariş bunu açmaz. */
  legacyMonthly: boolean;
};

/**
 * CLEARED siparişin beklenen tutarı.
 * `commerce-license:monthly` yalnız eski katalog satırını okur; satır yoksa `null` (eski 422 kapısı).
 * `starter|growth|scale` katalog kapalıyken açılış tutarına düşer: bu yeni satış açmaz
 * (checkout vitrin tarafında kapalıdır) fakat satır açıkken oluşturulmuş pending/CLEARED
 * siparişin webhook yerleşimi kırılmaz. Canlı katalogda tutar eşleşmesi zorunludur;
 * katalog kapalıysa siparişin mühürlü tutarı esas alınır.
 */
export async function resolveCommerceLicenseCharge(
  catalog: Pick<PriceCatalogStore, "findActiveEntry">,
  purpose: string,
): Promise<CommerceLicenseCharge | null> {
  if (purpose === `${COMMERCE_LICENSE_PURPOSE_PREFIX}monthly`) {
    const entry = await catalog.findActiveEntry(COMMERCE_MONTHLY_MODULE, "monthly");
    const amountMinor = catalogAmountLive(entry);
    if (amountMinor == null) {
      return null;
    }
    return {
      amountMinor,
      planCode: "GROWTH",
      unit: "growth",
      honesty: "live",
      legacyMonthly: true,
    };
  }
  const unit = commercePlanUnitFromPurpose(purpose);
  if (!unit) {
    return null;
  }
  const offer = await resolveCommercePlanOffer(catalog, unit);
  return {
    amountMinor: offer.amountMinor,
    planCode: offer.code,
    unit: offer.unit,
    honesty: offer.honesty,
    legacyMonthly: false,
  };
}
