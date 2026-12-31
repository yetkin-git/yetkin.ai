import { NextResponse } from "next/server";
import { REQUEST_ID_HEADER } from "@/lib/kernel/http/request-id";
import type { CurrencyCode } from "@/lib/kernel/money/currency";
import { eventType, Inngest } from "inngest";
import { z } from "zod";
import {
  paytrClearingScanNoOpResult,
  paytrClearingScanResult,
  paytrFailedRecoveryAfter,
  selectPaytrClearingCandidates,
  shouldNoOpPaytrClearingScan,
} from "@/lib/kernel/jobs/paytr-clearing-scan";
import { runEscrowTimeoutRefunds } from "@/lib/kernel/jobs/escrow-timeout-scan";

/** HTTP + Inngest Cloud — S18-A: PayTR valör + emanet timeout. Arena olayı sicilde yoktur. */
export const inngest = new Inngest({ id: "yetkin-rail" });

/**
 * Outreach adımları arası bekleme. 45 sn × 20 = 15 dakika; sağlayıcı hız tavanına
 * ve "insan gibi" gönderim ritmine sığar. Testte `step.sleep` sanal olduğu için
 * gerçek bekleme yoktur.
 */
export const OUTREACH_STEP_GAP = "45s";

/**
 * Sosyal otonom yayın turu penceresi. Cron saatte bir çalışır; olay kimliği
 * bu pencereyle birlikte üretilir ki Inngest idempotency'si yeniden denemeyi
 * kalıcı olarak kilitlemesin.
 */
const SOCIAL_DISPATCH_WINDOW_MS = 60 * 60 * 1000;

export const INNGEST_EVENTS = {
  PAYTR_CLEARING_REQUESTED: "payments/paytr.clearing-requested",
  ESCROW_TIMEOUT_REQUESTED: "escrow/timeout-requested",
  ESCROW_REFUNDED: "escrow/refunded",
  ESCROW_TTL_APPROACHING: "escrow/ttl-approaching",
  ACADEMY_RECEIPT_REQUESTED: "academy/receipt-requested",
  TRENDYOL_STOCK_PUSH_REQUESTED: "commerce/trendyol.stock-push-requested",
  HEPSIBURADA_STOCK_PUSH_REQUESTED: "commerce/hepsiburada.stock-push-requested",
  N11_STOCK_PUSH_REQUESTED: "commerce/n11.stock-push-requested",
  AMAZON_STOCK_PUSH_REQUESTED: "commerce/amazon.stock-push-requested",
  SOCIAL_PUBLISH_REQUESTED: "social/publish-requested",
  /** L1 otomatik yorum/DM yanıtı — gelen kayıt kimliği ile. */
  SOCIAL_AUTO_REPLY_REQUESTED: "social/auto-reply-requested",
  SUPPORT_REPLY_REQUESTED: "support/reply-requested",
} as const;

const socialPublishRequestedSchema = z.object({
  id: z.string().min(1),
  attemptKey: z.string().min(1),
});

export const SOCIAL_PUBLISH_REQUESTED_EVENT = eventType(INNGEST_EVENTS.SOCIAL_PUBLISH_REQUESTED, {
  schema: socialPublishRequestedSchema,
});

export function buildSocialPublishRequestedEventPayload(
  id: string,
  nowMs: number = Date.now(),
): {
  name: typeof INNGEST_EVENTS.SOCIAL_PUBLISH_REQUESTED;
  id: string;
  data: z.infer<typeof socialPublishRequestedSchema>;
} {
  const attemptKey = `social-publish:${id}:${Math.floor(nowMs / SOCIAL_DISPATCH_WINDOW_MS)}`;
  return {
    name: INNGEST_EVENTS.SOCIAL_PUBLISH_REQUESTED,
    id: attemptKey,
    data: { id, attemptKey },
  };
}

export const paytrClearingScan = inngest.createFunction(
  {
    id: "paytr-clearing-scan",
    name: "PayTR valör tarama",
    triggers: [{ cron: "TZ=Europe/Istanbul */30 * * * *" }],
  },
  async ({ step }) => {
    // Port kapalıyken DB tarama yok (0 hit); sahte PENDING avı ve Cloud hop gürültüsü yok.
    if (shouldNoOpPaytrClearingScan()) {
      const { logEvent } = await import("@/lib/kernel/observability/log");
      const noop = paytrClearingScanNoOpResult();
      logEvent({
        level: "info",
        event: "paytr.clearing.scan.noop",
        reason: noop.reason,
        applied: false,
      });
      return noop;
    }
    const pending = await step.run("scan-pending-paytr-clearing", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return [] as { merchantOid: string }[];
      }
      const { getPrisma } = await import("@/lib/kernel/db");
      const prisma = getPrisma();
      const rows = await prisma.paymentOrder.findMany({
        where: {
          OR: [
            { status: { in: ["PENDING", "PAID"] } },
            { status: "FAILED", updatedAt: { gte: paytrFailedRecoveryAfter(new Date()) } },
          ],
        },
        take: 50,
        orderBy: { createdAt: "asc" },
        select: { merchantOid: true },
      });
      return selectPaytrClearingCandidates(rows);
    });
    // Adaylar kör CREDIT edilmez; paytrClearingSingle PSP durum sorgusu + markFailed.
    if (pending.length === 0) {
      return paytrClearingScanResult(pending);
    }
    await step.sendEvent(
      "dispatch-paytr-clearing-events",
      pending.map((row) => ({
        name: INNGEST_EVENTS.PAYTR_CLEARING_REQUESTED,
        id: `paytr-clearing:${row.merchantOid}`,
        data: { merchantOid: row.merchantOid },
      })),
    );
    return paytrClearingScanResult(pending);
  },
);

export const paytrClearingSingle = inngest.createFunction(
  {
    id: "paytr-clearing-single",
    name: "PayTR valör tekil",
    idempotency: "event.data.merchantOid",
    triggers: [{ event: INNGEST_EVENTS.PAYTR_CLEARING_REQUESTED }],
  },
  async ({ event, step }) => {
    const merchantOid = String(
      (event.data as { merchantOid?: string }).merchantOid ?? "",
    ).trim();
    if (!merchantOid) {
      return { skipped: true };
    }
    if (shouldNoOpPaytrClearingScan()) {
      const { logEvent } = await import("@/lib/kernel/observability/log");
      const noop = paytrClearingScanNoOpResult();
      logEvent({
        level: "info",
        event: "paytr.clearing.single.noop",
        requestId:
          typeof (event.data as { requestId?: string }).requestId === "string"
            ? (event.data as { requestId: string }).requestId
            : event.id,
        merchantOid,
        reason: noop.reason,
        applied: false,
      });
      return { skipped: true, ...noop };
    }
    return step.run("reconcile-payment-order", async () => {
      const { createPrismaClearingPorts } = await import(
        "@/lib/kernel/payments/prisma-order-store"
      );
      const { createPrismaPaymentAnomalyStore } = await import(
        "@/lib/kernel/payments/prisma-anomaly-store"
      );
      const { reconcilePaytrPaymentOrder } = await import(
        "@/lib/kernel/payments/paytr/reconcile"
      );
      const { logEvent } = await import("@/lib/kernel/observability/log");
      const requestId =
        typeof (event.data as { requestId?: string }).requestId === "string"
          ? (event.data as { requestId: string }).requestId
          : event.id;
      try {
        const result = await reconcilePaytrPaymentOrder(
          {
            ...createPrismaClearingPorts(),
            anomalies: createPrismaPaymentAnomalyStore(),
          },
          merchantOid,
        );
        logEvent({
          level: "info",
          event: "paytr.reconcile",
          requestId,
          merchantOid,
          orderId: result.orderId ?? undefined,
          action: result.action,
          applied: result.applied,
          reason: result.reason,
        });
        return {
          action: result.action,
          applied: result.applied,
          reason: result.reason,
          orderId: result.orderId,
        };
      } catch (error) {
        logEvent({
          level: "error",
          event: "paytr.reconcile.failed",
          requestId,
          merchantOid,
          errorName: error instanceof Error ? error.name : "unknown",
        });
        throw error;
      }
    });
  },
);

export const ledgerReconciliationScan = inngest.createFunction(
  {
    id: "ledger-reconciliation-scan",
    name: "Defter mutabakat tarama",
    triggers: [{ cron: "TZ=Europe/Istanbul 20 2 * * *" }],
  },
  async ({ step }) => {
    return step.run("scan-wallet-ledger-invariants", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return {
          walletsScanned: 0,
          clearedOrdersScanned: 0,
          walletDrifts: 0,
          clearedOrderDrifts: 0,
          anomaliesWritten: 0,
        };
      }
      const { createPrismaLedgerReconciliationPorts } = await import(
        "@/lib/kernel/payments/prisma-reconciliation-ports"
      );
      const { runLedgerReconciliationScan } = await import(
        "@/lib/kernel/payments/ledger-reconciliation"
      );
      const { logEvent } = await import("@/lib/kernel/observability/log");
      const result = await runLedgerReconciliationScan(
        createPrismaLedgerReconciliationPorts(),
        "ledger-reconciliation-cron",
      );
      logEvent({
        level: result.walletDrifts > 0 || result.clearedOrderDrifts > 0 ? "error" : "info",
        event: "ledger.reconciliation.scan",
        requestId: "ledger-reconciliation-cron",
        reason:
          result.walletDrifts > 0 || result.clearedOrderDrifts > 0 ? "drift" : "balanced",
        applied: false,
      });
      return result;
    });
  },
);

export const escrowTimeoutScan = inngest.createFunction(
  {
    id: "escrow-timeout-scan",
    name: "Emanet zaman aşımı tarama",
    triggers: [{ cron: "TZ=Europe/Istanbul 0 */6 * * *" }],
  },
  async ({ step }) => {
    const scanned = await step.run("refund-expired-holds", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { refunded: 0, frozen: 0, refundedHolds: [] as { holdId: string; referenceKey: string }[] };
      }
      const { getPrisma } = await import("@/lib/kernel/db");
      const { bindEscrowStore } = await import("@/lib/kernel/escrow/prisma-store");
      const { bindLedgerStore } = await import("@/lib/kernel/ledger/prisma-store");
      const prisma = getPrisma();
      return runEscrowTimeoutRefunds({
        escrow: bindEscrowStore(prisma),
        ledger: bindLedgerStore(prisma),
        runEscrowAtomic: (work) =>
          prisma.$transaction((tx) =>
            work({
              ledger: bindLedgerStore(tx),
              escrow: bindEscrowStore(tx),
            }),
          ),
      });
    });
    if (scanned.refundedHolds.length === 0) {
      return { refunded: scanned.refunded, frozen: scanned.frozen };
    }
    await step.sendEvent(
      "dispatch-escrow-refunded-events",
      scanned.refundedHolds.map((row) => ({
        name: INNGEST_EVENTS.ESCROW_REFUNDED,
        id: `escrow-refunded:${row.holdId}`,
        data: { holdId: row.holdId, referenceKey: row.referenceKey },
      })),
    );
    return { refunded: scanned.refunded, frozen: scanned.frozen };
  },
);

export const escrowRefundedNotify = inngest.createFunction(
  {
    id: "escrow-refunded-notify",
    name: "Emanet iade dikey kanca",
    idempotency: "event.data.holdId",
    triggers: [{ event: INNGEST_EVENTS.ESCROW_REFUNDED }],
  },
  async ({ event, step }) => {
    const holdId = String((event.data as { holdId?: string }).holdId ?? "").trim();
    if (!holdId) {
      return { skipped: true };
    }
    return step.run("notify-vertical-hooks", async () => {
      const { notifyEscrowRefunded } = await import("@/lib/kernel/escrow/refund-hooks");
      await notifyEscrowRefunded(holdId);
      return { holdId };
    });
  },
);

export const escrowTtlApproachingScan = inngest.createFunction(
  {
    id: "escrow-ttl-approaching-scan",
    name: "Emanet TTL yaklaşım tarama",
    triggers: [{ cron: "TZ=Europe/Istanbul 0 */6 * * *" }],
  },
  async ({ step }) => {
    const scanned = await step.run("scan-ttl-approaching-holds", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { warned: 0, holds: [] as { holdId: string; referenceKey: string }[] };
      }
      const { createPrismaEscrowStore } = await import("@/lib/kernel/escrow/prisma-store");
      const { selectEscrowTtlApproachingHolds, escrowTtlWarnScanResult } = await import(
        "@/lib/kernel/jobs/escrow-ttl-warn"
      );
      const holds = await selectEscrowTtlApproachingHolds({
        escrow: createPrismaEscrowStore(),
      });
      return escrowTtlWarnScanResult(holds);
    });
    if (scanned.holds.length === 0) {
      return { warned: scanned.warned };
    }
    await step.sendEvent(
      "dispatch-escrow-ttl-approaching-events",
      scanned.holds.map((row) => ({
        name: INNGEST_EVENTS.ESCROW_TTL_APPROACHING,
        id: `escrow-ttl-warn:${row.holdId}`,
        data: { holdId: row.holdId, referenceKey: row.referenceKey },
      })),
    );
    return { warned: scanned.warned };
  },
);

export const escrowTtlApproachingNotify = inngest.createFunction(
  {
    id: "escrow-ttl-approaching-notify",
    name: "Emanet TTL yaklaşım bildirimi",
    idempotency: "event.data.holdId",
    triggers: [{ event: INNGEST_EVENTS.ESCROW_TTL_APPROACHING }],
  },
  async ({ event, step }) => {
    const holdId = String((event.data as { holdId?: string }).holdId ?? "").trim();
    if (!holdId) {
      return { skipped: true };
    }
    return step.run("notify-ttl-vertical-hooks", async () => {
      const { createPrismaEscrowStore } = await import("@/lib/kernel/escrow/prisma-store");
      const { applyEscrowTtlApproachingNotice } = await import(
        "@/lib/kernel/jobs/escrow-ttl-warn"
      );
      const result = await applyEscrowTtlApproachingNotice(
        { escrow: createPrismaEscrowStore() },
        holdId,
      );
      return { holdId, applied: result.applied };
    });
  },
);

/**
 * Akademi satın alma makbuzu (TESPIT E5) — satın alma rotası kuyruğa atar,
 * SMTP burada konuşur. Event payload'u kendi kendine yeterli: akademi store
 * okunmaz (kernel↛dikey sınırı). purchaseId idempotency anahtarıdır.
 * SMTP taşıma hatası throw eder → Inngest retry; geçersiz/eksik veri skipped.
 */
export const academyReceiptSend = inngest.createFunction(
  {
    id: "academy-receipt-send",
    name: "Akademi makbuz gönderimi",
    idempotency: "event.data.purchaseId",
    triggers: [{ event: INNGEST_EVENTS.ACADEMY_RECEIPT_REQUESTED }],
  },
  async ({ event, step }) => {
    return step.run("send-academy-receipt", async () => {
      const { deliverAcademyReceiptMail } = await import(
        "@/lib/kernel/notice/academy-receipt-mail"
      );
      const data = event.data as {
        purchaseId?: unknown;
        userId?: unknown;
        courseTitle?: unknown;
        courseSlug?: unknown;
        amountMinor?: unknown;
        currencyCode?: unknown;
        settledAt?: unknown;
        receiptName?: unknown;
        requestId?: unknown;
      };
      const purchaseId = typeof data.purchaseId === "string" ? data.purchaseId : "";
      const status = await deliverAcademyReceiptMail({
        purchaseId,
        userId: typeof data.userId === "string" ? data.userId : "",
        courseTitle: typeof data.courseTitle === "string" ? data.courseTitle : "",
        courseSlug: typeof data.courseSlug === "string" ? data.courseSlug : "",
        amountMinor: typeof data.amountMinor === "number" ? data.amountMinor : NaN,
        currencyCode: (
          typeof data.currencyCode === "string" ? data.currencyCode : ""
        ) as CurrencyCode,
        settledAt: typeof data.settledAt === "string" ? data.settledAt : "",
        receiptName: typeof data.receiptName === "string" ? data.receiptName : "",
        requestId: typeof data.requestId === "string" ? data.requestId : event.id,
      });
      return { purchaseId, status };
    });
  },
);

export const trendyolStockPush = inngest.createFunction(
  {
    id: "trendyol-stock-push",
    name: "Trendyol stok itme",
    retries: 4,
    triggers: [{ event: INNGEST_EVENTS.TRENDYOL_STOCK_PUSH_REQUESTED }],
    onFailure: async ({ event, error }) => {
      const data = event.data as {
        event?: { data?: { listingId?: unknown; onHandAfter?: unknown; amountMinor?: unknown } };
      };
      const original = data.event?.data;
      const listingId = typeof original?.listingId === "string" ? original.listingId : "";
      const onHandAfter = typeof original?.onHandAfter === "number" ? original.onHandAfter : NaN;
      const amountMinor = typeof original?.amountMinor === "number" ? original.amountMinor : NaN;
      const message = error instanceof Error ? error.message : "Trendyol stok itme başarısız.";
      const { markTrendyolListingFailed } = await import("@/lib/commerce/trendyol-sync");
      const { liveTrendyolPorts } = await import("@/lib/commerce/trendyol-live");
      await markTrendyolListingFailed(liveTrendyolPorts(), { listingId, onHandAfter, amountMinor, message });
    },
  },
  async ({ event, step }) => {
    const data = event.data as {
      listingId?: unknown;
      storeId?: unknown;
      onHandAfter?: unknown;
      amountMinor?: unknown;
    };
    return step.run("push-trendyol-stock", async () => {
      const { pushTrendyolListingStock } = await import("@/lib/commerce/trendyol-sync");
      const { liveTrendyolPorts } = await import("@/lib/commerce/trendyol-live");
      return pushTrendyolListingStock(liveTrendyolPorts(), {
        listingId: typeof data.listingId === "string" ? data.listingId : "",
        storeId: typeof data.storeId === "string" ? data.storeId : "",
        onHandAfter: typeof data.onHandAfter === "number" ? data.onHandAfter : NaN,
        amountMinor: typeof data.amountMinor === "number" ? data.amountMinor : NaN,
      });
    });
  },
);

export const trendyolOrderPull = inngest.createFunction(
  {
    id: "trendyol-order-pull",
    name: "Trendyol sipariş çekme",
    triggers: [{ cron: "TZ=Europe/Istanbul */30 * * * *" }],
  },
  async ({ step }) => {
    return step.run("pull-trendyol-orders", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { stores: 0, lines: 0, stockShort: 0 };
      }
      const { pullTrendyolOrders } = await import("@/lib/commerce/trendyol-sync");
      const { liveTrendyolPorts } = await import("@/lib/commerce/trendyol-live");
      return pullTrendyolOrders(liveTrendyolPorts());
    });
  },
);

export const hepsiburadaStockPush = inngest.createFunction(
  {
    id: "hepsiburada-stock-push",
    name: "Hepsiburada stok itme",
    retries: 4,
    triggers: [{ event: INNGEST_EVENTS.HEPSIBURADA_STOCK_PUSH_REQUESTED }],
    onFailure: async ({ event, error }) => {
      const data = event.data as {
        event?: { data?: { listingId?: unknown; onHandAfter?: unknown; amountMinor?: unknown } };
      };
      const original = data.event?.data;
      const listingId = typeof original?.listingId === "string" ? original.listingId : "";
      const onHandAfter = typeof original?.onHandAfter === "number" ? original.onHandAfter : NaN;
      const amountMinor = typeof original?.amountMinor === "number" ? original.amountMinor : NaN;
      const message = error instanceof Error ? error.message : "Hepsiburada stok itme başarısız.";
      const { markHepsiburadaListingFailed } = await import("@/lib/commerce/hepsiburada-sync");
      const { liveHepsiburadaPorts } = await import("@/lib/commerce/hepsiburada-live");
      await markHepsiburadaListingFailed(liveHepsiburadaPorts(), { listingId, onHandAfter, amountMinor, message });
    },
  },
  async ({ event, step }) => {
    const data = event.data as {
      listingId?: unknown;
      storeId?: unknown;
      onHandAfter?: unknown;
      amountMinor?: unknown;
    };
    return step.run("push-hepsiburada-stock", async () => {
      const { pushHepsiburadaListingStock } = await import("@/lib/commerce/hepsiburada-sync");
      const { liveHepsiburadaPorts } = await import("@/lib/commerce/hepsiburada-live");
      return pushHepsiburadaListingStock(liveHepsiburadaPorts(), {
        listingId: typeof data.listingId === "string" ? data.listingId : "",
        storeId: typeof data.storeId === "string" ? data.storeId : "",
        onHandAfter: typeof data.onHandAfter === "number" ? data.onHandAfter : NaN,
        amountMinor: typeof data.amountMinor === "number" ? data.amountMinor : NaN,
      });
    });
  },
);

export const hepsiburadaOrderPull = inngest.createFunction(
  {
    id: "hepsiburada-order-pull",
    name: "Hepsiburada sipariş çekme",
    triggers: [{ cron: "TZ=Europe/Istanbul */30 * * * *" }],
  },
  async ({ step }) => {
    return step.run("pull-hepsiburada-orders", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { stores: 0, lines: 0, stockShort: 0 };
      }
      const { pullHepsiburadaOrders } = await import("@/lib/commerce/hepsiburada-sync");
      const { liveHepsiburadaPorts } = await import("@/lib/commerce/hepsiburada-live");
      return pullHepsiburadaOrders(liveHepsiburadaPorts());
    });
  },
);

export const n11StockPush = inngest.createFunction(
  {
    id: "n11-stock-push",
    name: "N11 stok itme",
    retries: 4,
    triggers: [{ event: INNGEST_EVENTS.N11_STOCK_PUSH_REQUESTED }],
    onFailure: async ({ event, error }) => {
      const data = event.data as {
        event?: { data?: { listingId?: unknown; onHandAfter?: unknown; amountMinor?: unknown } };
      };
      const original = data.event?.data;
      const listingId = typeof original?.listingId === "string" ? original.listingId : "";
      const onHandAfter = typeof original?.onHandAfter === "number" ? original.onHandAfter : NaN;
      const amountMinor = typeof original?.amountMinor === "number" ? original.amountMinor : NaN;
      const message = error instanceof Error ? error.message : "N11 stok itme başarısız.";
      const { markN11ListingFailed } = await import("@/lib/commerce/n11-sync");
      const { liveN11Ports } = await import("@/lib/commerce/n11-live");
      await markN11ListingFailed(liveN11Ports(), { listingId, onHandAfter, amountMinor, message });
    },
  },
  async ({ event, step }) => {
    const data = event.data as {
      listingId?: unknown;
      storeId?: unknown;
      onHandAfter?: unknown;
      amountMinor?: unknown;
    };
    return step.run("push-n11-stock", async () => {
      const { pushN11ListingStock } = await import("@/lib/commerce/n11-sync");
      const { liveN11Ports } = await import("@/lib/commerce/n11-live");
      return pushN11ListingStock(liveN11Ports(), {
        listingId: typeof data.listingId === "string" ? data.listingId : "",
        storeId: typeof data.storeId === "string" ? data.storeId : "",
        onHandAfter: typeof data.onHandAfter === "number" ? data.onHandAfter : NaN,
        amountMinor: typeof data.amountMinor === "number" ? data.amountMinor : NaN,
      });
    });
  },
);

export const n11OrderPull = inngest.createFunction(
  {
    id: "n11-order-pull",
    name: "N11 sipariş çekme",
    triggers: [{ cron: "TZ=Europe/Istanbul */30 * * * *" }],
  },
  async ({ step }) => {
    return step.run("pull-n11-orders", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { stores: 0, lines: 0, stockShort: 0 };
      }
      const { pullN11Orders } = await import("@/lib/commerce/n11-sync");
      const { liveN11Ports } = await import("@/lib/commerce/n11-live");
      return pullN11Orders(liveN11Ports());
    });
  },
);

export const amazonStockPush = inngest.createFunction(
  {
    id: "amazon-stock-push",
    name: "Amazon stok itme",
    retries: 4,
    triggers: [{ event: INNGEST_EVENTS.AMAZON_STOCK_PUSH_REQUESTED }],
    onFailure: async ({ event, error }) => {
      const data = event.data as {
        event?: { data?: { listingId?: unknown; onHandAfter?: unknown; amountMinor?: unknown } };
      };
      const original = data.event?.data;
      const listingId = typeof original?.listingId === "string" ? original.listingId : "";
      const onHandAfter = typeof original?.onHandAfter === "number" ? original.onHandAfter : NaN;
      const amountMinor = typeof original?.amountMinor === "number" ? original.amountMinor : NaN;
      const message = error instanceof Error ? error.message : "Amazon stok itme başarısız.";
      const { markAmazonListingFailed } = await import("@/lib/commerce/amazon-sync");
      const { liveAmazonPorts } = await import("@/lib/commerce/amazon-live");
      await markAmazonListingFailed(liveAmazonPorts(), { listingId, onHandAfter, amountMinor, message });
    },
  },
  async ({ event, step }) => {
    const data = event.data as {
      listingId?: unknown;
      storeId?: unknown;
      onHandAfter?: unknown;
      amountMinor?: unknown;
    };
    return step.run("push-amazon-stock", async () => {
      const { pushAmazonListingStock } = await import("@/lib/commerce/amazon-sync");
      const { liveAmazonPorts } = await import("@/lib/commerce/amazon-live");
      return pushAmazonListingStock(liveAmazonPorts(), {
        listingId: typeof data.listingId === "string" ? data.listingId : "",
        storeId: typeof data.storeId === "string" ? data.storeId : "",
        onHandAfter: typeof data.onHandAfter === "number" ? data.onHandAfter : NaN,
        amountMinor: typeof data.amountMinor === "number" ? data.amountMinor : NaN,
      });
    });
  },
);

export const amazonOrderPull = inngest.createFunction(
  {
    id: "amazon-order-pull",
    name: "Amazon sipariş çekme",
    triggers: [{ cron: "TZ=Europe/Istanbul */30 * * * *" }],
  },
  async ({ step }) => {
    return step.run("pull-amazon-orders", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { stores: 0, lines: 0, stockShort: 0 };
      }
      const { pullAmazonOrders } = await import("@/lib/commerce/amazon-sync");
      const { liveAmazonPorts } = await import("@/lib/commerce/amazon-live");
      return pullAmazonOrders(liveAmazonPorts());
    });
  },
);

export const commerceSubscriptionRenewal = inngest.createFunction(
  {
    id: "commerce-subscription-renewal",
    name: "Commerce lisans yenileme",
    triggers: [{ cron: "TZ=Europe/Istanbul 15 4 * * *" }],
  },
  async ({ step }) => {
    return step.run("renew-commerce-subscriptions", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { scanned: 0, charged: 0, pastDue: 0, canceled: 0, blockedConfig: 0 };
      }
      const { runCommerceSubscriptionRenewalScan } = await import("@/lib/commerce/subscription-renewal");
      return runCommerceSubscriptionRenewalScan();
    });
  },
);

export const commerceSubscriptionReminders = inngest.createFunction(
  {
    id: "commerce-subscription-reminders",
    name: "Commerce yenileme hatırlatma",
    triggers: [{ cron: "TZ=Europe/Istanbul 0 9 * * *" }],
  },
  async ({ step }) => {
    return step.run("send-commerce-subscription-reminders", async () => {
      const { runCommerceSubscriptionReminderScan } = await import("@/lib/commerce/subscription-reminders");
      return runCommerceSubscriptionReminderScan();
    });
  },
);

/** Her 15 dakika — PENDING pazaryeri ilanlarını fiyat ve stokla eşitler. */
export const commercePendingListingSync = inngest.createFunction(
  {
    id: "commerce-pending-listing-sync",
    name: "Pazaryeri ilan eşitleme",
    triggers: [{ cron: "TZ=Europe/Istanbul */15 * * * *" }],
  },
  async ({ step }) => {
    return step.run("sync-pending-channel-listings", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { scanned: 0, synced: 0, pending: 0, failed: 0 };
      }
      const { runPendingChannelListingSync } = await import("@/lib/commerce/pending-listing-sync");
      return runPendingChannelListingSync();
    });
  },
);

/** Her saat başı 20. dakika — kanal fiyatını son rakip beslemesine göre mühürler. */
export const commerceRepricerSweep = inngest.createFunction(
  {
    id: "commerce-repricer-sweep",
    name: "Kanal fiyat rekabet taraması",
    triggers: [{ cron: "TZ=Europe/Istanbul 20 * * * *" }],
  },
  async ({ step }) => {
    return step.run("sweep-channel-repricer", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { scanned: 0, applied: 0, alerts: 0 };
      }
      const { runRepricerSweep } = await import("@/lib/commerce/repricer-service");
      return runRepricerSweep();
    });
  },
);

/** Sabah 07:00 Europe/Istanbul — zarar kalkanı ve günlük kâr özeti. */
export const commerceDailyBrief = inngest.createFunction(
  {
    id: "commerce-daily-brief",
    name: "Commerce günlük kâr özeti",
    triggers: [{ cron: "TZ=Europe/Istanbul 0 7 * * *" }],
  },
  async ({ step }) => {
    return step.run("build-commerce-daily-briefs", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { stores: 0, created: 0, mailed: 0, skipped: 0 };
      }
      const { runCommerceDailyBriefScan } = await import("@/lib/commerce/daily-brief");
      return runCommerceDailyBriefScan();
    });
  },
);

export const weeklyOpportunityRadar = inngest.createFunction(
  {
    id: "weekly-opportunity-radar",
    name: "Haftalık fırsat radarı",
    triggers: [{ cron: "TZ=Europe/Istanbul 0 9 * * 1" }],
  },
  async ({ step }) => {
    return step.run("send-weekly-radar", async () => {
      const { runWeeklyOpportunityRadar } = await import("@/lib/jobs/weekly-radar");
      return runWeeklyOpportunityRadar();
    });
  },
);

/**
 * Faz 3 / S-01 — aylık kredi devri (her ayın 1'i 00:05 Europe/Istanbul).
 *
 * Devir **okuma anında** deterministik hesaplanır (`lib/tezgah/quota.ts` →
 * `tezgahRolloverCredits`); bu iş ikinci bakiye yazmaz, `tezgah_daily_quotas`
 * satırına kredi eklemez (aksi hâlde devir iki kez sayılırdı). Yalnız ölçüm,
 * sıfır kullanımlı satır temizliği ve doygunluk alarmı yapar.
 *
 * Kernel dikeyi import etmez: gerçek tarama `tezgah-rollover-hook` üzerinden
 * `lib/tezgah/credit-rollover` içindedir. Kanca bağlı değilse no-op döner.
 */
export const tezgahCreditRollover = inngest.createFunction(
  {
    id: "tezgah-credit-rollover",
    name: "Tezgâh aylık kredi devri",
    triggers: [{ cron: "TZ=Europe/Istanbul 5 0 1 * *" }],
  },
  async ({ step }) => {
    return step.run("measure-credit-rollover", async () => {
      const { notifyTezgahRolloverHook } = await import("@/lib/kernel/jobs/tezgah-rollover-hook");
      const result = await notifyTezgahRolloverHook();
      if (!result) {
        const { logEvent } = await import("@/lib/kernel/observability/log");
        logEvent({
          level: "info",
          event: "tezgah.credit.rollover.noop",
          reason: "hook_unregistered",
          applied: false,
        });
        return { skipped: true, reason: "hook_unregistered" };
      }
      return result;
    });
  },
);

/** Pazartesi 08:00 — süresi dolan ve 30 günden eski doğrulanan çağrı uyarısı. */
export const grantCatalogVerify = inngest.createFunction(
  {
    id: "grant-catalog-verify",
    name: "Hibe katalog doğrulama",
    triggers: [{ cron: "TZ=Europe/Istanbul 0 8 * * 1" }],
  },
  async ({ step }) => {
    return step.run("verify-grant-catalog", async () => {
      const { notifyGrantCatalogVerifyHook } = await import("@/lib/kernel/jobs/grant-maintenance-hook");
      const result = await notifyGrantCatalogVerifyHook();
      if (!result) {
        return { skipped: true, reason: "hook_unregistered" };
      }
      return result;
    });
  },
);

/** Her gün 08:30 — başvuru son tarihi 7, 3 ve 1 gün kala. */
export const hibeLifecycleReminders = inngest.createFunction(
  {
    id: "hibe-lifecycle-reminders",
    name: "Hibe yaşam döngüsü hatırlatması",
    triggers: [{ cron: "TZ=Europe/Istanbul 30 8 * * *" }],
  },
  async ({ step }) => {
    return step.run("remind-hibe-deadlines", async () => {
      const { notifyHibeLifecycleReminderHook } = await import("@/lib/kernel/jobs/grant-maintenance-hook");
      const result = await notifyHibeLifecycleReminderHook();
      if (!result) {
        return { skipped: true, reason: "hook_unregistered" };
      }
      return result;
    });
  },
);

/** 15 dakikada bir — süresi dolmuş hibe dosyası rezervini FAILED yapar. */
export const grantReservationSweep = inngest.createFunction(
  {
    id: "grant-reservation-ttl",
    name: "Hibe dosya rezervi süpürücü",
    triggers: [{ cron: "TZ=Europe/Istanbul */15 * * * *" }],
  },
  async ({ step }) => {
    return step.run("expire-grant-reservations", async () => {
      const { notifyGrantReservationSweepHook } = await import("@/lib/kernel/jobs/grant-maintenance-hook");
      const result = await notifyGrantReservationSweepHook();
      if (!result) {
        return { skipped: true, reason: "hook_unregistered" };
      }
      return result;
    });
  },
);

/**
 * Her gün 03:40 — 90 günden eski anonim `tetkik_reports` satırlarını siler.
 * Kernel dikeyi import etmez; gerçek silme `tetkik-cleanup-hook` üzerindedir.
 */
export const tetkikReportsCleanup = inngest.createFunction(
  {
    id: "tetkik-reports-cleanup",
    name: "Tetkik anonim rapor TTL temizliği",
    triggers: [{ cron: "TZ=Europe/Istanbul 40 3 * * *" }],
  },
  async ({ step }) => {
    return step.run("purge-expired-tetkik-reports", async () => {
      const { notifyTetkikReportsCleanupHook } = await import("@/lib/kernel/jobs/tetkik-cleanup-hook");
      const result = await notifyTetkikReportsCleanupHook();
      if (!result) {
        const { logEvent } = await import("@/lib/kernel/observability/log");
        logEvent({
          level: "info",
          event: "tetkik.reports.cleanup.noop",
          reason: "hook_unregistered",
        });
        return { skipped: true, reason: "hook_unregistered" };
      }
      return result;
    });
  },
);

/**
 * Her gün 04:10 — süresi 90 günü geçmiş kurumsal ilan başvurularını anonimleştirir (F1.6).
 * PII sabitleri `lib/sales/kurumsal-retention.ts` içindedir; puan/band satırı bozulmaz.
 */
export const kurumsalApplicationRetention = inngest.createFunction(
  {
    id: "kurumsal-application-retention",
    name: "Kurumsal başvuru 90 gün anonimleştirme",
    triggers: [{ cron: "TZ=Europe/Istanbul 10 4 * * *" }],
  },
  async ({ step }) => {
    return step.run("anonymize-expired-kurumsal-applications", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { skipped: true, reason: "database_unconfigured" };
      }
      const { anonymizeExpiredKurumsalApplications } = await import(
        "@/lib/sales/kurumsal-retention"
      );
      return anonymizeExpiredKurumsalApplications();
    });
  },
);

/**
 * Her gün 09:00 TRT — otonom B2B outreach kuyruğu (tek şalter: Tam Otonom).
 *
 * Saat **sabittir**: cron `0 6 * * *` UTC = 09:00 TRT. Türkiye 2016'dan beri
 * yaz saati uygulamıyor; UTC+3 sabittir. `sendHourTrt` ayarı şema uyumu için
 * durur ama bu işi hareket ettirmez — gönderim her zaman 09:00 TRT'dedir.
 *
 * Davranış:
 * - `OUTREACH_ENGINE_ENABLED` kapalıysa, gönderen veya `OUTREACH_UNSUBSCRIBE_SECRET`
 *   hazır değilse **tek mail atmadan, tek taslak üretmeden** temiz çıkar.
 * - Açıksa önce `APPROVED` kuyruktan en fazla `dailyLimit` (15–20) kadar alır.
 * - Onaylı satır günlük tavanı dolduramıyorsa havuzdan üç dikeyi dengeli seçer
 *   (`KURUMSAL`, `ETICARET`, `HIBE` round-robin) ve taslak üretir.
 * - `outreachDraftCopyIssue` + kurumsal adres + kara liste kapısını **tam** geçen
 *   taslaklar `outreach_auto_approve` mührüyle onaylanır; kapıdan geçemeyenler
 *   `PENDING_APPROVAL`'da kalır ve panelde admin incelemesinde görünür.
 * - Adımlar arasında `step.sleep` vardır: tek saatte 20 mail birden basmak
 *   sağlayıcı hız tavanını ve insan gibi görünme sınırını bozar.
 */
export const outreachDailySend = inngest.createFunction(
  {
    id: "outreach-daily-send",
    name: "Otonom B2B outreach gönderimi",
    triggers: [{ cron: "TZ=UTC 0 6 * * *" }],
  },
  async ({ step }) => {
    const gate = await step.run("read-outreach-gate", async () => {
      if (!process.env.DATABASE_URL?.trim()) {
        return { skip: true as const, reason: "database_unconfigured" };
      }
      const { readOutreachSettings } = await import("@/lib/kernel/outreach/load");
      const { readOutreachSender } = await import("@/lib/kernel/outreach/sender");
      const { readOutreachUnsubscribeSecret } = await import("@/lib/kernel/outreach/token");
      const settings = await readOutreachSettings();
      if (!settings.isEnabled) {
        return { skip: true as const, reason: "engine_disabled" };
      }
      const sender = readOutreachSender();
      if (!sender.ready) {
        return { skip: true as const, reason: "sender_unconfigured" };
      }
      if (!readOutreachUnsubscribeSecret()) {
        return { skip: true as const, reason: "unsubscribe_secret_missing" };
      }
      // Kalan kota: panelden saat içinde elle gönderim yapıldıysa tavan aşılmaz.
      const { getPrisma } = await import("@/lib/kernel/db");
      const { outreachDayStartUtc } = await import("@/lib/kernel/outreach/policy");
      const sentToday = await getPrisma().outreachCampaignDraft.count({
        where: { status: "SENT", sentAt: { gte: outreachDayStartUtc() } },
      });
      const remaining = Math.max(0, settings.dailyLimit - sentToday);
      if (remaining === 0) {
        return { skip: true as const, reason: "daily_limit_reached" };
      }
      return { skip: false as const, dailyLimit: settings.dailyLimit, remaining };
    });

    if (gate.skip) {
      const { logEvent } = await import("@/lib/kernel/observability/log");
      logEvent({
        level: "info",
        event: "outreach.cron.skipped",
        reason: gate.reason,
        applied: false,
      });
      return { skipped: true, reason: gate.reason, sent: 0 };
    }

    const actorUserId = process.env.SUPER_ADMIN_USER_ID?.trim() ?? "";
    const quota = Math.min(gate.remaining, 20);

    let ids = await step.run("list-approved-outreach", async () => {
      const { listApprovedOutreachIds } = await import("@/lib/kernel/outreach/write");
      // Kalan kota ile tavan daralır; hiçbir koşulda 20'yi aşmaz.
      return listApprovedOutreachIds(quota);
    });

    // Tam Otonom: onaylı kuyruk kotayı dolduramıyorsa havuzdan üret ve
    // metin kapısını tam geçen taslakları mühürle onayla. Aktör mührü
    // yazılamayacaksa üretim yapılmaz — sessiz onay yoktur.
    if (ids.length < quota) {
      await step.run("outreach-autonomy-fill", async () => {
        const { isSupabaseUserId } = await import("@/lib/kernel/auth/ids");
        if (!isSupabaseUserId(actorUserId)) {
          return { skipped: "actor_unconfigured" as const };
        }
        const { produceOutreachDraftsBalanced, autoApproveOutreachDrafts } = await import(
          "@/lib/kernel/outreach/write"
        );
        const produced = await produceOutreachDraftsBalanced({
          actorUserId,
          needed: quota - ids.length,
        });
        const approved = await autoApproveOutreachDrafts({
          actorUserId,
          limit: quota,
        });
        return { produced, approved };
      });
      ids = await step.run("list-approved-outreach-after-fill", async () => {
        const { listApprovedOutreachIds } = await import("@/lib/kernel/outreach/write");
        return listApprovedOutreachIds(quota);
      });
    }

    if (ids.length === 0) {
      const { logEvent } = await import("@/lib/kernel/observability/log");
      logEvent({
        level: "info",
        event: "outreach.cron.skipped",
        reason: "no_approved_drafts",
        applied: false,
      });
      return { skipped: true, reason: "no_approved_drafts", sent: 0 };
    }

    let sent = 0;
    let failed = 0;

    for (const [index, id] of ids.entries()) {
      if (index > 0) {
        // Sağlayıcı hız tavanı ve teslim edilebilirlik: adımlar arasında doğal gecikme.
        await step.sleep(`outreach-gap-${index}`, OUTREACH_STEP_GAP);
      }
      const outcome = await step.run(`send-outreach-${id}`, async () => {
        const { sendOneApprovedOutreach } = await import("@/lib/kernel/outreach/write");
        return sendOneApprovedOutreach({ id, actorUserId });
      });
      if (outcome.sent) {
        sent += 1;
      } else {
        failed += 1;
      }
    }

    const { logEvent } = await import("@/lib/kernel/observability/log");
    logEvent({
      level: sent > 0 ? "info" : "warn",
      event: "outreach.cron.done",
      reason: `sent=${sent} failed=${failed}`,
      applied: sent > 0,
    });
    return { skipped: false, considered: ids.length, sent, failed };
  },
);

/**
 * Her 10 dk — zamanı gelmiş, autoApproved sosyal taslakları yayınlar.
 * Vadesi gelen onaylı satır yoksa Tam Otonom üretim adımı rotasyondan
 * (Junior hariç 5 modül) paket üretir; doğrulamayı geçen satırlar aynı turda
 * yayınlanır, kalanı `DRAFT` + `last_error` ile insan onayında bekler.
 *
 * - `SOCIAL_AUTOPUBLISH_ENABLED` kapalıysa **tek platform çağrısı yok**.
 * - Günlük tavan (`SOCIAL_DAILY_LIMIT`, varsayılan 4) dolunca temiz çıkar.
 * - Adaylar tekil olaya bölünür; `socialPublishSingle` idempotent çalışır.
 */
export const socialPublishDue = inngest.createFunction(
  {
    id: "social-publish-due",
    name: "Sosyal otonom zamanlı yayın",
    // Saatlik tur (24/gün): günlük yayın tavanı 4, saatlik platform tavanı 1 iken
    // 10 dk'lık frekans (144/gün) boşa CPU ve tur gürültüsüydü (SM-01).
    triggers: [{ cron: "TZ=Europe/Istanbul 0 * * * *" }],
  },
  async ({ step }) => {
    const gate = await step.run("read-social-gate", async () => {
      const { readSocialAutopublishGate } = await import(
        "@/lib/kernel/jobs/social-publish-hook"
      );
      return readSocialAutopublishGate();
    });

    if (gate.skip) {
      const { logEvent } = await import("@/lib/kernel/observability/log");
      logEvent({
        level: "info",
        event: "social.cron.skipped",
        reason: gate.reason,
        applied: false,
      });
      return { skipped: true as const, reason: gate.reason, considered: 0, published: 0 };
    }

    // Tek şalter snapshot'ı: gate bir kez okur; özel gün, liste ve üretim adımları
    // aynı tur içinde `social_settings` tablosunu yeniden okumaz (SM-01).
    const switches = gate.switches;

    // Aktif özel gün varsa birleştirici taslak sağlanır (mükerrer mühür basılmaz;
    // mühür kontrolü model çağrısından **önce** yapılır). Satırlar insan onayı için
    // DRAFT doğar — otonom üretim kendiliğinden yayına çıkmaz.
    await step.run("ensure-special-day", async () => {
      const { ensureSpecialDayDraftsForAutopublish } = await import(
        "@/lib/kernel/jobs/social-publish-hook"
      );
      return ensureSpecialDayDraftsForAutopublish({ switches });
    });

    let ids = await step.run("list-due-social", async () => {
      const { listDueSocialIdsForAutopublish } = await import(
        "@/lib/kernel/jobs/social-publish-hook"
      );
      return listDueSocialIdsForAutopublish(Math.min(gate.remaining, 10), switches);
    });

    // Tam Otonom: vadesi gelen onaylı gönderi yoksa rotasyondan üret.
    // Üretim dört frenlidir: açık kanal, Gemini şalteri, bekleyen kuyruk yok,
    // günlük üretim tavanı. Yeni satırlar DRAFT + insan onayı ister.
    if (ids.length === 0) {
      await step.run("ensure-autonomous-module", async () => {
        const { ensureAutonomousModuleDraftsForAutopublish } = await import(
          "@/lib/kernel/jobs/social-publish-hook"
        );
        return ensureAutonomousModuleDraftsForAutopublish({ switches });
      });
      ids = await step.run("list-due-social-after-produce", async () => {
        const { listDueSocialIdsForAutopublish } = await import(
          "@/lib/kernel/jobs/social-publish-hook"
        );
        return listDueSocialIdsForAutopublish(Math.min(gate.remaining, 10), switches);
      });
    }

    if (ids.length === 0) {
      const { logEvent } = await import("@/lib/kernel/observability/log");
      logEvent({
        level: "info",
        event: "social.cron.skipped",
        reason: "no_due_drafts",
        applied: false,
      });
      return { skipped: true as const, reason: "no_due_drafts", considered: 0, published: 0 };
    }

    await step.sendEvent(
      "dispatch-social-publish-events",
      // Olay kimliği ve `data.attemptKey` tur penceresiyle sınırlıdır. Kalıcı
      // `social-publish:${id}` Inngest idempotency'sinde 24 saat kilitler ve
      // RETRY/PARTIAL satırın yeniden denemesi **hiç** çalışmazdı.
      ids.map((id) => buildSocialPublishRequestedEventPayload(id)),
    );

    return { skipped: false as const, considered: ids.length, published: 0, dispatched: ids.length };
  },
);

export const socialPublishSingle = inngest.createFunction(
  {
    id: "social-publish-single",
    name: "Sosyal otonom tekil yayın",
    /**
     * Idempotency `event.data.attemptKey` üzerinedir, `id` üzerine değil.
     * `event.data.id` olsaydı aynı satırın 24 saat içindeki her yeniden denemesi
     * Inngest tarafından sessizce yutulurdu; RETRY ve PARTIAL asla ilerlemezdi.
     */
    idempotency: "event.data.attemptKey",
    triggers: [{ event: SOCIAL_PUBLISH_REQUESTED_EVENT }],
  },
  async ({ event, step }) => {
    const id = String((event.data as { id?: string }).id ?? "").trim();
    if (!id) {
      return { skipped: true, reason: "missing_id", published: false };
    }

    const gate = await step.run("recheck-social-gate", async () => {
      const { readSocialAutopublishGate } = await import(
        "@/lib/kernel/jobs/social-publish-hook"
      );
      return readSocialAutopublishGate();
    });
    if (gate.skip) {
      return { skipped: true, reason: gate.reason, published: false };
    }

    const outcome = await step.run(`publish-social-${id}`, async () => {
      const { notifySocialPublishSingle } = await import(
        "@/lib/kernel/jobs/social-publish-hook"
      );
      // Gate bu turda zaten okundu: tekil yayın aynı snapshot ile çalışır,
      // `social_settings` ikinci kez okunmaz. Şalter kapatma araya girerse bir
      // sonraki recheck (yeni olay/tur) yakalar.
      return notifySocialPublishSingle(id, { switches: gate.switches });
    });

    // Ayrıntılı social.publish.ok/failed satırı publishSocialQueueItem içinde düşer.
    const { logEvent } = await import("@/lib/kernel/observability/log");
    logEvent({
      level: outcome.published ? "info" : "warn",
      event: "social.autopublish.step",
      reason: outcome.reason || outcome.skipped || outcome.status,
      purpose: outcome.status,
      applied: outcome.published,
      requestId: `autopublish:${id}`,
    });
    return outcome;
  },
);

/**
 * Her 15 dk — X mention poller (`X_BEARER_TOKEN`).
 * Bearer yoksa Inngest step'i, DB turu ve ağ çağrısı açılmaz; aynı mention.id ikinci kez satır açmaz.
 * X kanal şalteri (veya Gemini/L1 şalteri) kapalıysa `/2/users/me` dahil hiçbir
 * dış çağrı yapılmaz — şalter preflight'ta okunur (SM-05).
 */
export const socialXMentionsPoll = inngest.createFunction(
  {
    id: "social-x-mentions-poll",
    name: "Sosyal X mention poller",
    triggers: [{ cron: "TZ=Europe/Istanbul */15 * * * *" }],
  },
  async ({ step }) => {
    const hook = await import("@/lib/kernel/jobs/social-inbound-hook");
    const keySkip = hook.socialXMentionsKeyPreflight();
    if (keySkip) {
      return hook.socialXMentionsSkippedResult(keySkip);
    }
    // Şalter okuması async: anahtar var ama kanal kapalıysa step hiç açılmaz.
    const skipped = await hook.socialXMentionsPreflight();
    if (skipped) {
      return hook.socialXMentionsSkippedResult(skipped);
    }
    const outcome = await step.run("poll-x-mentions", async () => hook.runSocialXMentionsPoll());

    const { logEvent } = await import("@/lib/kernel/observability/log");
    if ("skipped" in outcome && outcome.skipped) {
      logEvent({
        level: "info",
        event: "social.x.mentions.skipped",
        reason: outcome.skipped,
        applied: false,
      });
      return outcome;
    }
    logEvent({
      level: outcome.ok ? "info" : "warn",
      event: outcome.ok ? "social.x.mentions.ok" : "social.x.mentions.failed",
      reason: outcome.ok
        ? `created=${outcome.created} replayed=${outcome.replayed} fetched=${outcome.fetched}`
        : outcome.reason,
      applied: outcome.ok && outcome.created > 0,
    });
    return outcome;
  },
);

/**
 * L1 otomatik yanıt — Meta webhook ince kaydı buraya atar.
 * Idempotency `event.data.inboundId`: aynı gelen kayıt için 24s Inngest kilidi (çift L1 yok).
 * Kanal/Gemini şalteri kapalıysa iş **model çağırmaz**; satır admin onayında bekler.
 *
 * `event.data.id` **kullanılmaz**: o anahtar `socialPublishSingle` sicilindedir ve
 * yayın yeniden denemesini 24 saat yutar (bkz. `social-desk.test.ts` mührü).
 */
export const socialAutoReplyRequested = inngest.createFunction(
  {
    id: "social-auto-reply-requested",
    name: "Sosyal L1 otomatik yanıt",
    idempotency: "event.data.inboundId",
    triggers: [{ event: INNGEST_EVENTS.SOCIAL_AUTO_REPLY_REQUESTED }],
  },
  async ({ event, step }) => {
    return step.run("process-social-auto-reply", async () => {
      const { processSocialInboundAutoReply } = await import(
        "@/lib/kernel/admin/social-inbound-write"
      );
      const data = event.data as { inboundId?: unknown };
      const inboundId = typeof data.inboundId === "string" ? data.inboundId : "";
      if (inboundId.length < 8) {
        return {
          id: inboundId,
          action: "skipped" as const,
          escalationReason: "none",
          detail: "invalid_id",
        };
      }
      return processSocialInboundAutoReply({ id: inboundId });
    });
  },
);

/**
 * Destek AI yanıt — webhook / web formu kuyruğa atar; LLM burada konuşur.
 * Idempotency threadId: aynı konuşma için 24s Inngest kilidi (çift L1 yok).
 */
export const supportReplyRequested = inngest.createFunction(
  {
    id: "support-reply-requested",
    name: "Destek AI yanıt",
    idempotency: "event.data.threadId",
    triggers: [{ event: INNGEST_EVENTS.SUPPORT_REPLY_REQUESTED }],
  },
  async ({ event, step }) => {
    return step.run("process-support-reply", async () => {
      const { processSupportReplyRequested } = await import(
        "@/lib/kernel/support/process"
      );
      const data = event.data as { threadId?: unknown; requestId?: unknown };
      const threadId = typeof data.threadId === "string" ? data.threadId : "";
      return processSupportReplyRequested({ threadId });
    });
  },
);

export const kernelInngestFunctions = [
  paytrClearingScan,
  paytrClearingSingle,
  ledgerReconciliationScan,
  escrowTimeoutScan,
  escrowRefundedNotify,
  escrowTtlApproachingScan,
  escrowTtlApproachingNotify,
  academyReceiptSend,
  trendyolStockPush,
  trendyolOrderPull,
  hepsiburadaStockPush,
  hepsiburadaOrderPull,
  n11StockPush,
  n11OrderPull,
  amazonStockPush,
  amazonOrderPull,
  commerceSubscriptionRenewal,
  commerceSubscriptionReminders,
  commercePendingListingSync,
  commerceRepricerSweep,
  commerceDailyBrief,
  weeklyOpportunityRadar,
  tezgahCreditRollover,
  grantCatalogVerify,
  grantReservationSweep,
  hibeLifecycleReminders,
  tetkikReportsCleanup,
  kurumsalApplicationRetention,
  outreachDailySend,
  socialPublishDue,
  socialPublishSingle,
  socialXMentionsPoll,
  socialAutoReplyRequested,
  supportReplyRequested,
];

export function inngestNotConfiguredResponse(requestId?: string) {
  return NextResponse.json(
    {
      ok: false,
      error: "Inngest Cloud anahtarları tanımlı değil. Yerel duman için INNGEST_DEV=1.",
      ...(requestId ? { requestId } : {}),
    },
    {
      status: 503,
      headers: requestId ? { [REQUEST_ID_HEADER]: requestId } : undefined,
    },
  );
}
