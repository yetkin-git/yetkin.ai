import "server-only";

/**
 * Tezgâh Pro / tekil kredi okuma ve rezerv. Ürün muafiyeti (`hasTezgahAdminBypass`)
 * bu dosyada değil; `consumeTezgahQuota` / `consumeTezgahPaidOnlySlot` erişim katmanındadır
 * — Pro satırı veya kredi bakiyesi uydurulmaz.
 */

import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import {
  classifyExistingPaidCommand,
  type PaidCommandRecord,
  type PaidCommandScope,
} from "@/lib/kernel/ai/paid-command";
import { getPrisma } from "@/lib/kernel/db";
import { appendLedgerEntry } from "@/lib/kernel/ledger/engine";
import { bindLedgerStore } from "@/lib/kernel/ledger/prisma-store";
import { toAmountMinor, toPositiveAmountMinor } from "@/lib/kernel/money/amount-minor";
import { SETTLEMENT_CURRENCY } from "@/lib/kernel/money/currency";
import { isInsufficientBalanceError } from "@/lib/kernel/money/insufficient-balance";
import { createPrismaPriceCatalogStore } from "@/lib/kernel/pricing/prisma-catalog-store";
import { classifyPaymentOrderPurpose, PAYMENT_ORDER_PURPOSE } from "@/lib/kernel/payments/order-purpose";
import { TEZGAH_CREDIT_PACK_SIZE } from "@/lib/tezgah/catalog";

export const TEZGAH_PRO_MODULE = "tezgah" as const;
export const TEZGAH_PRO_UNIT = "pro" as const;
export const TEZGAH_CREDIT_UNIT = "credit-pack" as const;
export const TEZGAH_GRANT_UNIT = "grant-dossier" as const;
export const TEZGAH_GENERATE_SCOPE = "tezgah.generate" satisfies PaidCommandScope;
export const TEZGAH_GRANT_SCOPE = "tezgah.grant-dossier" satisfies PaidCommandScope;
export const TEZGAH_PRO_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * B5 — Tezgâh Pro ürün dönemi etiketi.
 *
 * Ürün 30 günlük **tek seferlik** erişim paketidir; otomatik yenileme yoktur
 * (`lib/copy/legal-launch.ts` → `LEGAL_TEZGAH_PRO_ACCESS_BODY`). Vitrin, JSON-LD
 * ve PayTR sepet adı bu sabiti okur; "aylık abonelik / AY" ifadesi hiçbir yüzeyde
 * kalmaz.
 */
export const TEZGAH_PRO_PERIOD_LABEL = "30 Günlük Erişim Paketi" as const;

export const TEZGAH_PRO_ORDER_PURPOSE = "tezgah-license:pro" as const;
export const TEZGAH_CREDIT_ORDER_PURPOSE = "tezgah-credit:pack" as const;
/** Kart CREDIT'inin ürün tüketimi. Aktivasyonla aynı merchantOid bir kez düşer. */
export const TEZGAH_PRO_DEBIT_PURPOSE = "tezgah-license" as const;

export function tezgahProDebitIdempotencyKey(merchantOid: string): string {
  return `${TEZGAH_PRO_DEBIT_PURPOSE}:${merchantOid}`;
}
export const TEZGAH_GENERATE_DEBIT_PURPOSE = "tezgah-generate" as const;
export const TEZGAH_GRANT_DEBIT_PURPOSE = "tezgah-grant-dossier" as const;

export type TezgahCreditHold = {
  commandKey: string;
  unitMinor: number;
  replay: boolean;
};

type EntitlementReaders = {
  proActive(userId: string, now: Date): Promise<boolean>;
  /**
   * Aktif 30 günlük pencerenin başlangıcı. `expiresAt − 30 gün`.
   * Paket yoksa `null`. Kota satırı bu tarihe bağlanır; takvim ayına değil.
   */
  proWindowStart(userId: string, now: Date): Promise<Date | null>;
  credits(userId: string): Promise<{ remaining: number; unitMinor: number } | null>;
  catalogAmount(moduleKey: string, unitKey: string): Promise<number | null>;
};

type CatalogAmountReader = EntitlementReaders["catalogAmount"];

function testRuntime(): boolean {
  return process.env.NODE_ENV === "test" || process.env.VITEST === "true";
}

async function liveCatalogAmount(moduleKey: string, unitKey: string): Promise<number | null> {
  if (testRuntime() || !process.env.DATABASE_URL?.trim()) {
    return null;
  }
  try {
    const entry = await createPrismaPriceCatalogStore().findActiveEntry(moduleKey, unitKey);
    if (!entry || entry.unitType !== "MINOR" || entry.currencyCode !== "TRY" || entry.amountMinor <= 0) {
      return null;
    }
    return entry.amountMinor;
  } catch {
    return null;
  }
}

const liveReaders: EntitlementReaders = {
  async proActive(userId, now) {
    if (testRuntime() || !process.env.DATABASE_URL?.trim()) {
      return false;
    }
    try {
      const row = await getPrisma().tezgahSubscription.findUnique({ where: { userId } });
      return row?.status === "ACTIVE" && row.expiresAt != null && row.expiresAt.getTime() > now.getTime();
    } catch {
      return false;
    }
  },
  async proWindowStart(userId, now) {
    if (testRuntime() || !process.env.DATABASE_URL?.trim()) {
      return null;
    }
    try {
      const row = await getPrisma().tezgahSubscription.findUnique({ where: { userId } });
      if (row?.status !== "ACTIVE" || row.expiresAt == null || row.expiresAt.getTime() <= now.getTime()) {
        return null;
      }
      return new Date(row.expiresAt.getTime() - TEZGAH_PRO_PERIOD_MS);
    } catch {
      return null;
    }
  },
  async credits(userId) {
    if (testRuntime() || !process.env.DATABASE_URL?.trim()) {
      return null;
    }
    try {
      const row = await getPrisma().tezgahCreditBalance.findUnique({ where: { userId } });
      if (!row || row.remaining <= 0 || row.unitMinor <= 0) {
        return null;
      }
      return { remaining: row.remaining, unitMinor: row.unitMinor };
    } catch {
      return null;
    }
  },
  catalogAmount: liveCatalogAmount,
};

let readers: EntitlementReaders = liveReaders;

export function setTezgahEntitlementReadersForTests(next: Partial<EntitlementReaders> | null): void {
  readers = next ? { ...liveReaders, ...next } : liveReaders;
}

export function resetTezgahEntitlementReadersForTests(): void {
  readers = liveReaders;
}

/** Paket tutarı 10 eşit üretime bölünemezse ücretli kredi kapalıdır. */
export function perCreditMinor(packAmountMinor: number): number | null {
  if (!Number.isInteger(packAmountMinor) || packAmountMinor < TEZGAH_CREDIT_PACK_SIZE) {
    return null;
  }
  if (packAmountMinor % TEZGAH_CREDIT_PACK_SIZE !== 0) {
    return null;
  }
  return packAmountMinor / TEZGAH_CREDIT_PACK_SIZE;
}

export function tezgahRequestHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export async function readTezgahProActive(userId: string, now = new Date()): Promise<boolean> {
  return readers.proActive(userId, now);
}

/** Satın alma anı. Kota periyodu bu tarihin İstanbul günüdür; takvim ayı değildir. */
export async function readTezgahProWindowStart(userId: string, now = new Date()): Promise<Date | null> {
  return readers.proWindowStart(userId, now);
}

export async function readTezgahCreditRemaining(
  userId: string,
): Promise<{ remaining: number; unitMinor: number } | null> {
  return readers.credits(userId);
}

export async function readTezgahPackAmount(
  catalogAmount: CatalogAmountReader = readers.catalogAmount,
): Promise<number | null> {
  const amount = await catalogAmount(TEZGAH_PRO_MODULE, TEZGAH_CREDIT_UNIT);
  if (amount == null || perCreditMinor(amount) == null) {
    return null;
  }
  return amount;
}

/**
 * Tek fiyat okuma kapısı. `unitKey` iki biçim kabul eder:
 * - `"pro"`, `"credit-pack"` → `tezgah` modülü.
 * - `"hibe/agency"`, `"hibe/dossier"` → ilk parça modül, kalanı birim.
 *
 * `hibe/dossier` satırı yoksa eski `tezgah/grant-dossier` satırına düşer (geriye dönük uyum).
 * Böylece vitrin, kokpit ve checkout **tek** kaynaktan beslenir (Ş6 / B-09).
 */
export async function readTezgahCatalogAmount(
  unitKey: string,
  catalogAmount: CatalogAmountReader = readers.catalogAmount,
): Promise<number | null> {
  const slash = unitKey.indexOf("/");
  if (slash <= 0) {
    return catalogAmount(TEZGAH_PRO_MODULE, unitKey);
  }
  const moduleKey = unitKey.slice(0, slash);
  const unit = unitKey.slice(slash + 1);
  const live = await catalogAmount(moduleKey, unit);
  if (live != null) {
    return live;
  }
  if (moduleKey === HIBE_DOSSIER_PRIMARY_MODULE && unit === HIBE_DOSSIER_PRIMARY_UNIT) {
    return catalogAmount(TEZGAH_PRO_MODULE, TEZGAH_GRANT_UNIT);
  }
  return null;
}

/** Hibe ürün fiyatı — tek kaynak (Ş6 / B6). Satır yoksa `null`; tutar uydurulmaz. */
export async function readHibeCatalogAmount(
  unit: "dossier" | "agency",
  catalogAmount: CatalogAmountReader = readers.catalogAmount,
): Promise<number | null> {
  return readTezgahCatalogAmount(`hibe/${unit}`, catalogAmount);
}

/**
 * Hibe dosyası vitrin/kasa ortak çözücüsü (B6).
 *
 * Vitrin `tezgah/grant-dossier` okurken kasa `hibe/dossier` okuyordu; operasyon
 * yalnız ikincisini açarsa vitrin "Hazırlanıyor" derken kasa tahsil ediyordu.
 * Artık **iki yüzey de** bu fonksiyonu çağırır: birincil `hibe/dossier`, yedek
 * `tezgah/grant-dossier`.
 */
export async function resolveHibeDossierPrice(
  catalogAmount: CatalogAmountReader = readers.catalogAmount,
): Promise<{ amountMinor: number; sourceKey: string } | null> {
  const primary = await catalogAmount(HIBE_DOSSIER_PRIMARY_MODULE, HIBE_DOSSIER_PRIMARY_UNIT);
  if (primary != null) {
    return { amountMinor: primary, sourceKey: HIBE_DOSSIER_CATALOG_KEYS.primary };
  }
  const fallback = await catalogAmount(TEZGAH_PRO_MODULE, TEZGAH_GRANT_UNIT);
  if (fallback != null) {
    return { amountMinor: fallback, sourceKey: HIBE_DOSSIER_CATALOG_KEYS.fallback };
  }
  return null;
}

/**
 * Hibe proje dosyasının **tek katalog birimi** (B6).
 *
 * `hibe/dossier` birincil satırdır; yoksa eski `tezgah/grant-dossier` satırına
 * düşer. Vitrin, kasa, kokpit ve sipariş doğrulaması hep bu fonksiyonu okur —
 * böylece "vitrin Hazırlanıyor derken kasa tahsil eder" durumu oluşamaz.
 */
export const HIBE_DOSSIER_PRIMARY_MODULE = "hibe" as const;
export const HIBE_DOSSIER_PRIMARY_UNIT = "dossier" as const;

/** Operatörün açması gereken satır. Yayın kontrol listesi bunu basar. */
export const HIBE_DOSSIER_CATALOG_KEYS = {
  primary: `${HIBE_DOSSIER_PRIMARY_MODULE}/${HIBE_DOSSIER_PRIMARY_UNIT}`,
  fallback: `${TEZGAH_PRO_MODULE}/${TEZGAH_GRANT_UNIT}`,
} as const;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

function toPaidRecord(row: {
  id: string;
  userId: string;
  scope: string;
  commandKey: string;
  requestHash: string;
  status: string;
  estimatedMinor: number;
  currencyCode: string;
  providerJson: string | null;
  resultId: string | null;
  createdAt: Date;
  updatedAt: Date;
  settledAt: Date | null;
}): PaidCommandRecord {
  return {
    id: row.id,
    userId: row.userId,
    scope: row.scope as PaidCommandScope,
    commandKey: row.commandKey,
    requestHash: row.requestHash,
    status: row.status as PaidCommandRecord["status"],
    estimatedMinor: toAmountMinor(row.estimatedMinor),
    currencyCode: "TRY",
    providerJson: row.providerJson,
    resultId: row.resultId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    settledAt: row.settledAt,
  };
}

export async function beginTezgahCreditHold(input: {
  userId: string;
  commandKey: string;
  requestHash: string;
  unitMinor: number;
  now: Date;
}): Promise<{ ok: true; hold: TezgahCreditHold } | { ok: false; error: string; status: 400 | 402 | 429 }> {
  if (testRuntime()) {
    return { ok: false, error: "Ücretli hat test sürecinde kapalı.", status: 429 };
  }
  const prisma = getPrisma();
  const scope = TEZGAH_GENERATE_SCOPE;
  const where = {
    userId_scope_commandKey: {
      userId: input.userId,
      scope,
      commandKey: input.commandKey,
    },
  };
  type ReservationRow = NonNullable<Awaited<ReturnType<typeof prisma.paidCommandReservation.findUnique>>>;
  let existing: ReservationRow | null = null;
  let created = false;
  let noCredit = false;
  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const current = await tx.paidCommandReservation.findUnique({ where });
      if (current && current.requestHash === input.requestHash && current.status !== "FAILED") {
        return { kind: "existing" as const, existing: current };
      }
      if (current && current.requestHash !== input.requestHash) {
        return { kind: "existing" as const, existing: current };
      }
      const decremented = await tx.tezgahCreditBalance.updateMany({
        where: { userId: input.userId, remaining: { gt: 0 }, unitMinor: input.unitMinor },
        data: { remaining: { decrement: 1 } },
      });
      if (decremented.count !== 1) {
        return { kind: "no-credit" as const };
      }
      if (current) {
        const reopened = await tx.paidCommandReservation.updateMany({
          where: {
            userId: input.userId,
            scope,
            commandKey: input.commandKey,
            status: "FAILED",
          },
          data: { status: "RESERVED", updatedAt: input.now, settledAt: null },
        });
        if (reopened.count !== 1) {
          throw new Error("Üretim rezervi yeniden açılamadı.");
        }
      } else {
        await tx.paidCommandReservation.create({
          data: {
            userId: input.userId,
            scope,
            commandKey: input.commandKey,
            requestHash: input.requestHash,
            status: "RESERVED",
            estimatedMinor: input.unitMinor,
            currencyCode: SETTLEMENT_CURRENCY,
            createdAt: input.now,
            updatedAt: input.now,
          },
        });
      }
      return { kind: "created" as const };
    });
    created = outcome.kind === "created";
    noCredit = outcome.kind === "no-credit";
    if (outcome.kind === "existing") {
      existing = outcome.existing;
    }
  } catch (error) {
    if (!isUniqueViolation(error)) {
      return { ok: false, error: "Üretim rezervi yazılamadı.", status: 429 };
    }
    existing = await prisma.paidCommandReservation.findUnique({ where });
  }
  if (noCredit) {
    return { ok: false, error: "Üretim kredisi kalmadı.", status: 402 };
  }
  if (created) {
    return {
      ok: true,
      hold: { commandKey: input.commandKey, unitMinor: input.unitMinor, replay: false },
    };
  }
  if (!existing) {
    return { ok: false, error: "Üretim rezervi kilitlenemedi.", status: 429 };
  }
  const classified = classifyExistingPaidCommand(toPaidRecord(existing), input.requestHash);
  if (classified.kind === "conflict") {
    return { ok: false, error: "Bu Idempotency-Key başka bir üretimde.", status: 400 };
  }
  return {
    ok: true,
    hold: {
      commandKey: input.commandKey,
      unitMinor: existing.estimatedMinor,
      replay: classified.kind === "replay",
    },
  };
}
/**
 * Başarısız üretimde kredi hold'unu serbest bırakır.
 * Rezerv `FAILED` olur ve düşülen kredi aynı transaction içinde iade edilir.
 */
export async function releaseTezgahCredit(input: {
  userId: string;
  hold: TezgahCreditHold;
  now?: Date;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.hold.replay) {
    return { ok: true };
  }
  if (testRuntime()) {
    return { ok: true };
  }
  const now = input.now ?? new Date();
  const prisma = getPrisma();
  try {
    await prisma.$transaction(async (tx) => {
      const released = await tx.paidCommandReservation.updateMany({
        where: {
          userId: input.userId,
          scope: TEZGAH_GENERATE_SCOPE,
          commandKey: input.hold.commandKey,
          status: { in: ["RESERVED", "PROVIDER_DONE"] },
        },
        data: { status: "FAILED", updatedAt: now },
      });
      if (released.count !== 1) {
        return;
      }
      const restored = await tx.tezgahCreditBalance.updateMany({
        where: { userId: input.userId, unitMinor: input.hold.unitMinor },
        data: { remaining: { increment: 1 } },
      });
      if (restored.count !== 1) {
        throw new Error("Üretim kredisi iade satırı bulunamadı.");
      }
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "Üretim rezervi serbest bırakılamadı." };
  }
}
export async function commitTezgahCredit(input: {
  userId: string;
  hold: TezgahCreditHold;
  now?: Date;
}): Promise<{ ok: true } | { ok: false; error: string; status: 402 }> {
  if (input.hold.replay) {
    return { ok: true };
  }
  const prisma = getPrisma();
  const now = input.now ?? new Date();
  const scope = TEZGAH_GENERATE_SCOPE;
  const where = {
    userId_scope_commandKey: {
      userId: input.userId,
      scope,
      commandKey: input.hold.commandKey,
    },
  };
  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const current = await tx.paidCommandReservation.findUnique({ where });
      if (!current || current.userId !== input.userId) {
        return "missing" as const;
      }
      if (current.status === "SETTLED") {
        return "settled" as const;
      }
      if (current.status !== "RESERVED" && current.status !== "PROVIDER_DONE") {
        return "closed" as const;
      }
      const claimed = await tx.paidCommandReservation.updateMany({
        where: {
          userId: input.userId,
          scope,
          commandKey: input.hold.commandKey,
          status: { in: ["RESERVED", "PROVIDER_DONE"] },
        },
        data: { status: "SETTLED", settledAt: now, updatedAt: now },
      });
      if (claimed.count !== 1) {
        const after = await tx.paidCommandReservation.findUnique({ where });
        return after?.status === "SETTLED" ? ("settled" as const) : ("closed" as const);
      }
      await appendLedgerEntry(bindLedgerStore(tx), {
        userId: input.userId,
        currencyCode: "TRY",
        amountMinor: toPositiveAmountMinor(input.hold.unitMinor),
        direction: "DEBIT",
        label: "Tezgâh üretim kredisi",
        purpose: TEZGAH_GENERATE_DEBIT_PURPOSE,
        idempotencyKey: `${TEZGAH_GENERATE_DEBIT_PURPOSE}:${input.userId}:${input.hold.commandKey}`,
      });
      return "settled" as const;
    });
    if (outcome === "missing") {
      return { ok: false, error: "Üretim rezervi bulunamadı.", status: 402 };
    }
    if (outcome === "closed") {
      return { ok: false, error: "Üretim rezervi kapandı.", status: 402 };
    }
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (isInsufficientBalanceError(message)) {
      await releaseTezgahCredit({ userId: input.userId, hold: input.hold, now });
      return { ok: false, error: "Cüzdan bakiyesi bu üretim için yetmiyor.", status: 402 };
    }
    throw error;
  }
}

export function tezgahProExpiry(current: Date | null, now: Date): Date {
  const base = current && current.getTime() > now.getTime() ? current : now;
  return new Date(base.getTime() + TEZGAH_PRO_PERIOD_MS);
}

function readOidList(raw: string): string[] {
  if (!raw.trim()) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

/** Caller holds the TRY wallet lock, including for different orders of the same user. */
export async function fulfillTezgahProInTransaction(
  tx: Prisma.TransactionClient,
  input: { userId: string; merchantOid: string; amountMinor: number; now: Date },
): Promise<{ applied: boolean; reason: "already_settled" | "extended" }> {
  const { userId, merchantOid, amountMinor, now } = input;
  const ledger = bindLedgerStore(tx);
  const existing = await tx.tezgahSubscription.findUnique({ where: { userId } });
  const applied = readOidList(existing?.appliedMerchantOids ?? "");
  const idempotencyKey = tezgahProDebitIdempotencyKey(merchantOid);
  const debit = await ledger.findByIdempotencyKey(idempotencyKey);
  if (debit && (
    debit.userId !== userId || debit.direction !== "DEBIT" || debit.currencyCode !== "TRY" ||
    debit.amountMinor !== amountMinor || debit.purpose !== TEZGAH_PRO_DEBIT_PURPOSE
  )) {
    throw new Error("Tezgâh Pro defter kaydı siparişle eşleşmiyor.");
  }
  if (!debit) {
    await appendLedgerEntry(ledger, {
      userId,
      currencyCode: "TRY",
      amountMinor: toPositiveAmountMinor(amountMinor),
      direction: "DEBIT",
      label: "Tezgâh Pro",
      purpose: TEZGAH_PRO_DEBIT_PURPOSE,
      idempotencyKey,
    });
  }
  if (applied.includes(merchantOid)) {
    return { applied: false, reason: "already_settled" };
  }
  const expiresAt = tezgahProExpiry(existing?.status === "ACTIVE" ? existing.expiresAt : null, now);
  await tx.tezgahSubscription.upsert({
    where: { userId },
    create: {
      userId,
      status: "ACTIVE",
      listPriceMinor: amountMinor,
      expiresAt,
      appliedMerchantOids: JSON.stringify([merchantOid]),
      createdAt: now,
      updatedAt: now,
    },
    update: {
      status: "ACTIVE",
      listPriceMinor: amountMinor,
      expiresAt,
      appliedMerchantOids: JSON.stringify([...applied, merchantOid]),
      updatedAt: now,
    },
  });
  return { applied: true, reason: "extended" };
}

export async function fulfillTezgahOrder(input: {
  userId: string;
  merchantOid: string;
  purpose: string;
  amountMinor: number;
  currencyCode: string;
  status: string;
  now?: Date;
}): Promise<{ applied: boolean; reason: string }> {
  if (input.status !== "CLEARED" || input.currencyCode !== "TRY") {
    return { applied: false, reason: "not_cleared" };
  }
  const now = input.now ?? new Date();
  if (
    input.purpose === TEZGAH_PRO_ORDER_PURPOSE ||
    classifyPaymentOrderPurpose(input.purpose) === PAYMENT_ORDER_PURPOSE.TEZGAH_PRO
  ) {
    // CLEARED sipariş tutarı clearing'de HMAC + katalog anı ile kilitlenmiştir.
    // Teslim anında güncel katalog satırı farklıysa Pro penceresi atlanmaz.
    try {
      return await getPrisma().$transaction(async (tx) => {
        await bindLedgerStore(tx).lockWallet(input.userId, "TRY");
        return fulfillTezgahProInTransaction(tx, { ...input, now });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (isInsufficientBalanceError(message)) {
        return { applied: false, reason: "balance" };
      }
      throw error;
    }
  }
  if (
    input.purpose === PAYMENT_ORDER_PURPOSE.GRANT_DOSSIER ||
    classifyPaymentOrderPurpose(input.purpose) === PAYMENT_ORDER_PURPOSE.GRANT_DOSSIER
  ) {
    const catalog = await readTezgahCatalogAmount("hibe/dossier");
    if (catalog == null || catalog !== input.amountMinor) {
      return { applied: false, reason: "catalog" };
    }
    // Dosya bedeli cüzdana yazılmıştır (`clearSuccessfulPaymentOrder` / claim).
    // Dosya üretimi ayrı komuttur: `generatePaidGrantDossier` DEBIT yazar.
    // Burada ikinci bir defter satırı açılmaz; iade kararı teslimata bağlıdır (Ş3).
    return { applied: true, reason: "clearing_credited" };
  }
  if (
    input.purpose === PAYMENT_ORDER_PURPOSE.HIBE_AGENCY ||
    classifyPaymentOrderPurpose(input.purpose) === PAYMENT_ORDER_PURPOSE.HIBE_AGENCY
  ) {
    const catalog = await readTezgahCatalogAmount("hibe/agency");
    if (catalog == null || catalog !== input.amountMinor) {
      return { applied: false, reason: "catalog" };
    }
    const prisma = getPrisma();
    const existing = await prisma.hibeAgencyPackage.findUnique({ where: { userId: input.userId } });
    const applied = readOidList(existing?.appliedMerchantOids ?? "");
    if (applied.includes(input.merchantOid)) {
      return { applied: false, reason: "already_settled" };
    }
    // Ajans hakkı burada açılır. Karşılık DEBIT clearing / claim tx'indedir
    // (`ledgerDeliveredProductDebitLine`); bu fonksiyon ikinci satır yazmaz.
    await prisma.hibeAgencyPackage.upsert({
      where: { userId: input.userId },
      create: {
        userId: input.userId,
        status: "ACTIVE",
        listPriceMinor: input.amountMinor,
        appliedMerchantOids: JSON.stringify([input.merchantOid]),
        activatedAt: now,
        updatedAt: now,
      },
      update: {
        status: "ACTIVE",
        listPriceMinor: input.amountMinor,
        appliedMerchantOids: JSON.stringify([...applied, input.merchantOid]),
        activatedAt: now,
        updatedAt: now,
      },
    });
    return { applied: true, reason: "agency_activated" };
  }
  if (
    input.purpose === TEZGAH_CREDIT_ORDER_PURPOSE ||
    classifyPaymentOrderPurpose(input.purpose) === PAYMENT_ORDER_PURPOSE.TEZGAH_CREDIT
  ) {
    const unit = perCreditMinor(input.amountMinor);
    if (unit == null) {
      return { applied: false, reason: "not_divisible" };
    }
    const prisma = getPrisma();
    const existing = await prisma.tezgahCreditBalance.findUnique({ where: { userId: input.userId } });
    const applied = readOidList(existing?.appliedMerchantOids ?? "");
    if (applied.includes(input.merchantOid)) {
      return { applied: false, reason: "already_settled" };
    }
    if (existing && existing.remaining > 0 && existing.unitMinor !== unit) {
      return { applied: false, reason: "unit_mismatch" };
    }
    await prisma.tezgahCreditBalance.upsert({
      where: { userId: input.userId },
      create: {
        userId: input.userId,
        remaining: TEZGAH_CREDIT_PACK_SIZE,
        unitMinor: unit,
        appliedMerchantOids: JSON.stringify([input.merchantOid]),
        updatedAt: now,
      },
      update: {
        remaining: { increment: TEZGAH_CREDIT_PACK_SIZE },
        unitMinor: unit,
        appliedMerchantOids: JSON.stringify([...applied, input.merchantOid]),
        updatedAt: now,
      },
    });
    return { applied: true, reason: "credited" };
  }
  return { applied: false, reason: "not_tezgah" };
}
