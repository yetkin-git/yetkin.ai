import { z } from "zod";
import type { SessionUser } from "@/lib/kernel/auth/ids";
import { AuthRequiredError } from "@/lib/kernel/auth/require-session";
import { SUPER_ADMIN_FORBIDDEN, assertSuperAdminActor } from "@/lib/kernel/auth/super-admin";
import { NotFoundError, BadRequestError } from "@/lib/kernel/http/errors";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/kernel/http/json";
import { toAmountMinor } from "@/lib/kernel/money/amount-minor";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { assertHoldBps } from "@/lib/kernel/pricing/hold-bps";
import {
  assertCatalogWriteAmountWithinBand,
} from "@/lib/kernel/pricing/catalog-band";
import {
  PRICE_DECISION_REASON_CODES,
  type PriceDecisionReasonCode,
} from "@/lib/kernel/pricing/price-decision-codes";
import type { PriceCatalogEntrySnapshot } from "@/lib/kernel/pricing/catalog";
import { CATALOG_WRITE_PATH, type SealedCatalogEntry } from "@/lib/kernel/admin/types";

export { CATALOG_WRITE_PATH };

export const CATALOG_PATCH_UNAUTHORIZED = "Oturum gerekli.";
export const CATALOG_PATCH_FORBIDDEN = SUPER_ADMIN_FORBIDDEN;
export const CATALOG_PATCH_INVALID_BODY = "Katalog güncelleme gövdesi geçersiz.";
export const CATALOG_PATCH_NOT_FOUND = "Katalog satırı bulunamadı.";
export const CATALOG_PATCH_REASON_REQUIRED =
  "Fiyat güncellemesi gerekçe kodu ve açıklama ister. Sessiz zam yok.";

export type CatalogWriteStore = {
  findById(id: string): Promise<SealedCatalogEntry | null>;
  findByModuleUnit(moduleKey: string, unitKey: string): Promise<SealedCatalogEntry | null>;
  updateAmount(input: {
    id: string;
    amountMinor: number;
    updatedBy: string;
    reasonCode: PriceDecisionReasonCode;
    reason: string;
    previousAmountMinor: number;
    moduleKey: string;
    unitKey: string;
    unitType: SealedCatalogEntry["unitType"];
    currencyCode: SealedCatalogEntry["currencyCode"];
  }): Promise<SealedCatalogEntry>;
  openAmount(input: {
    id: string;
    moduleKey: string;
    unitKey: string;
    unitType: SealedCatalogEntry["unitType"];
    amountMinor: number;
    currencyCode: SealedCatalogEntry["currencyCode"];
    minMinor: number;
    maxMinor: number;
    description: string;
    updatedBy: string;
    reasonCode: PriceDecisionReasonCode;
    reason: string;
  }): Promise<SealedCatalogEntry>;
};

/**
 * Satırı olmayan açılabilir birimler. Tutar istekten gelir; kod fiyat basmaz.
 * Satır yazılana kadar tahsilat açılmaz.
 */
export const CATALOG_OPENABLE_UNITS = [
  {
    moduleKey: "academy",
    unitKey: "course:01_office_ai_ileri",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description: "OFF-201 satın alma kilidi. Tutar Super Admin satırındadır.",
  },
  {
    moduleKey: "commerce",
    unitKey: "monthly",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description: "Eski Yetkin Commerce aylık satırı. Yeni tahsilat starter/growth/scale okur.",
  },
  {
    moduleKey: "commerce",
    unitKey: "starter",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description:
      "E-ticaret Başlangıç aylık lisans. Satır açıkken vitrin ve PayTR bu tutarı çeker. Satır yoksa vitrin hazırlanıyor basar.",
  },
  {
    moduleKey: "commerce",
    unitKey: "growth",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description:
      "E-ticaret Büyüme aylık lisans. Satır açıkken vitrin ve PayTR bu tutarı çeker. Satır yoksa vitrin hazırlanıyor basar.",
  },
  {
    moduleKey: "commerce",
    unitKey: "scale",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description:
      "E-ticaret Kurumsal aylık lisans. Satır açıkken vitrin ve PayTR bu tutarı çeker. Satır yoksa vitrin hazırlanıyor basar.",
  },
  {
    moduleKey: "tezgah",
    unitKey: "pro",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description: "Tezgâh Pro aylık abonelik. Tutar Super Admin satırındadır. Satır yoksa ücretli yol kapalıdır.",
  },
  {
    moduleKey: "tezgah",
    unitKey: "credit-pack",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 10,
    maxMinor: 50_000_000,
    description: "Tezgâh 10 üretim kredisi. Tutar 10'a bölünemezse kredi yazılmaz. Satır yoksa ücretli yol kapalıdır.",
  },
  {
    moduleKey: "tezgah",
    unitKey: "grant-dossier",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description: "Tam hibe proje dosyası. Tutar Super Admin satırındadır. Satır yoksa dosya üretilmez.",
  },
  {
    moduleKey: "tezgah",
    unitKey: "hosted-basit",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description:
      "Basit Yayın, 30 günlük: yetkin.ai/v/adres + ayda 5 sohbet revizyonu. Tutar Super Admin satırındadır. Satır yoksa yayın aboneliği satılmaz.",
  },
  {
    moduleKey: "tezgah",
    unitKey: "hosted-standart",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description:
      "Standart Yayın, 30 günlük: yetkin.ai/v/adres + özel alan adı + ayda 15 sohbet revizyonu. Tutar Super Admin satırındadır. Satır yoksa satılmaz.",
  },
  {
    moduleKey: "tezgah",
    unitKey: "hosted-kurumsal",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description:
      "Kurumsal Yayın, 30 günlük: yetkin.ai/v/adres + özel alan adı + SEO/Schema + ayda 40 sohbet revizyonu. Tutar Super Admin satırındadır. Satır yoksa satılmaz.",
  },
  {
    moduleKey: "hibe",
    unitKey: "dossier",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description: "YetkinHibe dosya satırı. Tutar Super Admin satırındadır. Satır yoksa tutar uydurulmaz.",
  },
  {
    moduleKey: "hibe",
    unitKey: "agency",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description: "YetkinHibe ajans satırı. Tutar Super Admin satırındadır. Satır yoksa tutar uydurulmaz.",
  },
  {
    moduleKey: "academy",
    unitKey: "team-seat",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description: "KOBİ ekip rozeti koltuk paketi. Tutar Super Admin satırındadır.",
  },
  {
    moduleKey: "commerce",
    unitKey: "agency",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description: "E-ticaret ajans paketi, 10 mağaza koltuğu. Tutar Super Admin satırındadır.",
  },
  // Faz 3 / §4.3 — `career/yetkincv-exam` GERİ EKLENDİ.
  //
  // B-01'de bu satır çıkarılmıştı: katalog açılabiliyordu ama hiçbir ödeme rotası
  // onu tüketmiyordu (sessiz yalan). Sıra artık doğru:
  //   1. `POST /api/career/yetkincv/purchase` yazıldı (katalog tutarı + PayTR + rıza),
  //   2. CLEARED → `fulfillYetkinCvPublication` → `sealedPublication = true`,
  //   3. bu satır geri eklendi,
  //   4. vitrin kartı katalogdan tutar okur (sınav ücretsiz, yayın tek seferlik).
  // Ürün sözleşmesi: sınav/puan/SWOT/plan ücretsiz; para yalnız yayını açar.
  {
    moduleKey: "career",
    unitKey: "yetkincv-exam",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description:
      "YetkinCV kamuya açık yayın mührü (tek seferlik). Sınav, puan, SWOT ve 30/60/90 ücretsizdir; bu satır yalnız kamuya açık kart + uzman dizini görünürlüğünü açar. Satın alma tek başına puan basmaz.",
  },
  {
    moduleKey: "kurumsal",
    unitKey: "job-screening-pack",
    unitType: "MINOR" as const,
    currencyCode: SETTLEMENT_CURRENCY,
    minMinor: 1,
    maxMinor: 50_000_000,
    description:
      "Kurumsal İlan ve Otomatik Aday Eleme Paketi. Tutar Super Admin satırındadır. Satın alma tek başına aday puanı basmaz.",
  },
] as const;

export function catalogOpenableUnit(moduleKey: string, unitKey: string) {
  return (
    CATALOG_OPENABLE_UNITS.find((row) => row.moduleKey === moduleKey && row.unitKey === unitKey) ??
    null
  );
}

export type CatalogPatchCommand = {
  actorUserId: string;
  actorEmail?: string | null;
  actorEmailConfirmedAt?: string | null;
  id?: string;
  moduleKey?: string;
  unitKey?: string;
  amountMinor: number;
  reasonCode: PriceDecisionReasonCode;
  reason: string;
};

export const catalogPatchBodySchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    moduleKey: z.string().trim().min(1).optional(),
    unitKey: z.string().trim().min(1).optional(),
    amountMinor: z.number(),
    reasonCode: z.enum(PRICE_DECISION_REASON_CODES),
    reason: z.string().trim().min(8).max(500),
  })
  .strict()
  .refine((row) => Boolean(row.id) || Boolean(row.moduleKey && row.unitKey), {
    message: CATALOG_PATCH_INVALID_BODY,
  });

function toCatalogSnapshot(entry: SealedCatalogEntry): PriceCatalogEntrySnapshot {
  return {
    id: entry.id,
    moduleKey: entry.moduleKey,
    unitKey: entry.unitKey,
    unitType: entry.unitType,
    amountMinor: entry.amountMinor,
    currencyCode: entry.currencyCode,
    isActive: entry.isActive,
    minMinor: entry.minMinor,
    maxMinor: entry.maxMinor,
  };
}

function sealCatalogAmount(entry: SealedCatalogEntry, raw: number): number {
  try {
    const amountMinor = toAmountMinor(raw);
    if (entry.unitType === "BPS") {
      return assertHoldBps(amountMinor);
    }
    return assertCatalogWriteAmountWithinBand(amountMinor, toCatalogSnapshot(entry));
  } catch (error) {
    if (error instanceof BadRequestError) {
      throw error;
    }
    throw new BadRequestError(
      error instanceof Error ? error.message : CATALOG_PATCH_INVALID_BODY,
    );
  }
}

export async function patchCatalogAmount(
  store: CatalogWriteStore,
  command: CatalogPatchCommand,
): Promise<SealedCatalogEntry> {
  assertSuperAdminActor({
    id: command.actorUserId,
    email: command.actorEmail,
    emailConfirmedAt: command.actorEmailConfirmedAt,
  });

  const entry = command.id
    ? await store.findById(command.id)
    : command.moduleKey && command.unitKey
      ? await store.findByModuleUnit(command.moduleKey, command.unitKey)
      : null;

  if (!entry) {
    const openable =
      !command.id && command.moduleKey && command.unitKey
        ? catalogOpenableUnit(command.moduleKey, command.unitKey)
        : null;
    if (!openable) {
      throw new NotFoundError(CATALOG_PATCH_NOT_FOUND);
    }
    const draft: SealedCatalogEntry = {
      id: "pending",
      moduleKey: openable.moduleKey,
      unitKey: openable.unitKey,
      unitType: openable.unitType,
      amountMinor: toAmountMinor(0),
      currencyCode: openable.currencyCode,
      isActive: true,
      minMinor: toAmountMinor(openable.minMinor),
      maxMinor: toAmountMinor(openable.maxMinor),
      description: openable.description,
      updatedBy: null,
      updatedAt: new Date(0),
    };
    const amountMinor = sealCatalogAmount(draft, command.amountMinor);
    return store.openAmount({
      id: `pce_${openable.unitKey.replace(/[^a-z0-9]+/giu, "_")}`,
      moduleKey: openable.moduleKey,
      unitKey: openable.unitKey,
      unitType: openable.unitType,
      amountMinor,
      currencyCode: openable.currencyCode,
      minMinor: openable.minMinor,
      maxMinor: openable.maxMinor,
      description: openable.description,
      updatedBy: command.actorUserId,
      reasonCode: command.reasonCode,
      reason: command.reason,
    });
  }

  const amountMinor = sealCatalogAmount(entry, command.amountMinor);
  return store.updateAmount({
    id: entry.id,
    amountMinor,
    updatedBy: command.actorUserId,
    reasonCode: command.reasonCode,
    reason: command.reason,
    previousAmountMinor: entry.amountMinor,
    moduleKey: entry.moduleKey,
    unitKey: entry.unitKey,
    unitType: entry.unitType,
    currencyCode: entry.currencyCode,
  });
}

export async function runCatalogPatch(input: {
  session: SessionUser | null;
  body: unknown;
  getStore: () => CatalogWriteStore;
}) {
  try {
    if (!input.session) {
      throw new AuthRequiredError(CATALOG_PATCH_UNAUTHORIZED);
    }
    assertSuperAdminActor(input.session);
    const parsed = catalogPatchBodySchema.safeParse(input.body);
    if (!parsed.success) {
      const reasonIssue = parsed.error.issues.some(
        (issue) => issue.path[0] === "reasonCode" || issue.path[0] === "reason",
      );
      return jsonFail(
        reasonIssue ? CATALOG_PATCH_REASON_REQUIRED : CATALOG_PATCH_INVALID_BODY,
        400,
      );
    }
    const entry = await patchCatalogAmount(input.getStore(), {
      actorUserId: input.session.id,
      actorEmail: input.session.email,
      actorEmailConfirmedAt: input.session.emailConfirmedAt,
      id: parsed.data.id,
      moduleKey: parsed.data.moduleKey,
      unitKey: parsed.data.unitKey,
      amountMinor: parsed.data.amountMinor,
      reasonCode: parsed.data.reasonCode,
      reason: parsed.data.reason,
    });
    return jsonOk({
      entry: {
        id: entry.id,
        moduleKey: entry.moduleKey,
        unitKey: entry.unitKey,
        unitType: entry.unitType,
        amountMinor: entry.amountMinor,
        currencyCode: entry.currencyCode,
        isActive: entry.isActive,
        minMinor: entry.minMinor,
        maxMinor: entry.maxMinor,
        description: entry.description,
        updatedBy: entry.updatedBy,
        updatedAt: entry.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return jsonFromUnknown(error);
  }
}
