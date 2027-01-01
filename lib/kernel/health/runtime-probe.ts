import "server-only";

import {
  ensurePrismaQueryEngine,
  getPrisma,
  pingRuntimePool,
  refreshPrismaConnection,
} from "@/lib/kernel/db";
import {
  HEALTH_DB_PING_TIMEOUT_MS,
  pingPrisma,
  probeReadiness,
  type HealthProbeResult,
} from "@/lib/kernel/health/probe";

/** Uygulama içi readiness probing tek yerde: kamu health ve admin ayrıntısı aynı ölçümü paylaşır. */
export async function probeRuntimeReadiness(): Promise<HealthProbeResult> {
  return probeReadiness({
    databaseUrl: process.env.DATABASE_URL,
    env: process.env,
    pingDb: async () => {
      try {
        await pingRuntimePool(HEALTH_DB_PING_TIMEOUT_MS);
      } catch {
        await refreshPrismaConnection();
        await pingRuntimePool(HEALTH_DB_PING_TIMEOUT_MS);
      }
      if (!(await ensurePrismaQueryEngine())) {
        throw new Error("prisma_engine_not_ready");
      }
      try {
        await pingPrisma(getPrisma());
      } catch {
        await refreshPrismaConnection();
        await pingRuntimePool(HEALTH_DB_PING_TIMEOUT_MS);
        if (!(await ensurePrismaQueryEngine())) {
          throw new Error("prisma_engine_not_ready");
        }
        await pingPrisma(getPrisma());
      }
    },
  });
}
