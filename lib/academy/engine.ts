import { randomUUID } from "node:crypto";
import { appendLedgerEntry } from "@/lib/kernel/ledger/engine";
import type { LedgerStore } from "@/lib/kernel/ledger/types";
import {
  toCheckoutConsentEvidence,
  type CheckoutConsentEvidence,
} from "@/lib/kernel/legal/checkout-consent";
import { toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { resolvePlatformTreasuryUserId } from "@/lib/kernel/escrow/engine";
import type { PriceCatalogStore } from "@/lib/kernel/pricing/catalog";
import {
  createCheckoutPriceLock,
  requireOpenCheckoutPriceLock,
} from "@/lib/kernel/pricing/lock-engine";
import type { CheckoutPriceLockStore } from "@/lib/kernel/pricing/lock-store";
import type { CheckoutPriceLockSnapshot } from "@/lib/kernel/pricing/price-lock";
import { academyCourseLevelBySlug, type AcademyCourseLevel } from "@/lib/academy/course-level";
import { isAcademyLicenseActive } from "@/lib/academy/license";
import { ensureAcademyProductionDiskProbe } from "@/lib/academy/production-seal-disk";
import { academyVitrineSeedAmountMinor } from "@/lib/academy/catalog-pricing";
import { academyCourseSaleOpen, isAcademyVitrineShellSkuSlug } from "@/lib/academy/pilot-sku";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { resolveAcademyCourseFromSeed } from "@/lib/academy/published-catalog";
import {
  ACADEMY_RETIRED_COURSE_GONE_MESSAGE,
  isAcademyRetiredStorefrontSlug,
} from "@/lib/academy/retired-storefront";
import { sealAcademyLicenseAmount } from "@/lib/academy/license-price-seal";
import { ACADEMY_MODULE_KEY } from "@/lib/academy/types";
import { GoneError } from "@/lib/kernel/http/errors";
import type {
  AcademyCertificateRecord,
  AcademyCourseRecord,
  AcademyPurchaseRecord,
  AcademyStore,
} from "@/lib/academy/types";

export type AcademyPurchaseWritePorts = {
  ledger: LedgerStore;
  locks: CheckoutPriceLockStore;
  academy: AcademyStore;
};

export type AcademyEnginePorts = {
  ledger: LedgerStore;
  catalog: PriceCatalogStore;
  locks: CheckoutPriceLockStore;
  academy: AcademyStore;
  /**
   * Debit + hazine credit + purchase insert + kilit consume tek atomik birim.
   * Prisma: `$transaction`. Bellek: aynı store (kimlik).
   */
  runPurchaseAtomic?: <T>(work: (tx: AcademyPurchaseWritePorts) => Promise<T>) => Promise<T>;
};

export type LockAcademyCourseCommand = {
  courseId: string;
  userId: string;
  now?: Date;
  /**
   * Tahsilatı CLEARED olmuş siparişin lisans köprüsü (K1).
   * Para alındıktan sonra satış kapısı/yayın yeniden kontrol edilmez;
   * kapı kontrolü ödeme öncesindedir (`academyLicenseOrderPurpose`).
   */
  fromClearedOrder?: boolean;
};

export type PurchaseAcademyCourseCommand = {
  courseId: string;
  userId: string;
  lockId?: string;
  platformUserId?: string;
  now?: Date;
  level?: AcademyCourseLevel;
  /** Ticari kasa rızası — API Zod sonrası basar; bağış/lab yolu boş bırakır. */
  consent?: CheckoutConsentEvidence;
  /** Bkz. `LockAcademyCourseCommand.fromClearedOrder` (K1). */
  fromClearedOrder?: boolean;
};

export type AcademyPurchaseResult = {
  applied: boolean;
  course: AcademyCourseRecord;
  purchase: AcademyPurchaseRecord;
  certificate: AcademyCertificateRecord | null;
  lock: CheckoutPriceLockSnapshot;
};

function academyDebitKey(userId: string, courseId: string, cycle: string): string {
  return cycle === "first"
    ? `academy-purchase-debit:${userId}:${courseId}`
    : `academy-purchase-debit:${userId}:${courseId}:${cycle}`;
}

function academyCreditKey(userId: string, courseId: string, cycle: string): string {
  return cycle === "first"
    ? `academy-purchase-credit:${userId}:${courseId}`
    : `academy-purchase-credit:${userId}:${courseId}:${cycle}`;
}

function assertRequestedLevel(course: AcademyCourseRecord, level: AcademyCourseLevel | undefined): void {
  if (!level) {
    return;
  }
  const sealed = academyCourseLevelBySlug(course.slug);
  if (sealed && sealed !== level) {
    throw new Error("Bu eğitim başka bir seviyede mühürlü.");
  }
}

function fallbackLock(
  purchase: AcademyPurchaseRecord,
  userId: string,
  course: AcademyCourseRecord,
): CheckoutPriceLockSnapshot {
  return {
    id: purchase.priceLockId,
    userId,
    lockKey: `${ACADEMY_MODULE_KEY}:${course.catalogUnitKey}`,
    moduleKey: ACADEMY_MODULE_KEY,
    unitKey: course.catalogUnitKey,
    amountMinor: purchase.amountMinor,
    currencyCode: purchase.currencyCode,
    catalogMinor: purchase.amountMinor,
    expiresAt: purchase.settledAt,
    consumedAt: purchase.settledAt,
  };
}

async function requirePublishedCourse(
  store: AcademyStore,
  courseId: string,
  options: { fromClearedOrder?: boolean } = {},
): Promise<AcademyCourseRecord> {
  const stored = await store.getCourse(courseId);
  if (!stored) {
    if (!resolveAcademyCourseFromSeed(courseId)) {
      throw new Error("Kurs bulunamadı.");
    }
    throw new GoneError(
      "Eğitimin liste fiyatı duruyor. Kayıt satırı henüz yazılmadı; lisans bu satır açılınca tamamlanır.",
    );
  }
  const course = stored;
  // K1: Tahsil edilmiş siparişte kapı/yayın yeniden sorulmaz. Kursun varlığı
  // ve emekli (retired) durumu yine zorunludur; para, var olmayan kursa lisans yazmaz.
  if (options.fromClearedOrder) {
    if (isAcademyRetiredStorefrontSlug(course.slug)) {
      throw new GoneError(ACADEMY_RETIRED_COURSE_GONE_MESSAGE);
    }
    return course;
  }
  if (isAcademyRetiredStorefrontSlug(course.slug) || !course.isPublished) {
    throw new GoneError(
      isAcademyRetiredStorefrontSlug(course.slug)
        ? ACADEMY_RETIRED_COURSE_GONE_MESSAGE
        : "Kurs satışa kapalı.",
    );
  }
  ensureAcademyProductionDiskProbe();
  if (!academyCourseSaleOpen(course.slug)) {
    throw new GoneError("Kurs satışa kapalı.");
  }
  return course;
}

export async function lockAcademyCoursePrice(
  ports: AcademyEnginePorts,
  command: LockAcademyCourseCommand,
): Promise<{ course: AcademyCourseRecord; lock: CheckoutPriceLockSnapshot }> {
  const course = await requirePublishedCourse(ports.academy, command.courseId, {
    fromClearedOrder: command.fromClearedOrder,
  });
  const seedMinor = isAcademyVitrineShellSkuSlug(course.slug)
    ? academyVitrineSeedAmountMinor(course.slug)
    : null;
  const lock = await createCheckoutPriceLock(
    { catalog: ports.catalog, locks: ports.locks },
    {
      userId: command.userId,
      moduleKey: ACADEMY_MODULE_KEY,
      unitKey: course.catalogUnitKey,
      now: command.now,
      ...(seedMinor != null
        ? { seedFallback: { amountMinor: seedMinor, currencyCode: SETTLEMENT_CURRENCY } }
        : {}),
    },
  );
  return { course, lock };
}

async function withAcademyPurchase<T>(
  ports: AcademyEnginePorts,
  work: (tx: AcademyPurchaseWritePorts) => Promise<T>,
): Promise<T> {
  if (ports.runPurchaseAtomic) {
    return ports.runPurchaseAtomic(work);
  }
  return work({ ledger: ports.ledger, locks: ports.locks, academy: ports.academy });
}

export async function purchaseAcademyCourse(
  ports: AcademyEnginePorts,
  command: PurchaseAcademyCourseCommand,
): Promise<AcademyPurchaseResult> {
  const course = await requirePublishedCourse(ports.academy, command.courseId, {
    fromClearedOrder: command.fromClearedOrder,
  });
  assertRequestedLevel(course, command.level);
  const existing = await ports.academy.getPurchaseByUserAndCourse(command.userId, course.id);
  const now = command.now ?? new Date();

  if (existing && isAcademyLicenseActive(existing.settledAt, now)) {
    const certificate = await ports.academy.getCertificateByPurchaseId(existing.id);
    const lock = await ports.locks.findById(existing.priceLockId);
    if (lock && !lock.consumedAt) {
      await ports.locks.markConsumed(lock.id, now);
    }
    return {
      applied: false,
      course,
      purchase: existing,
      certificate,
      lock: lock ?? fallbackLock(existing, command.userId, course),
    };
  }

  const platformUserId = command.platformUserId ?? resolvePlatformTreasuryUserId();
  if (platformUserId === command.userId) {
    throw new Error("Platform hazinesi alıcı ile çakışamaz.");
  }

  const renewing = Boolean(existing);
  const cycle = renewing ? `renew:${existing!.settledAt.toISOString()}` : "first";

  return withAcademyPurchase(ports, async (tx) => {
    const raced = await tx.academy.getPurchaseByUserAndCourse(command.userId, course.id);
    if (raced && isAcademyLicenseActive(raced.settledAt, now)) {
      const certificate = await tx.academy.getCertificateByPurchaseId(raced.id);
      const racedLock = await tx.locks.findById(raced.priceLockId);
      return {
        applied: false,
        course,
        purchase: raced,
        certificate,
        lock: racedLock ?? fallbackLock(raced, command.userId, course),
      };
    }

    const openLock = await requireOpenCheckoutPriceLock(
      { locks: tx.locks },
      {
        userId: command.userId,
        moduleKey: ACADEMY_MODULE_KEY,
        unitKey: course.catalogUnitKey,
        lockId: command.lockId,
        now,
      },
    );
    const debitMinor = toPositiveAmountMinor(openLock.amountMinor);
    const activeEntry = await ports.catalog.findActiveEntry(ACADEMY_MODULE_KEY, course.catalogUnitKey);
    const sealed = sealAcademyLicenseAmount(
      debitMinor,
      activeEntry?.unitType === "MINOR" ? activeEntry.amountMinor : null,
    );
    if (!sealed.ok) {
      throw new Error(sealed.message);
    }
    const chargedMinor = sealed.amountMinor;

    await appendLedgerEntry(tx.ledger, {
      userId: command.userId,
      currencyCode: openLock.currencyCode,
      amountMinor: chargedMinor,
      direction: "DEBIT",
      label: renewing ? "Akademi lisans yenileme" : "Akademi kurs satın alma",
      purpose: "academy-purchase",
      idempotencyKey: academyDebitKey(command.userId, course.id, cycle),
    });

    await appendLedgerEntry(tx.ledger, {
      userId: platformUserId,
      currencyCode: openLock.currencyCode,
      amountMinor: chargedMinor,
      direction: "CREDIT",
      label: renewing ? "Akademi lisans yenileme settlement" : "Akademi kurs settlement",
      purpose: "academy-settlement",
      idempotencyKey: academyCreditKey(command.userId, course.id, cycle),
    });

    const purchase = raced
      ? await tx.academy.updatePurchase(raced.id, {
          settledAt: now,
          amountMinor: chargedMinor,
          priceLockId: openLock.id,
          updatedAt: now,
        })
      : await tx.academy.insertPurchase({
          id: randomUUID(),
          userId: command.userId,
          courseId: course.id,
          priceLockId: openLock.id,
          amountMinor: chargedMinor,
          currencyCode: openLock.currencyCode,
          status: "SETTLED",
          settledAt: now,
          createdAt: now,
          updatedAt: now,
          ...(command.consent ? toCheckoutConsentEvidence(command.consent) : {}),
        });

    await tx.locks.markConsumed(openLock.id, now);

    const certificate = await tx.academy.getCertificateByPurchaseId(purchase.id);
    return { applied: true, course, purchase, certificate, lock: openLock };
  });
}
