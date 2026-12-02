import { describe, expect, it } from "vitest";
import {
  assertLedgerCreditPurpose,
  isLedgerCreditPurpose,
  LEDGER_CREDIT_PURPOSE_REJECTED,
  LEDGER_CREDIT_PURPOSES,
  LEDGER_EXTERNAL_CREDIT_PURPOSE,
} from "@/lib/kernel/ledger/credit-purposes";
import { appendLedgerEntry } from "@/lib/kernel/ledger/engine";
import { toAmountMinor } from "@/lib/kernel/money/amount-minor";
import type { LedgerEntryRecord, LedgerStore, WalletSnapshot } from "@/lib/kernel/ledger/types";
import { clearSuccessfulPaymentOrder, type PaymentOrderSnapshot } from "@/lib/kernel/payments/clearing";
import {
  ledgerCreditLineForOrder,
  ledgerDeliveredProductDebitLine,
} from "@/lib/kernel/payments/order-purpose";
import { createMemoryLedgerStore } from "../helpers/memory-money";
import { createMemoryPaymentOrderStore } from "../helpers/memory-payment-orders";

function createMemoryLedger(initial: WalletSnapshot): LedgerStore {
  let wallet = { ...initial };
  const entries = new Map<string, LedgerEntryRecord>();
  return {
    async lockWallet() {
      return wallet;
    },
    async findByIdempotencyKey(key) {
      return entries.get(key) ?? null;
    },
    async insertEntry(_wallet, command, nextBalance) {
      entries.set(command.idempotencyKey, {
        id: command.idempotencyKey,
        walletId: wallet.id,
        userId: command.userId,
        amountMinor: command.amountMinor,
        currencyCode: command.currencyCode,
        direction: command.direction,
        label: command.label,
        purpose: command.purpose,
        idempotencyKey: command.idempotencyKey,
        createdAt: new Date(),
      });
      wallet = { ...wallet, amountMinor: nextBalance };
    },
  };
}

describe("ledger CREDIT amaç listesi", () => {
  it("dış para yalnız wallet-top-up; donmuş settlement ve sahte amaç reddedilir", () => {
    expect(LEDGER_EXTERNAL_CREDIT_PURPOSE).toBe("wallet-top-up");
    expect(LEDGER_CREDIT_PURPOSES).toContain("academy-settlement");
    expect(LEDGER_CREDIT_PURPOSES).toContain("escrow-refund");
    expect(LEDGER_CREDIT_PURPOSES).toContain("escrow-release-payer-refund");
    expect(isLedgerCreditPurpose("studio-settlement")).toBe(false);
    expect(isLedgerCreditPurpose("junior-allowance-grant")).toBe(false);
    expect(isLedgerCreditPurpose("pazaryeri-seller-net")).toBe(false);
    expect(() => assertLedgerCreditPurpose("admin-inject")).toThrow(LEDGER_CREDIT_PURPOSE_REJECTED);
  });

  it("appendLedgerEntry izin dışı CREDIT yazmaz; DEBIT amaç serbesttir", async () => {
    const store = createMemoryLedger({
      id: "w1",
      userId: "u1",
      currencyCode: "TRY",
      amountMinor: toAmountMinor(0),
    });
    await expect(
      appendLedgerEntry(store, {
        userId: "u1",
        currencyCode: "TRY",
        amountMinor: toAmountMinor(500),
        direction: "CREDIT",
        label: "sahte",
        purpose: "studio-settlement",
        idempotencyKey: "fake-1",
      }),
    ).rejects.toThrow(LEDGER_CREDIT_PURPOSE_REJECTED);
    const credited = await appendLedgerEntry(store, {
      userId: "u1",
      currencyCode: "TRY",
      amountMinor: toAmountMinor(500),
      direction: "CREDIT",
      label: "Cüzdan yükleme",
      purpose: LEDGER_EXTERNAL_CREDIT_PURPOSE,
      idempotencyKey: "oid-ok",
    });
    expect(credited.applied).toBe(true);
    expect(credited.balanceMinor).toBe(500);
    const spent = await appendLedgerEntry(store, {
      userId: "u1",
      currencyCode: "TRY",
      amountMinor: toAmountMinor(200),
      direction: "DEBIT",
      label: "Harcama",
      purpose: "academy-purchase",
      idempotencyKey: "debit-ok",
    });
    expect(spent.applied).toBe(true);
    expect(spent.balanceMinor).toBe(300);
  });
});

describe("teslim edilmiş ürün CREDIT + DEBIT net bakiyesi", () => {
  const userId = "u-delivered";

  function order(purpose: string, merchantOid: string): PaymentOrderSnapshot {
    return {
      id: `po-${merchantOid}`,
      userId,
      merchantOid,
      amountMinor: 29_000,
      currencyCode: "TRY",
      status: "PENDING",
      purpose,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
    };
  }

  async function clear(purpose: string, merchantOid: string) {
    const ledger = createMemoryLedgerStore([{ userId, amountMinor: 0 }]);
    const orders = createMemoryPaymentOrderStore(order(purpose, merchantOid));
    const first = await clearSuccessfulPaymentOrder({ ledger, orders }, merchantOid);
    const again = await clearSuccessfulPaymentOrder({ ledger, orders }, merchantOid);
    return { ledger, first, again };
  }

  it("YetkinCV, kurumsal paket ve hibe ajans CLEARED olunca net bakiye 0 kalır", async () => {
    const cases = [
      { purpose: "career-license:yetkincv-publication", merchantOid: "CVPUB1", label: "YetkinCV kamuya açık kart yayını" },
      { purpose: "CAREER_PUBLICATION", merchantOid: "CVPUB2", label: "YetkinCV kamuya açık kart yayını" },
      { purpose: "kurumsal-license:job-screening-pack", merchantOid: "KRPACK1", label: "Kurumsal ilan ve aday eleme paketi" },
      { purpose: "KURUMSAL_SCREENING", merchantOid: "KRPACK2", label: "Kurumsal ilan ve aday eleme paketi" },
      { purpose: "hibe-agency", merchantOid: "AGN1", label: "Hibe ajans paketi" },
      { purpose: "HIBE_AGENCY", merchantOid: "AGN2", label: "Hibe ajans paketi" },
    ] as const;

    for (const row of cases) {
      const credit = ledgerCreditLineForOrder({ purpose: row.purpose, merchantOid: row.merchantOid });
      const debit = ledgerDeliveredProductDebitLine({ purpose: row.purpose, merchantOid: row.merchantOid });
      expect(debit, row.purpose).not.toBeNull();
      expect(debit?.label).toBe(row.label);
      expect(debit?.purpose).toBe(credit.purpose);
      expect(debit?.idempotencyKey).not.toBe(credit.idempotencyKey);
      expect(debit?.idempotencyKey).toBe(`${credit.purpose}-debit:${row.merchantOid}`);

      const { ledger, first, again } = await clear(row.purpose, row.merchantOid);
      expect(first.applied, row.purpose).toBe(true);
      expect(again.applied, row.purpose).toBe(false);
      expect(ledger.snapshot(userId).amountMinor, row.purpose).toBe(0);
      const lines = ledger.listEntries(userId);
      expect(lines.map((line) => line.direction).sort()).toEqual(["CREDIT", "DEBIT"]);
      expect(lines.reduce((sum, line) => sum + (line.direction === "CREDIT" ? line.amountMinor : -line.amountMinor), 0)).toBe(0);
    }
  });

  it("düz cüzdan yüklemesi ve hibe dosyası karşılık DEBIT yazmaz", async () => {
    expect(ledgerDeliveredProductDebitLine({ purpose: "wallet-top-up", merchantOid: "TOP1" })).toBeNull();
    expect(ledgerDeliveredProductDebitLine({ purpose: "GRANT_DOSSIER", merchantOid: "DOS1" })).toBeNull();
    expect(ledgerDeliveredProductDebitLine({ purpose: "tezgah-license:pro", merchantOid: "PRO1" })).toBeNull();

    const topUp = await clear("wallet-top-up", "TOP1");
    expect(topUp.ledger.snapshot(userId).amountMinor).toBe(29_000);
    const dossier = await clear("grant-dossier", "DOS1");
    expect(dossier.ledger.snapshot(userId).amountMinor).toBe(29_000);
  });

  it("Tezgâh Pro, kredi paketi ve e-ticaret lisansı kendi etiketini yazar; purpose wallet-top-up kalır", () => {
    expect(ledgerCreditLineForOrder({ purpose: "tezgah-license:pro", merchantOid: "P1" })).toEqual({
      purpose: "wallet-top-up",
      label: "Tezgâh Pro (30 günlük erişim)",
      idempotencyKey: "wallet-top-up:P1",
    });
    expect(ledgerCreditLineForOrder({ purpose: "TEZGAH_CREDIT", merchantOid: "C1" })).toEqual({
      purpose: "wallet-top-up",
      label: "Tezgâh üretim kredisi paketi",
      idempotencyKey: "wallet-top-up:C1",
    });
    expect(ledgerCreditLineForOrder({ purpose: "commerce-license:growth", merchantOid: "E1" })).toEqual({
      purpose: "wallet-top-up",
      label: "E-Ticaret mağaza lisansı",
      idempotencyKey: "wallet-top-up:E1",
    });
    expect(ledgerCreditLineForOrder({ purpose: "wallet-top-up", merchantOid: "W1" }).label).toBe("Cüzdan yükleme");
  });
});
