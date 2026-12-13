/**
 * Feed satırlarını SupplierCatalogItem'a upsert eder.
 * (supplierId, externalSku) tekil. Feed'de olmayan ACTIVE satırlar STALE olur.
 * availableQty yalnız ayna stoktur; approvedStockQty dokunulmaz.
 */

import { randomUUID } from "node:crypto";
import { getPrisma } from "@/lib/kernel/db";
import type { SupplierFeedRow } from "@/lib/commerce/supplier/types";
import { supplierContentHash } from "@/lib/commerce/supplier/validate";

export type SupplierSyncResult = {
  upserted: number;
  stale: number;
  seenSkus: string[];
};

export async function upsertSupplierFeedRows(
  supplierId: string,
  rows: readonly SupplierFeedRow[],
  now: Date = new Date(),
): Promise<SupplierSyncResult> {
  const prisma = getPrisma();
  const seen = new Set<string>();
  let upserted = 0;

  for (const row of rows) {
    seen.add(row.externalSku);
    const contentHash = supplierContentHash(row);
    await prisma.supplierCatalogItem.upsert({
      where: {
        supplierId_externalSku: { supplierId, externalSku: row.externalSku },
      },
      create: {
        id: randomUUID(),
        supplierId,
        externalSku: row.externalSku,
        barcode: row.barcode,
        title: row.title,
        description: row.description,
        category: row.category,
        attributesJson: row.attributes,
        imageUrlsJson: row.imageUrls,
        wholesaleMinor: row.wholesaleMinor,
        msrpMinor: row.msrpMinor,
        availableQty: row.availableQty,
        desiGrams: row.desiGrams,
        vatBps: row.vatBps,
        status: "ACTIVE",
        contentHash,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
      update: {
        barcode: row.barcode,
        title: row.title,
        description: row.description,
        category: row.category,
        attributesJson: row.attributes,
        imageUrlsJson: row.imageUrls,
        wholesaleMinor: row.wholesaleMinor,
        msrpMinor: row.msrpMinor,
        availableQty: row.availableQty,
        desiGrams: row.desiGrams,
        vatBps: row.vatBps,
        status: "ACTIVE",
        contentHash,
        lastSeenAt: now,
        updatedAt: now,
      },
    });
    upserted += 1;
  }

  const staleResult = await prisma.supplierCatalogItem.updateMany({
    where: {
      supplierId,
      status: "ACTIVE",
      externalSku: { notIn: [...seen] },
    },
    data: { status: "STALE", updatedAt: now },
  });

  await prisma.supplierProfile.update({
    where: { id: supplierId },
    data: { lastSyncedAt: now, updatedAt: now },
  });

  return {
    upserted,
    stale: staleResult.count,
    seenSkus: [...seen],
  };
}

/** Saf birim test: STALE kümesini hesaplar (DB yok). */
export function computeStaleSkus(
  existingActiveSkus: readonly string[],
  feedSkus: readonly string[],
): string[] {
  const seen = new Set(feedSkus);
  return existingActiveSkus.filter((sku) => !seen.has(sku));
}
