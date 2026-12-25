import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LedgerEntryRecord, LedgerStore, WalletSnapshot } from "@/lib/kernel/ledger/types";
import { toAmountMinor, type AmountMinor } from "@/lib/kernel/money/amount-minor";
import type { CurrencyCode } from "@/lib/kernel/money/currency";
import { generatePaidGrantDossier } from "@/lib/tezgah/grant/paid-dossier";
import { generateGrantProject, type GrantGenerateResult } from "@/lib/tezgah/grant/engine";
import type { GrantGenerateRequest } from "@/lib/tezgah/grant/schema";

const mocks = vi.hoisted(() => ({
  prisma: undefined as unknown,
  catalogAmount: vi.fn(),
}));

vi.mock("@/lib/kernel/db", () => ({
  getPrisma: () => mocks.prisma,
}));

vi.mock("@/lib/kernel/ledger/prisma-store", () => ({
  bindLedgerStore: (tx: { __ledgerStore: LedgerStore }) => tx.__ledgerStore,
  createPrismaLedgerStore: () => {
    throw new Error("paid dossier çıplak ledger store kullanamaz");
  },
}));

vi.mock("@/lib/tezgah/paid-lane", async () => {
  const actual = await vi.importActual<typeof import("@/lib/tezgah/paid-lane")>("@/lib/tezgah/paid-lane");
  return {
    ...actual,
    readTezgahCatalogAmount: (...args: unknown[]) => mocks.catalogAmount(...args),
  };
});

vi.mock("@/lib/tezgah/grant/engine", () => ({
  generateGrantProject: vi.fn(),
}));

vi.mock("@/lib/tezgah/grant/docx", () => ({
  grantReportDocxBase64: () => "ZG9jeA==",
}));

type MemoryWallet = {
  id: string;
  userId: string;
  currencyCode: CurrencyCode;
  amountMinor: AmountMinor;
};

type MemoryReservation = {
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
};

type MemoryState = {
  wallet: MemoryWallet | null;
  ledgerEntries: Map<string, LedgerEntryRecord>;
  reservations: Map<string, MemoryReservation>;
  dossiers: Map<string, Record<string, unknown>>;
  failDossierUpsert: boolean;
};

type MemoryTx = {
  __ledgerStore: LedgerStore;
  paidCommandReservation: {
    update(input: { where: unknown; data: Partial<MemoryReservation> }): Promise<MemoryReservation>;
  };
  hibeDossier: {
    upsert(input: {
      where: { userId_commandKey: { userId: string; commandKey: string } };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }): Promise<Record<string, unknown>>;
  };
};

function cloneState(state: MemoryState): MemoryState {
  return {
    wallet: state.wallet ? { ...state.wallet } : null,
    ledgerEntries: new Map(
      [...state.ledgerEntries.entries()].map(([key, row]) => [key, { ...row, createdAt: new Date(row.createdAt) }]),
    ),
    reservations: new Map(
      [...state.reservations.entries()].map(([key, row]) => [
        key,
        {
          ...row,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
          settledAt: row.settledAt ? new Date(row.settledAt) : null,
        },
      ]),
    ),
    dossiers: new Map([...state.dossiers.entries()].map(([key, row]) => [key, { ...row }])),
    failDossierUpsert: state.failDossierUpsert,
  };
}

function reservationKey(userId: string, commandKey: string): string {
  return `${userId}:${commandKey}`;
}

function reservationKeyFromWhere(where: unknown): string {
  const compound = (where as {
    userId_scope_commandKey?: { userId?: string; commandKey?: string };
  }).userId_scope_commandKey;
  if (!compound?.userId || !compound.commandKey) {
    throw new Error("bellek rezervasyon anahtarı eksik");
  }
  return reservationKey(compound.userId, compound.commandKey);
}

function updateReservationIn(
  state: MemoryState,
  input: { where: unknown; data: Partial<MemoryReservation> },
): MemoryReservation {
  const key = reservationKeyFromWhere(input.where);
  const row = state.reservations.get(key);
  if (!row) {
    throw new Error("rezervasyon yok");
  }
  Object.assign(row, input.data);
  return { ...row };
}

function createMemoryHarness(input: { userId: string; amountMinor: number }) {
  let shared: MemoryState = {
    wallet: {
      id: "wallet-1",
      userId: input.userId,
      currencyCode: "TRY",
      amountMinor: toAmountMinor(input.amountMinor),
    },
    ledgerEntries: new Map(),
    reservations: new Map(),
    dossiers: new Map(),
    failDossierUpsert: false,
  };
  let lockTail = Promise.resolve();

  function acquireWalletLock(): Promise<() => void> {
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const wait = lockTail;
    lockTail = lockTail.then(() => current);
    return wait.then(() => release);
  }

  function upsertDossierIn(
    state: MemoryState,
    input: {
      where: { userId_commandKey: { userId: string; commandKey: string } };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    },
  ): Record<string, unknown> {
    if (state.failDossierUpsert) {
      throw new Error("dossier-write-failed");
    }
    const key = reservationKey(input.where.userId_commandKey.userId, input.where.userId_commandKey.commandKey);
    const existing = state.dossiers.get(key);
    const row = existing ? { ...existing, ...input.update } : { ...input.create };
    state.dossiers.set(key, row);
    return { ...row };
  }

  const prisma = {
    paidCommandReservation: {
      async findUnique({ where }: { where: unknown }) {
        const row = shared.reservations.get(reservationKeyFromWhere(where));
        return row ? { ...row } : null;
      },
      async create({ data }: { data: Omit<MemoryReservation, "id" | "providerJson" | "resultId" | "settledAt"> }) {
        const key = reservationKey(data.userId, data.commandKey);
        if (shared.reservations.has(key)) {
          throw Object.assign(new Error("unique"), { code: "P2002" });
        }
        const row: MemoryReservation = {
          ...data,
          id: `reservation-${shared.reservations.size + 1}`,
          providerJson: null,
          resultId: null,
          settledAt: null,
        };
        shared.reservations.set(key, row);
        return { ...row };
      },
      async update(input: { where: unknown; data: Partial<MemoryReservation> }) {
        return updateReservationIn(shared, input);
      },
    },
    wallet: {
      async findUnique() {
        return shared.wallet ? { amountMinor: shared.wallet.amountMinor } : null;
      },
    },
    hibeDossier: {
      async upsert(input: {
        where: { userId_commandKey: { userId: string; commandKey: string } };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) {
        return upsertDossierIn(shared, input);
      },
    },
    async $transaction<T>(callback: (tx: MemoryTx) => Promise<T>): Promise<T> {
      let working: MemoryState | null = null;
      const lock: { release?: () => void } = {};
      const state = () => {
        working ??= cloneState(shared);
        return working;
      };
      const ledgerStore: LedgerStore = {
        async lockWallet(userId, currencyCode) {
          lock.release ??= await acquireWalletLock();
          const target = state();
          if (!target.wallet) {
            target.wallet = {
              id: "wallet-1",
              userId,
              currencyCode,
              amountMinor: toAmountMinor(0),
            };
          }
          const snapshot: WalletSnapshot = { ...target.wallet };
          return snapshot;
        },
        async findByIdempotencyKey(idempotencyKey) {
          const row = state().ledgerEntries.get(idempotencyKey);
          return row ? { ...row } : null;
        },
        async insertEntry(wallet, command, nextBalance) {
          const target = state();
          if (!target.wallet || target.wallet.amountMinor !== wallet.amountMinor) {
            throw new Error("Defter ve cüzdan atomik yazılamadı.");
          }
          if (target.ledgerEntries.has(command.idempotencyKey)) {
            throw Object.assign(new Error("unique"), { code: "P2002" });
          }
          target.ledgerEntries.set(command.idempotencyKey, {
            id: `ledger-${target.ledgerEntries.size + 1}`,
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
          target.wallet.amountMinor = nextBalance;
        },
      };
      const tx: MemoryTx = {
        __ledgerStore: ledgerStore,
        paidCommandReservation: {
          async update(input) {
            return updateReservationIn(state(), input);
          },
        },
        hibeDossier: {
          async upsert(input) {
            return upsertDossierIn(state(), input);
          },
        },
      };
      try {
        const result = await callback(tx);
        if (working) {
          shared = working;
        }
        return result;
      } finally {
        lock.release?.();
      }
    },
  };

  return {
    prisma,
    shared: () => shared,
    failDossierUpsert() {
      shared.failDossierUpsert = true;
    },
  };
}

const REQUEST: GrantGenerateRequest = {
  businessName: "Kahve Dükkanı",
  freelancerName: "Ayşe Kaya",
  provinceCode: "34",
  audience: "mevcut_kobi",
  naceGroup: "47",
  investmentFocus: "makine_techizat",
  employeeCount: "4",
  companyAgeYears: "2",
  rdMaturityLevel: "NONE",
  exportActive: "hayir",
  patent: "hayir",
  project: "Mahallede kafe açılacak.",
  details: {
    targetGrantId: "perakende-2027",
    durationMonths: 12,
    totalBudgetLira: "3000",
    personnelLira: "1000",
    equipmentLira: "1000",
    serviceLira: "1000",
    teamHeadcount: "2",
    teamExpertise: "Servis ve ürün hazırlığı",
    outputGoal: "Günlük servis düzeni kurulur.",
  },
};

function generatedReport(): Extract<GrantGenerateResult, { ok: true }> {
  return {
    ok: true,
    remaining: 0,
    limit: 0,
    guest: false,
    tool: "grant",
    disclaimer: "Katalogdan doğrulanmayan bilgi yazılmadı.",
    preparedAt: "2026-12-25T10:00:00.000Z",
    businessName: "Kahve Dükkanı",
    freelancerName: "Ayşe Kaya",
    provinceLabel: "İstanbul",
    audienceLabel: "Mevcut KOBİ",
    naceLabel: "Perakende ticaret",
    investmentFocusLabel: "Makine ve teçhizat",
    employeeCount: 4,
    companyAgeYears: 2,
    rdLabel: "Ar-Ge yok",
    exportLabel: "İhracat yok",
    patentLabel: "Patent yok",
    eligible: [],
    closed: [],
    unverified: [],
    purpose: "İşletme kapasitesi kurulur.",
    market: "Mahalle müşterilerine servis verilir.",
    schedule: [],
    investments: [],
    risk: "Kira ve personel riski izlenir.",
    dossier: null,
  };
}

async function runDossier(commandKey: string): Promise<Awaited<ReturnType<typeof generatePaidGrantDossier>>> {
  return generatePaidGrantDossier({
    userId: "user-1",
    commandKey,
    request: REQUEST,
    now: new Date("2026-12-25T10:00:00.000Z"),
  });
}

describe("paid hibe dossier ledger transaction mührü", () => {
  beforeEach(() => {
    vi.mocked(generateGrantProject).mockReset();
    vi.mocked(generateGrantProject).mockResolvedValue(generatedReport());
    mocks.catalogAmount.mockReset();
    mocks.catalogAmount.mockResolvedValue(149_000);
  });

  it("ledger, rezervasyon ve dosya upsert'i tek transaction'da commitlenir", async () => {
    const memory = createMemoryHarness({ userId: "user-1", amountMinor: 149_000 });
    mocks.prisma = memory.prisma;

    const result = await runDossier("11111111-1111-4111-8111-111111111111");

    expect(result.ok).toBe(true);
    const state = memory.shared();
    expect(state.wallet?.amountMinor).toBe(0);
    expect(state.ledgerEntries.size).toBe(1);
    expect(state.dossiers.size).toBe(1);
    expect([...state.reservations.values()][0]).toMatchObject({ status: "SETTLED" });
  });

  it("dosya upsert'i düşerse ledger ve bakiye de rollback kalır", async () => {
    const memory = createMemoryHarness({ userId: "user-1", amountMinor: 149_000 });
    memory.failDossierUpsert();
    mocks.prisma = memory.prisma;

    await expect(runDossier("22222222-2222-4222-8222-222222222222")).rejects.toThrow("dossier-write-failed");

    const state = memory.shared();
    expect(state.wallet?.amountMinor).toBe(149_000);
    expect(state.ledgerEntries.size).toBe(0);
    expect(state.dossiers.size).toBe(0);
    expect([...state.reservations.values()][0]).toMatchObject({ status: "RESERVED" });
  });

  it("paralel farklı command key yarışında yalnız ilk DEBIT uygulanır; ikinci 402 olur", async () => {
    const memory = createMemoryHarness({ userId: "user-1", amountMinor: 149_000 });
    mocks.prisma = memory.prisma;
    let started = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.mocked(generateGrantProject).mockImplementation(async () => {
      started += 1;
      if (started === 2) {
        release();
      }
      await gate;
      return generatedReport();
    });

    const results = await Promise.all([
      runDossier("33333333-3333-4333-8333-333333333333"),
      runDossier("44444444-4444-4444-8444-444444444444"),
    ]);

    expect(results.filter((row) => row.ok)).toHaveLength(1);
    expect(results.filter((row) => !row.ok && row.status === 402)).toHaveLength(1);
    const state = memory.shared();
    expect(state.wallet?.amountMinor).toBe(0);
    expect(state.ledgerEntries.size).toBe(1);
    expect(state.dossiers.size).toBe(1);
    expect([...state.reservations.values()].map((row) => row.status).sort()).toEqual(["FAILED", "SETTLED"]);
  });
});
