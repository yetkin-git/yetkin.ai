import { describe, expect, it, vi } from "vitest";
import {
  fulfillCommerceLicenseFromClearedOrder,
  commerceLicenseDebitIdempotencyKey,
} from "@/lib/commerce/paytr-license-bridge";
import { createPrismaCommerceRepository, type CommerceDb } from "@/lib/commerce/prisma-repository";
import { commerceLicenseMerchantOid } from "@/lib/commerce/subscription";
import { createPrismaCommerceSubscriptionStore, type CommerceSubscriptionWriteDb } from "@/lib/commerce/subscription-prisma";
import { bindLedgerStore, type LedgerWriteDb } from "@/lib/kernel/ledger/prisma-store";
import type { PaymentOrderSnapshot } from "@/lib/kernel/payments/clearing";
import { toAmountMinor } from "@/lib/kernel/money/amount-minor";
import type { PriceCatalogStore } from "@/lib/kernel/pricing/catalog";

const NOW = new Date("2027-01-01T12:00:00+03:00");
const OWNER = "user-commerce-race";
const STORE_ID = "11111111-1111-4111-8111-111111111111";
const PRICE = 349_000;

type StoreRowState = {
  id: string;
  ownerUserId: string;
  name: string;
  slug: string;
  status: "DRAFT" | "ACTIVE";
  currencyCode: string;
  whatsappE164: string | null;
  planCode: "STARTER" | "GROWTH" | "SCALE";
  createdAt: Date;
  updatedAt: Date;
};

type SubscriptionRowState = {
  id: string;
  storeId: string;
  ownerUserId: string;
  status: "PENDING" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED";
  listPriceMinor: number;
  appliedMerchantOids: string[];
  expiresAt: Date | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  autoRenewalAccepted: boolean;
  autoRenewalConsentAt: Date | null;
  paytrUtoken: string;
  paytrCtoken: string;
  dunningAttempts: number;
  lastDunningAt: Date | null;
  trialPending: boolean;
  trialQuestionsUsed: number;
  trialOptimizationsUsed: number;
  createdAt: Date;
  updatedAt: Date;
};

type WalletRowState = {
  id: string;
  userId: string;
  currencyCode: string;
  amountMinor: number;
  createdAt: Date;
  updatedAt: Date;
};

type LedgerRowState = {
  id: string;
  walletId: string;
  userId: string;
  amountMinor: number;
  currencyCode: string;
  direction: "CREDIT" | "DEBIT";
  label: string;
  purpose: string;
  idempotencyKey: string;
  createdAt: Date;
};

function createFakeCommerceDb() {
  const state = {
    stores: new Map<string, StoreRowState>([
      [
        STORE_ID,
        {
          id: STORE_ID,
          ownerUserId: OWNER,
          name: "Race Mağazası",
          slug: "race-magaza",
          status: "ACTIVE",
          currencyCode: "TRY",
          whatsappE164: null,
          planCode: "STARTER",
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    ]),
    subscriptions: new Map<string, SubscriptionRowState>(),
    wallets: new Map<string, WalletRowState>([
      [
        `${OWNER}:TRY`,
        {
          id: "wallet-commerce-race",
          userId: OWNER,
          currencyCode: "TRY",
          amountMinor: toAmountMinor(PRICE),
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    ]),
    ledger: new Map<string, LedgerRowState>(),
    failNextStoreUpdate: false,
  };

  const capture = () => structuredClone({
    stores: [...state.stores.entries()],
    subscriptions: [...state.subscriptions.entries()],
    wallets: [...state.wallets.entries()],
    ledger: [...state.ledger.entries()],
    failNextStoreUpdate: state.failNextStoreUpdate,
  });
  const restore = (snapshot: ReturnType<typeof capture>) => {
    state.stores = new Map(snapshot.stores);
    state.subscriptions = new Map(snapshot.subscriptions);
    state.wallets = new Map(snapshot.wallets);
    state.ledger = new Map(snapshot.ledger);
    state.failNextStoreUpdate = snapshot.failNextStoreUpdate;
  };

  const commerceStore = {
    async findUnique({ where }: { where: { id?: string; slug?: string } }) {
      if (where.id) {
        return state.stores.get(where.id) ?? null;
      }
      return [...state.stores.values()].find((row) => row.slug === where.slug) ?? null;
    },
    async update({ where, data }: { where: { id: string }; data: Partial<StoreRowState> }) {
      if (state.failNextStoreUpdate) {
        state.failNextStoreUpdate = false;
        throw new Error("store update failed");
      }
      const row = state.stores.get(where.id);
      if (!row) {
        throw new Error("store missing");
      }
      Object.assign(row, data);
      return row;
    },
  };

  const commerceSubscription = {
    async findUnique({ where }: { where: { storeId: string } }) {
      return state.subscriptions.get(where.storeId) ?? null;
    },
    async upsert({ where, create, update }: {
      where: { storeId: string };
      create: SubscriptionRowState;
      update: Partial<SubscriptionRowState>;
    }) {
      const existing = state.subscriptions.get(where.storeId);
      if (!existing) {
        state.subscriptions.set(where.storeId, structuredClone(create));
        return state.subscriptions.get(where.storeId);
      }
      Object.assign(existing, update);
      return existing;
    },
  };

  const wallet = {
    async create({ data }: { data: { userId: string; currencyCode: string; amountMinor: number } }) {
      const key = `${data.userId}:${data.currencyCode}`;
      if (state.wallets.has(key)) {
        const error = new Error("unique");
        Object.assign(error, { code: "P2002" });
        throw error;
      }
      const row = { ...data, id: `wallet-${key}`, createdAt: NOW, updatedAt: NOW };
      state.wallets.set(key, row);
      return row;
    },
  };

  const ledgerEntry = {
    async findUnique({ where }: { where: { idempotencyKey: string } }) {
      return state.ledger.get(where.idempotencyKey) ?? null;
    },
  };

  async function queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
    const sql = strings.join("?");
    if (sql.includes("FROM wallets")) {
      const [userId, currencyCode] = values;
      const row = state.wallets.get(`${userId}:${currencyCode}`);
      return row
        ? [{
            id: row.id,
            user_id: row.userId,
            currency_code: row.currencyCode,
            amount_minor: row.amountMinor,
          }]
        : [];
    }
    if (sql.includes("INSERT INTO ledger_entries")) {
      const [entryId, walletId, userId, amountMinor, currencyCode, direction, label, purpose, idempotencyKey, nextBalance] = values;
      if (state.ledger.has(String(idempotencyKey))) {
        throw new Error("duplicate ledger idempotency key");
      }
      const walletRow = [...state.wallets.values()].find((row) => row.id === walletId);
      if (!walletRow) {
        return [];
      }
      state.ledger.set(String(idempotencyKey), {
        id: String(entryId),
        walletId: String(walletId),
        userId: String(userId),
        amountMinor: Number(amountMinor),
        currencyCode: String(currencyCode),
        direction: direction as "CREDIT" | "DEBIT",
        label: String(label),
        purpose: String(purpose),
        idempotencyKey: String(idempotencyKey),
        createdAt: NOW,
      });
      walletRow.amountMinor = Number(nextBalance);
      walletRow.updatedAt = NOW;
      return [{ id: String(entryId) }];
    }
    return [];
  }

  function makeTx() {
    return {
      commerceStore,
      commerceSubscription,
      wallet,
      ledgerEntry,
      $queryRaw: queryRaw,
      $queryRawUnsafe: async () => [],
    };
  }

  let tail = Promise.resolve();
  const root = {
    ...makeTx(),
    async $transaction<T>(fn: (tx: ReturnType<typeof makeTx>) => Promise<T>): Promise<T> {
      const run = tail.then(async () => {
        const snapshot = capture();
        try {
          return await fn(makeTx());
        } catch (error) {
          restore(snapshot);
          throw error;
        }
      });
      tail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
  };
  return { root, state };
}

function catalog(): PriceCatalogStore {
  return {
    async findActiveEntry(moduleKey, unitKey) {
      if (moduleKey !== "commerce" || unitKey !== "growth") {
        return null;
      }
      return {
        id: "catalog-growth",
        moduleKey,
        unitKey,
        unitType: "MINOR",
        amountMinor: toAmountMinor(PRICE),
        currencyCode: "TRY",
        isActive: true,
        minMinor: null,
        maxMinor: null,
      };
    },
    async listActiveEntries() {
      return [];
    },
    async listActiveEntriesByKeys() {
      return [];
    },
  };
}

function order(merchantOid: string): PaymentOrderSnapshot {
  return {
    id: "order-pay03",
    userId: OWNER,
    merchantOid,
    amountMinor: PRICE,
    currencyCode: "TRY",
    status: "CLEARED",
    createdAt: NOW,
    purpose: "commerce-license:growth",
  };
}

function activeSubscription(): SubscriptionRowState {
  const ended = new Date(NOW.getTime() - 60 * 60 * 1000);
  return {
    id: "sub-renewal-1",
    storeId: STORE_ID,
    ownerUserId: OWNER,
    status: "ACTIVE",
    listPriceMinor: PRICE,
    appliedMerchantOids: [],
    expiresAt: ended,
    trialEndsAt: null,
    currentPeriodEnd: ended,
    cancelAtPeriodEnd: false,
    autoRenewalAccepted: true,
    autoRenewalConsentAt: new Date("2026-12-01T09:00:00.000Z"),
    paytrUtoken: "utok-1",
    paytrCtoken: "ctok-1",
    dunningAttempts: 1,
    lastDunningAt: ended,
    trialPending: false,
    trialQuestionsUsed: 0,
    trialOptimizationsUsed: 0,
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    updatedAt: ended,
  };
}

function harness() {
  const fake = createFakeCommerceDb();
  const commerce = createPrismaCommerceRepository(fake.root as unknown as CommerceDb);
  const subscriptions = createPrismaCommerceSubscriptionStore(
    fake.root as unknown as CommerceSubscriptionWriteDb,
  );
  const ledger = bindLedgerStore(fake.root as unknown as LedgerWriteDb);
  const merchantOid = commerceLicenseMerchantOid(STORE_ID, "pay03-race");
  if (!merchantOid) {
    throw new Error("merchant oid yok");
  }
  return { ...fake, commerce, subscriptions, ledger, merchantOid };
}

describe("PAY-03 — Commerce lisans fulfillment atomikliği", () => {
  it("aynı CLEARED siparişin paralel tekrarı tek DEBIT yazar ve süreyi bir kez uzatır", async () => {
    const fake = harness();
    const [first, replay] = await Promise.all([
      fulfillCommerceLicenseFromClearedOrder(
        fake.commerce,
        fake.subscriptions,
        catalog(),
        order(fake.merchantOid),
        fake.ledger,
        NOW,
      ),
      fulfillCommerceLicenseFromClearedOrder(
        fake.commerce,
        fake.subscriptions,
        catalog(),
        order(fake.merchantOid),
        fake.ledger,
        NOW,
      ),
    ]);

    expect([first, replay].filter((row) => row.applied)).toHaveLength(1);
    expect([first, replay].some((row) => row.reason === "already_settled")).toBe(true);
    expect([...fake.state.ledger.keys()]).toEqual([commerceLicenseDebitIdempotencyKey(fake.merchantOid)]);
    const subscription = fake.state.subscriptions.get(STORE_ID);
    expect(subscription?.status).toBe("ACTIVE");
    expect(subscription?.appliedMerchantOids).toEqual([fake.merchantOid]);
    expect(fake.state.stores.get(STORE_ID)?.planCode).toBe("GROWTH");
    expect(fake.state.wallets.get(`${OWNER}:TRY`)?.amountMinor).toBe(0);
  });

  it("mağaza plan damgası düşerse ledger DEBIT ve subscription upsert birlikte rollback olur", async () => {
    const fake = harness();
    fake.state.failNextStoreUpdate = true;

    await expect(
      fulfillCommerceLicenseFromClearedOrder(
        fake.commerce,
        fake.subscriptions,
        catalog(),
        order(fake.merchantOid),
        fake.ledger,
        NOW,
      ),
    ).rejects.toThrow("store update failed");

    expect(fake.state.ledger.size).toBe(0);
    expect(fake.state.subscriptions.has(STORE_ID)).toBe(false);
    expect(fake.state.stores.get(STORE_ID)?.planCode).toBe("STARTER");
    expect(fake.state.wallets.get(`${OWNER}:TRY`)?.amountMinor).toBe(PRICE);
  });

  it("idempotent replay süreyi ikinci kez uzatmaz ve defteri değiştirmez", async () => {
    const fake = harness();
    const first = await fulfillCommerceLicenseFromClearedOrder(
      fake.commerce,
      fake.subscriptions,
      catalog(),
      order(fake.merchantOid),
      fake.ledger,
      NOW,
    );
    expect(first.applied).toBe(true);

    const later = new Date(NOW.getTime() + 60_000);
    const replay = await fulfillCommerceLicenseFromClearedOrder(
      fake.commerce,
      fake.subscriptions,
      catalog(),
      order(fake.merchantOid),
      fake.ledger,
      later,
    );
    expect(replay).toMatchObject({ applied: false, reason: "already_settled", expiresAt: first.expiresAt });
    expect(fake.state.ledger.size).toBe(1);
    expect(fake.state.subscriptions.get(STORE_ID)?.expiresAt?.toISOString()).toBe(first.expiresAt);
  });

  it("PAY-02 renewal modu katalog yerine abonelik tutarını esas alır; replay çift uzatma yapmaz", async () => {
    const fake = harness();
    fake.state.subscriptions.set(STORE_ID, activeSubscription());
    const unusedCatalog: PriceCatalogStore = {
      findActiveEntry: vi.fn(async () => null),
      async listActiveEntries() {
        return [];
      },
      async listActiveEntriesByKeys() {
        return [];
      },
    };

    const first = await fulfillCommerceLicenseFromClearedOrder(
      fake.commerce,
      fake.subscriptions,
      unusedCatalog,
      order(fake.merchantOid),
      fake.ledger,
      NOW,
      { renewal: true },
    );

    expect(first.applied).toBe(true);
    expect(unusedCatalog.findActiveEntry).not.toHaveBeenCalled();
    expect([...fake.state.ledger.keys()]).toEqual([commerceLicenseDebitIdempotencyKey(fake.merchantOid)]);
    const settled = fake.state.subscriptions.get(STORE_ID);
    expect(settled?.status).toBe("ACTIVE");
    expect(settled?.appliedMerchantOids).toEqual([fake.merchantOid]);
    expect(settled?.dunningAttempts).toBe(0);
    expect(fake.state.wallets.get(`${OWNER}:TRY`)?.amountMinor).toBe(0);

    const replay = await fulfillCommerceLicenseFromClearedOrder(
      fake.commerce,
      fake.subscriptions,
      unusedCatalog,
      order(fake.merchantOid),
      fake.ledger,
      new Date(NOW.getTime() + 60_000),
      { renewal: true },
    );
    expect(replay).toMatchObject({ applied: false, reason: "already_settled", expiresAt: first.expiresAt });
    expect(fake.state.ledger.size).toBe(1);
    expect(fake.state.subscriptions.get(STORE_ID)?.expiresAt?.toISOString()).toBe(first.expiresAt);
  });
});
