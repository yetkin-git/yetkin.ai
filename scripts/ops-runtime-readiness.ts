#!/usr/bin/env tsx
/**
 * Üretim Inngest / PayTR webhook 503-kör kalmasın diye env sicili.
 * Sır basmaz. `verify:prebuild` zincirindedir — geliştirmede tablo basar çıkış 0;
 * NODE_ENV=production derlemesinde (Vercel build) eksik env build hatasına döner.
 *
 *   npm run ops:runtime-readiness
 *
 * Üretimde (NODE_ENV=production) Inngest çifti, PayTR üçlüsü,
 * DATABASE_URL boşsa, ya da DIRECT_URL havuz /
 * Vercel'de Direct DATABASE_URL / PayTR sandbox-mock / localhost APP_URL duruyorsa çıkış 1.
 * RATE_LIMIT_REDIS_REST_* veya KV_REST_API_* (OPS-5, Faz 2): üretimde bir çift
 * tam dolu olmalı (RATE_LIMIT öncelikli; boşsa KV yedek). Eksik veya kısmi çift
 * **build hatasıdır** (çıkış 1): boşken sayaç süreç-içidir ve Vercel'de gerçek
 * limit = limit × örnek olur. Test ve geliştirme ortamları bu kapıdan etkilenmez.
 * DEVLABS_KEY_PEPPER donmuş oda; üretim bloğu değildir.
 * Geliştirmede tablo basılır, çıkış 0. DATABASE_URL transaction pooler :6543,
 * DIRECT_URL Direct :5432 ve Super Admin health ile aynı Inngest env sicili simüle edilir;
 * kamu /api/health bileşen basmaz, canlı DB ping atılmaz.
 */

import { resolve } from "node:path";
import dotenv from "dotenv";
import { formatFullRuntimeReadiness } from "./ops-runtime-readiness-lib";

const ROOT = process.cwd();
dotenv.config({ path: resolve(ROOT, ".env.local") });
dotenv.config({ path: resolve(ROOT, ".env") });

const { body, exitCode } = formatFullRuntimeReadiness(process.env);

if (exitCode !== 0) {
  console.error(`ops:runtime-readiness BAŞARISIZ:\n${body}`);
  console.error("Runbook: .system_docs/OPS_RUNBOOK.md §5.1 503 çıkış");
  process.exit(1);
}

console.log(`ops:runtime-readiness:\n${body}`);
