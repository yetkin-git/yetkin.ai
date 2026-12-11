#!/usr/bin/env tsx
/**
 * Tezgâh barındırma paketleri (`tezgah/hosted-basit|standart|kurumsal`) için
 * idempotent `PriceCatalogEntry` upsert betiği.
 *
 * Super Admin tarafından elle güncellenmiş satırların (`updated_by IS NOT NULL`)
 * tutarı korunur. Sır basmaz.
 *
 *   npx tsx scripts/ops-seed-tezgah-hosted-catalog.ts
 */

import { resolve } from "node:path";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { catalogOpenableUnit } from "@/lib/kernel/admin/catalog-write";
import { HOSTED_SITE_CATALOG_MODULE } from "@/lib/tezgah/hosting/plans";

dotenv.config({ path: resolve(process.cwd(), ".env.local") });
dotenv.config({ path: resolve(process.cwd(), ".env") });

export const TEZGAH_HOSTED_CATALOG_SEEDS = [
  { id: "cat_tezgah_hosted_basit", unitKey: "hosted-basit", seedAmountMinor: 19_900 },
  { id: "cat_tezgah_hosted_standart", unitKey: "hosted-standart", seedAmountMinor: 39_900 },
  { id: "cat_tezgah_hosted_kurumsal", unitKey: "hosted-kurumsal", seedAmountMinor: 79_900 },
] as const;

function withPgLibpqSslCompat(url: string): string {
  if (/[?&]uselibpqcompat=/i.test(url)) {
    return url;
  }
  return url.includes("?") ? `${url}&uselibpqcompat=true` : `${url}?uselibpqcompat=true`;
}

async function main(): Promise<void> {
  const url = (process.env.DATABASE_URL ?? process.env.DIRECT_URL)?.trim();
  if (!url) {
    throw new Error("DATABASE_URL veya DIRECT_URL tanımlı değil.");
  }

  const pool = new Pool({
    connectionString: withPgLibpqSslCompat(url),
    max: 4,
    connectionTimeoutMillis: 15_000,
  });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    for (const seed of TEZGAH_HOSTED_CATALOG_SEEDS) {
      const spec = catalogOpenableUnit(HOSTED_SITE_CATALOG_MODULE, seed.unitKey);
      if (!spec) {
        throw new Error(`Katalog tanımı bulunamadı: ${HOSTED_SITE_CATALOG_MODULE}/${seed.unitKey}`);
      }

      const existing = await prisma.priceCatalogEntry.findUnique({
        where: {
          moduleKey_unitKey: {
            moduleKey: spec.moduleKey,
            unitKey: spec.unitKey,
          },
        },
        select: { updatedBy: true, amountMinor: true },
      });

      const amountMinor =
        existing?.updatedBy != null ? existing.amountMinor : seed.seedAmountMinor;

      const row = await prisma.priceCatalogEntry.upsert({
        where: {
          moduleKey_unitKey: {
            moduleKey: spec.moduleKey,
            unitKey: spec.unitKey,
          },
        },
        create: {
          id: seed.id,
          moduleKey: spec.moduleKey,
          unitKey: spec.unitKey,
          unitType: spec.unitType,
          amountMinor: seed.seedAmountMinor,
          currencyCode: spec.currencyCode,
          isActive: true,
          minMinor: spec.minMinor,
          maxMinor: spec.maxMinor,
          description: spec.description,
        },
        update: {
          amountMinor,
          currencyCode: spec.currencyCode,
          isActive: true,
          minMinor: spec.minMinor,
          maxMinor: spec.maxMinor,
          description: spec.description,
        },
        select: {
          id: true,
          moduleKey: true,
          unitKey: true,
          amountMinor: true,
          currencyCode: true,
          isActive: true,
          minMinor: true,
          maxMinor: true,
          updatedBy: true,
        },
      });

      process.stdout.write(
        `OK ${row.moduleKey}/${row.unitKey}: amountMinor=${row.amountMinor} ${row.currencyCode} active=${row.isActive} band=[${row.minMinor},${row.maxMinor}] preservedAdmin=${row.updatedBy != null}\n`,
      );
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`tezgah hosted catalog seed failed: ${message}\n`);
  process.exit(1);
});
