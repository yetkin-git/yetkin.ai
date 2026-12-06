#!/usr/bin/env tsx
import { resolve } from "node:path";
import dotenv from "dotenv";

async function main() {
  const [merchantOid, apply, ...extra] = process.argv.slice(2);
  if (!merchantOid || !/^[A-Za-z0-9]{1,64}$/u.test(merchantOid) || apply !== "--apply" || extra.length) {
    console.error("Kullanım: npx tsx --conditions=react-server scripts/ops-retry-guest-claim-mail.ts <merchantOid> --apply");
    process.exitCode = 2;
    return;
  }
  dotenv.config({ path: resolve(".env.local"), quiet: true });
  dotenv.config({ quiet: true });
  const { getPrisma } = await import("@/lib/kernel/db");
  const { retryGuestClaimMail } = await import("@/lib/tezgah/guest-claim-delivery");
  try {
    const result = await retryGuestClaimMail(merchantOid, { authorizedResend: true });
    console.log(`Misafir sipariş e-postası: ${result}`);
    if (result !== "sent") process.exitCode = 1;
  } finally {
    await getPrisma().$disconnect();
  }
}

void main().catch(() => {
  console.error("Misafir sipariş e-postası tekrar denenemedi.");
  process.exitCode = 1;
});
