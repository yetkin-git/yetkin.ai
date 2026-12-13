/**
 * Tedarikçi ayna stok çekimi.
 * availableQty yenilenir; approvedStockQty üzerine asla yazılmaz.
 * İsteğe bağlı INBOUND_DRAFT — satıcı onayıyla merkez stok yükselir.
 */

import "server-only";

import { randomUUID } from "node:crypto";
import { enforcePlanFeature } from "@/lib/commerce/plan-guard";
import { commerceFail, type CommerceResult } from "@/lib/commerce/types";
import { getPrisma } from "@/lib/kernel/db";
import { effectiveApprovedQty } from "@/lib/commerce/stock-sync";

const MISSING_STORE = "Mağaza bulunamadı.";

export type StockMirrorSyncBody = {
  /** Belirli link; yoksa mağazadaki tüm ACTIVE ürün bağlantıları. */
  linkId?: string;
  /** true ise ayna adedi kadar INBOUND_DRAFT açar (onay bekler). */
  createInboundDraft?: boolean;
};

export function parseStockMirrorBody(raw: unknown):
  | { ok: true; value: StockMirrorSyncBody }
  | { ok: false; error: string } {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "İstek geçersiz." };
  }
  const body = raw as Record<string, unknown>;
  let linkId: string | undefined;
  if (body.linkId != null) {
    if (typeof body.linkId !== "string" || !body.linkId.trim() || body.linkId.trim().length > 64) {
      return { ok: false, error: "Bağlantı kimliği geçersiz." };
    }
    linkId = body.linkId.trim();
  }
  const createInboundDraft = body.createInboundDraft === true;
  return { ok: true, value: { linkId, createInboundDraft } };
}

async function ownedStore(userId: string, storeId: string) {
  return getPrisma().commerceStore.findFirst({
    where: { id: storeId, ownerUserId: userId },
    select: { id: true },
  });
}

/**
 * Ayna stok yenile: katalog `availableQty` okunur, `lastStockSyncAt` basılır.
 * `approvedStockQty` dokunulmaz. İstenirse INBOUND_DRAFT açılır.
 */
export async function syncSupplierStockMirror(
  userId: string,
  storeId: string,
  raw: unknown,
): Promise<
  CommerceResult<{
    synced: number;
    draftsCreated: number;
    links: Array<{
      linkId: string;
      productId: string | null;
      availableQty: number;
      draftId: string | null;
    }>;
  }>
> {
  const denied = await enforcePlanFeature(userId, storeId, "supplierBridge");
  if (denied) {
    return denied;
  }
  const store = await ownedStore(userId, storeId);
  if (!store) {
    return commerceFail(404, MISSING_STORE);
  }
  const parsed = parseStockMirrorBody(raw);
  if (!parsed.ok) {
    return commerceFail(422, parsed.error);
  }

  const prisma = getPrisma();
  const links = await prisma.storeSupplierLink.findMany({
    where: {
      storeId,
      status: "ACTIVE",
      catalogItemId: { not: null },
      ...(parsed.value.linkId ? { id: parsed.value.linkId } : {}),
      commerceProductId: { not: null },
    },
    include: {
      catalogItem: { select: { id: true, availableQty: true, status: true } },
      product: {
        select: {
          id: true,
          approvedStockQty: true,
          variants: { select: { onHandQty: true } },
        },
      },
    },
  });

  if (parsed.value.linkId && links.length === 0) {
    return commerceFail(404, "Tedarikçi bağlantısı bulunamadı.");
  }

  const now = new Date();
  const results: Array<{
    linkId: string;
    productId: string | null;
    availableQty: number;
    draftId: string | null;
  }> = [];
  let draftsCreated = 0;

  for (const link of links) {
    const availableQty = link.catalogItem?.availableQty ?? 0;
    await prisma.storeSupplierLink.update({
      where: { id: link.id },
      data: { lastStockSyncAt: now, updatedAt: now },
    });

    let draftId: string | null = null;
    const product = link.product;
    if (parsed.value.createInboundDraft && product && availableQty > 0) {
      const open = await prisma.stockLedger.findFirst({
        where: { productId: product.id, type: "INBOUND_DRAFT", settledBy: { is: null } },
        select: { id: true },
      });
      if (!open) {
        const approved = effectiveApprovedQty(product.approvedStockQty, product.variants);
        try {
          const row = await prisma.stockLedger.create({
            data: {
              id: randomUUID(),
              storeId,
              productId: product.id,
              actorUserId: userId,
              type: "INBOUND_DRAFT",
              channel: "OWN_STORE",
              quantity: availableQty,
              stockAfter: approved,
              note: `supplier-mirror:${link.id}`,
              idempotencyKey: `supplier-mirror-draft:${link.id}:${now.toISOString().slice(0, 13)}`,
            },
          });
          draftId = row.id;
          draftsCreated += 1;
        } catch {
          // Aynı saat diliminde tekrar çekimde tekil anahtar çakışması — approvedStockQty dokunulmaz.
        }
      }
    }

    results.push({
      linkId: link.id,
      productId: product?.id ?? link.commerceProductId,
      availableQty,
      draftId,
    });
  }

  return {
    ok: true,
    data: {
      synced: results.length,
      draftsCreated,
      links: results,
    },
  };
}
