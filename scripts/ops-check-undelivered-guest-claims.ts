#!/usr/bin/env tsx
/**
 * Eski misafir siparişleri — yalnız okuma.
 * user_id dolu, claim_delivered_at boş, misafir izi (e-posta veya claim token) olan satırlar.
 * E-posta, kullanıcı kimliği, token ve merchant oid yazdırılmaz.
 *
 *   npx tsx scripts/ops-check-undelivered-guest-claims.ts
 *   npx tsx scripts/ops-check-undelivered-guest-claims.ts --json
 */

import { resolve } from "node:path";
import dotenv from "dotenv";
import { connectOpsDmlClient } from "./ops-pg-direct-client";

const ROOT = process.cwd();

dotenv.config({ path: resolve(ROOT, ".env.local") });
dotenv.config({ path: resolve(ROOT, ".env") });

type UndeliveredGuestClaimRow = {
  id: string;
  status: string;
  purpose: string;
  claimTokenUsed: boolean;
};

function fail(message: string): never {
  console.error(`ops:check-undelivered-guest-claims BAŞARISIZ: ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const json = process.argv.slice(2).includes("--json");
  const session = await connectOpsDmlClient();
  try {
    const columns = await session.client.query<{ column_name: string }>(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'payment_orders'
        AND column_name = 'claim_delivered_at'
    `);
    if (columns.rowCount === 0) {
      fail("payment_orders.claim_delivered_at yok. Önce 20261206020000_guest_claim_delivery uygulanmalı.");
    }

    const result = await session.client.query<{
      id: string;
      status: string;
      purpose: string;
      claim_token_used: boolean;
    }>(`
      SELECT id,
             status::text AS status,
             purpose,
             claim_token_used_at IS NOT NULL AS claim_token_used
      FROM payment_orders
      WHERE user_id IS NOT NULL
        AND claim_delivered_at IS NULL
        AND (guest_email IS NOT NULL OR claim_token IS NOT NULL)
      ORDER BY created_at ASC, id ASC
    `);

    const rows: UndeliveredGuestClaimRow[] = result.rows.map((row) => ({
      id: row.id,
      status: row.status,
      purpose: row.purpose,
      claimTokenUsed: row.claim_token_used,
    }));
    const byStatus: Record<string, number> = {};
    for (const row of rows) {
      byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    }

    console.log(
      `ops:check-undelivered-guest-claims — ${rows.length} sipariş · user_id dolu · claim_delivered_at boş · (${session.via})`,
    );
    if (json) {
      console.log(JSON.stringify({ total: rows.length, byStatus, rows }, null, 2));
    } else if (rows.length === 0) {
      console.log("Etkilenen sipariş yok.");
    } else {
      console.log("durum dağılımı: " + Object.entries(byStatus).map(([status, count]) => `${status}=${count}`).join(", "));
      for (const row of rows) {
        console.log(`${row.id}\t${row.status}\tpurpose=${row.purpose}\tclaimTokenUsed=${row.claimTokenUsed}`);
      }
    }
    console.log("ops:check-undelivered-guest-claims OK — yazma yok.");
  } finally {
    await session.client.end();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  fail(message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted-url]"));
});
