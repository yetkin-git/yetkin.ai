#!/usr/bin/env tsx
/**
 * Kamu fiyat vitrini paket satırları için idempotent `PriceCatalogEntry` upsert.
 *
 * Kapsam: commerce (starter/growth/scale), tezgah (pro/credit-pack/grant-dossier),
 * hibe (dossier/agency), career (yetkincv-exam), kurumsal (job-screening-pack).
 *
 * `commerce/agency` tohum dışı bırakılır: checkout yolu yok; çoklu mağaza
 * ihtiyacı Scale (sınırsız mağaza) planı veya teklif formu ile karşılanır.
 *
 * Güvenlik kuralı: Super Admin dokunmuş (`updatedBy` dolu) veya halihazırda aktif
 * tutarı olan satır **ezilmez**. Yalnız eksik veya pasif/sıfır tutarlı satırlar
 * lansman tutarıyla tamamlanır.
 *
 *   npm run ops:seed-public-vitrine-catalog
 */

import { resolve } from "node:path";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { catalogOpenableUnit } from "@/lib/kernel/admin/catalog-write";

dotenv.config({ path: resolve(process.cwd(), ".env.local") });
dotenv.config({ path: resolve(process.cwd(), ".env") });

/** Yerel lansman anlığıyla uyumlu varsayılan tutarlar (kuruş). */
export const PUBLIC_VITRINE_CATALOG_SEEDS = [
  { id: "cat_commerce_starter", moduleKey: "commerce", unitKey: "starter", seedAmountMinor: 199_000 },
  { id: "cat_commerce_growth", moduleKey: "commerce", unitKey: "growth", seedAmountMinor: 399_000 },
  { id: "cat_commerce_scale", moduleKey: "commerce", unitKey: "scale", seedAmountMinor: 799_000 },
  // commerce/agency: tohum edilmez (V3/V4 — checkout yok; Scale kapsar).
  { id: "cat_tezgah_pro", moduleKey: "tezgah", unitKey: "pro", seedAmountMinor: 59_000 },
  { id: "cat_tezgah_credit_pack", moduleKey: "tezgah", unitKey: "credit-pack", seedAmountMinor: 19_000 },
  { id: "cat_tezgah_grant_dossier", moduleKey: "tezgah", unitKey: "grant-dossier", seedAmountMinor: 149_000 },
  { id: "cat_hibe_dossier", moduleKey: "hibe", unitKey: "dossier", seedAmountMinor: 149_000 },
  { id: "cat_hibe_agency", moduleKey: "hibe", unitKey: "agency", seedAmountMinor: 499_000 },
  { id: "cat_career_yetkincv_exam", moduleKey: "career", unitKey: "yetkincv-exam", seedAmountMinor: 29_000 },
  {
    id: "cat_kurumsal_job_screening_pack",
    moduleKey: "kurumsal",
    unitKey: "job-screening-pack",
    seedAmountMinor: 290_000,
  },
] as const;

function withPgLibpqSslCompat(url: string): string {
  if (/[?&]uselibpqcompat=/i.test(url)) {
    return url;
  }
  return url.includes("?") ? `${url}&uselibpqcompat=true` : `${url}?uselibpqcompat=true`;
}

function shouldPreserveExisting(row: {
  updatedBy: string | null;
  isActive: boolean;
  amountMinor: number;
}): boolean {
  if (row.updatedBy != null) {
    return true;
  }
  return row.isActive && row.amountMinor > 0;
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
    for (const seed of PUBLIC_VITRINE_CATALOG_SEEDS) {
      const spec = catalogOpenableUnit(seed.moduleKey, seed.unitKey);
      if (!spec) {
        throw new Error(`Katalog tanımı bulunamadı: ${seed.moduleKey}/${seed.unitKey}`);
      }

      const existing = await prisma.priceCatalogEntry.findUnique({
        where: {
          moduleKey_unitKey: {
            moduleKey: spec.moduleKey,
            unitKey: spec.unitKey,
          },
        },
        select: {
          id: true,
          updatedBy: true,
          amountMinor: true,
          isActive: true,
          currencyCode: true,
          minMinor: true,
          maxMinor: true,
        },
      });

      if (existing && shouldPreserveExisting(existing)) {
        process.stdout.write(
          `SKIP ${spec.moduleKey}/${spec.unitKey}: amountMinor=${existing.amountMinor} ${existing.currencyCode} active=${existing.isActive} preservedAdmin=${existing.updatedBy != null}\n`,
        );
        continue;
      }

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
          amountMinor: seed.seedAmountMinor,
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
        `OK ${row.moduleKey}/${row.unitKey}: amountMinor=${row.amountMinor} ${row.currencyCode} active=${row.isActive} band=[${row.minMinor},${row.maxMinor}] action=${existing ? "filled" : "created"}\n`,
      );
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`public vitrine catalog seed failed: ${message}\n`);
  process.exit(1);
});
