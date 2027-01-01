import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginTezgahCreditHold,
  commitTezgahCredit,
  releaseTezgahCredit,
} from "@/lib/tezgah/paid-lane";
import { createMemoryLedgerStore, type MemoryLedgerStore } from "../helpers/memory-money";

const mocks = vi.hoisted(() => ({
  prisma: null as unknown,
  bindLedgerStore: vi.fn(),
}));

vi.mock("@/lib/kernel/db", async () => {
  const actual = await vi.importActual<typeof import("@/lib/kernel/db")>("@/lib/kernel/db");
  return {
    ...actual,
    getPrisma: () => mocks.prisma,
  };
});

vi.mock("@/lib/kernel/ledger/prisma-store", async () => {
  const actual = await vi.importActual<typeof import("@/lib/kernel/ledger/prisma-store")>(
    "@/lib/kernel/ledger/prisma-store",
  );
  return {
    ...actual,
    bindLedgerStore: (db: unknown) => mocks.bindLedgerStore(db),
  };
});

const NOW = new Date("2027-01-01T12:00:00+03:00");
const USER = "user-race";
const UNIT = 5_900;

type ReservationRow = {
  id: string;
  userId: string;
  scope: string;
  commandKey: string;
  requestHash: string;
  status: "RESERVED" | "PROVIDER_DONE" | "SETTLED" | "FAILED";
  estimatedMinor: number;
  currencyCode: string;
  providerJson: string | null;
  resultId: string | null;
  createdAt: Date;
  updatedAt: Date;
  settledAt: Date | null;
};

type CreditRow = {
  userId: string;
  remaining: number;
  unitMinor: number;
  appliedMerchantOids: string;
  updatedAt: Date;
};

function uniqueViolation(): Error {
  const error = new Error("unique");
  Object.assign(error, { code: "P2002" });
  return error;
}

function keyOf(where: {
  userId_scope_commandKey?: { userId: string; scope: string; commandKey: string };
  userId?: string;
  scope?: string;
  commandKey?: string;
}): string {
  const compound = where.userId_scope_commandKey;
  return compound
    ? `${compound.userId}\t${compound.scope}\t${compound.commandKey}`
    : `${where.userId}\t${where.scope}\t${where.commandKey}`;
}

function statusMatches(status: string, filter: unknown): boolean {
  if (typeof filter === "string") {
    return status === filter;
  }
  if (filter && typeof filter === "object" && "in" in filter) {
    return (filter as { in: string[] }).in.includes(status);
  }
  return true;
}

function createFakePaidLaneDb(input: {
  creditRemaining: number;
  ledger: MemoryLedgerStore;
}) {
  const state = {
    credit: {
      userId: USER,
      remaining: input.creditRemaining,
      unitMinor: UNIT,
      appliedMerchantOids: "",
      updatedAt: NOW,
    } as CreditRow,
    reservations: new Map<string, ReservationRow>(),
    failNextCreate: false,
    failNextSettle: false,
  };
  const capture = () => structuredClone({
    credit: state.credit,
    reservations: [...state.reservations.entries()],
    failNextCreate: state.failNextCreate,
    failNextSettle: state.failNextSettle,
  });
  const restore = (snapshot: ReturnType<typeof capture>) => {
    state.credit = snapshot.credit;
    state.reservations = new Map(snapshot.reservations);
    state.failNextCreate = snapshot.failNextCreate;
    state.failNextSettle = snapshot.failNextSettle;
  };

  const paidCommandReservation = {
    async findUnique({ where }: { where: Parameters<typeof keyOf>[0] }) {
      return state.reservations.get(keyOf(where)) ?? null;
    },
    async create({ data }: { data: Omit<ReservationRow, "id" | "providerJson" | "resultId" | "settledAt"> }) {
      if (state.failNextCreate) {
        state.failNextCreate = false;
        throw new Error("create failed");
      }
      const key = `${data.userId}\t${data.scope}\t${data.commandKey}`;
      if (state.reservations.has(key)) {
        throw uniqueViolation();
      }
      const row: ReservationRow = {
        ...data,
        id: `res-${state.reservations.size + 1}`,
        providerJson: null,
        resultId: null,
        settledAt: null,
      };
      state.reservations.set(key, row);
      return row;
    },
    async updateMany({ where, data }: {
      where: {
        userId: string;
        scope: string;
        commandKey: string;
        status?: string | { in: string[] };
      };
      data: Partial<ReservationRow>;
    }) {
      if (data.status === "SETTLED" && state.failNextSettle) {
        state.failNextSettle = false;
        throw new Error("settle write failed");
      }
      const row = state.reservations.get(`${where.userId}\t${where.scope}\t${where.commandKey}`);
      if (!row || (where.status && !statusMatches(row.status, where.status))) {
        return { count: 0 };
      }
      Object.assign(row, data);
      return { count: 1 };
    },
  };

  const tezgahCreditBalance = {
    async updateMany({ where, data }: {
      where: { userId: string; remaining?: { gt: number }; unitMinor?: number };
      data: { remaining: { increment?: number; decrement?: number } };
    }) {
      const row = state.credit;
      if (row.userId !== where.userId) {
        return { count: 0 };
      }
      if (where.unitMinor != null && row.unitMinor !== where.unitMinor) {
        return { count: 0 };
      }
      if (where.remaining && row.remaining <= where.remaining.gt) {
        return { count: 0 };
      }
      if (data.remaining.decrement) {
        row.remaining -= data.remaining.decrement;
      }
      if (data.remaining.increment) {
        row.remaining += data.remaining.increment;
      }
      row.updatedAt = NOW;
      return { count: 1 };
    },
  };

  const tx = { paidCommandReservation, tezgahCreditBalance };
  let tail = Promise.resolve();
  const db = {
    paidCommandReservation,
    tezgahCreditBalance,
    $transaction: vi.fn(async <T>(fn: (txArg: typeof tx) => Promise<T>): Promise<T> => {
      const run = tail.then(async () => {
        const snapshot = capture();
        const ledgerSnapshot = input.ledger.capture();
        try {
          return await fn(tx);
        } catch (error) {
          restore(snapshot);
          input.ledger.restore(ledgerSnapshot);
          throw error;
        }
      });
      tail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    }),
  };
  return { db, tx, state };
}

function harness(creditRemaining: number, walletAmount = UNIT) {
  const ledger = createMemoryLedgerStore([{ userId: USER, amountMinor: walletAmount }]);
  const fake = createFakePaidLaneDb({ creditRemaining, ledger });
  mocks.prisma = fake.db;
  mocks.bindLedgerStore.mockImplementation((db) => {
    expect(db).toBe(fake.tx);
    return ledger;
  });
  return { ...fake, ledger };
}

function holdInput(commandKey: string) {
  return {
    userId: USER,
    commandKey,
    requestHash: `hash-${commandKey}`,
    unitMinor: UNIT,
    now: NOW,
  };
}

describe("TEZ-01/TEZ-02 — ücretli kredi atomik hold ve settle", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "false");
    mocks.bindLedgerStore.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("1 kredisi olan kullanıcı paralel iki istekte yalnız bir atomik hold açar", async () => {
    const fake = harness(1);
    const [first, second] = await Promise.all([
      beginTezgahCreditHold(holdInput("cmd-a")),
      beginTezgahCreditHold(holdInput("cmd-b")),
    ]);

    expect([first, second].filter((row) => row.ok)).toHaveLength(1);
    const blocked = [first, second].find((row) => !row.ok);
    expect(blocked).toMatchObject({ status: 402 });
    expect(fake.state.credit.remaining).toBe(0);
    expect(fake.state.reservations.size).toBe(1);
  });

  it("LLM hatasında compensating release krediyi bir kez iade eder", async () => {
    const fake = harness(1);
    const begun = await beginTezgahCreditHold(holdInput("cmd-release"));
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;

    await releaseTezgahCredit({ userId: USER, hold: begun.hold, now: NOW });
    expect(fake.state.credit.remaining).toBe(1);
    expect([...fake.state.reservations.values()][0]?.status).toBe("FAILED");

    await releaseTezgahCredit({ userId: USER, hold: begun.hold, now: NOW });
    expect(fake.state.credit.remaining).toBe(1);
  });

  it("ledger DEBIT ve reservation settle aynı transaction'da kapanır; replay ikinci DEBIT yazmaz", async () => {
    const fake = harness(1);
    const begun = await beginTezgahCreditHold(holdInput("cmd-settle"));
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;

    const committed = await commitTezgahCredit({ userId: USER, hold: begun.hold, now: NOW });
    expect(committed).toEqual({ ok: true });
    expect([...fake.state.reservations.values()][0]?.status).toBe("SETTLED");
    expect(fake.ledger.listEntries(USER).filter((entry) => entry.direction === "DEBIT")).toHaveLength(1);
    expect(fake.state.credit.remaining).toBe(0);

    const replay = await commitTezgahCredit({ userId: USER, hold: begun.hold, now: NOW });
    expect(replay).toEqual({ ok: true });
    expect(fake.ledger.listEntries(USER).filter((entry) => entry.direction === "DEBIT")).toHaveLength(1);
    expect(mocks.bindLedgerStore).toHaveBeenCalled();
  });

  it("settle yazımı düşerse ledger ve rezervasyon birlikte rollback olur", async () => {
    const fake = harness(1);
    const begun = await beginTezgahCreditHold(holdInput("cmd-rollback"));
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;

    fake.state.failNextSettle = true;
    await expect(commitTezgahCredit({ userId: USER, hold: begun.hold, now: NOW })).rejects.toThrow(
      "settle write failed",
    );
    expect([...fake.state.reservations.values()][0]?.status).toBe("RESERVED");
    expect(fake.ledger.listEntries(USER)).toHaveLength(0);
    expect(fake.state.credit.remaining).toBe(0);
  });

  it("ledger DEBIT düşerse SETTLED claim rollback olur ve hold açık kalır", async () => {
    const fake = harness(1);
    const begun = await beginTezgahCreditHold(holdInput("cmd-ledger-rollback"));
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;

    const insertEntry = fake.ledger.insertEntry.bind(fake.ledger);
    fake.ledger.insertEntry = async () => {
      throw new Error("ledger write failed");
    };
    await expect(commitTezgahCredit({ userId: USER, hold: begun.hold, now: NOW })).rejects.toThrow(
      "ledger write failed",
    );
    fake.ledger.insertEntry = insertEntry;

    expect([...fake.state.reservations.values()][0]?.status).toBe("RESERVED");
    expect(fake.state.credit.remaining).toBe(0);
    expect(fake.ledger.listEntries(USER)).toHaveLength(0);

    const retry = await commitTezgahCredit({ userId: USER, hold: begun.hold, now: NOW });
    expect(retry).toEqual({ ok: true });
    expect([...fake.state.reservations.values()][0]?.status).toBe("SETTLED");
    expect(fake.ledger.listEntries(USER).filter((entry) => entry.direction === "DEBIT")).toHaveLength(1);
  });

  it("paralel iki settle denemesi tek DEBIT yazar ve ikisi de idempotent başarı görür", async () => {
    const fake = harness(1);
    const begun = await beginTezgahCreditHold(holdInput("cmd-commit-race"));
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;

    const [first, second] = await Promise.all([
      commitTezgahCredit({ userId: USER, hold: begun.hold, now: NOW }),
      commitTezgahCredit({ userId: USER, hold: begun.hold, now: NOW }),
    ]);

    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    expect(fake.ledger.listEntries(USER).filter((entry) => entry.direction === "DEBIT")).toHaveLength(1);
    expect(fake.state.credit.remaining).toBe(0);
  });

  it("cüzdan DEBIT'i yetmezse kredi compensating release ile iade edilir", async () => {
    const fake = harness(1, 0);
    const begun = await beginTezgahCreditHold(holdInput("cmd-insufficient"));
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;

    const committed = await commitTezgahCredit({ userId: USER, hold: begun.hold, now: NOW });
    expect(committed).toMatchObject({ ok: false, status: 402 });
    expect(fake.state.credit.remaining).toBe(1);
    expect([...fake.state.reservations.values()][0]?.status).toBe("FAILED");
    expect(fake.ledger.listEntries(USER)).toHaveLength(0);
  });
});
