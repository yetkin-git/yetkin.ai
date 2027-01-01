import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("health ve gözlem yüzeyi", () => {
  it("health rotası phase: 11 taşımaz; Prisma ping ve 503 basar", () => {
    const route = readSrc("app/api/(kernel)/health/route.ts");
    const probe = readSrc("lib/kernel/health/probe.ts");
    const runtimeProbe = readSrc("lib/kernel/health/runtime-probe.ts");
    const live = readSrc("app/api/(kernel)/health/live/route.ts");
    const admin = readSrc("app/api/(kernel)/admin/health/route.ts");
    expect(route).not.toContain('phase: "11"');
    expect(route).not.toContain("phase");
    expect(probe).not.toContain('phase: "11"');
    expect(probe).toContain("SELECT 1");
    expect(probe).toContain("503");
    expect(probe).toContain("HEALTH_PROBE");
    expect(probe).toContain('"readiness"');
    expect(probe).toContain("checks.payments");
    expect(probe).toContain("unconfigured");
    expect(probe).toContain("INNGEST_EVENT_KEY");
    expect(probe).toContain("PAYTR_MERCHANT_SALT");
    expect(runtimeProbe).toContain("pingPrisma");
    expect(runtimeProbe).toContain("pingRuntimePool");
    expect(runtimeProbe).toContain("ensurePrismaQueryEngine");
    expect(runtimeProbe).toContain("refreshPrismaConnection");
    expect(route).toContain("resolveRequestId");
    expect(route).toContain('buildV1OkBody({ status: "ok" }, requestId)');
    expect(route).not.toContain("const data =");
    expect(live).toContain("probeLiveness");
    expect(live).toContain('buildV1OkBody({ status: "ok" }, requestId)');
    expect(live).not.toContain("checks: result.body.checks");
    expect(admin).toContain("requireSuperAdmin");
    expect(admin).toContain("checks: result.body.checks");
    expect(readSrc("lib/kernel/health/probe.ts")).toContain("HEALTH_PROBE_LIVE");
    expect(readSrc("lib/kernel/health/probe.ts")).toContain("areReadinessDependenciesReady");
  });

  it("nakit ve kritik mutasyon yolları requestId + logEvent taşır", () => {
    const files = [
      "app/api/(kernel)/wallet/top-up/route.ts",
      "app/api/(kernel)/payments/webhooks/paytr/route.ts",
      "app/api/academy/courses/[id]/purchase/route.ts",
      "app/api/freelancer/jobs/[id]/accept/route.ts",
      "lib/kernel/jobs/inngest.ts",
    ];
    for (const file of files) {
      const source = readSrc(file);
      expect(source, file).toContain("logEvent");
      expect(source, file).toMatch(/requestId/);
    }
    expect(readSrc("app/api/_gone/[...path]/route.ts")).toContain("frozenRoomGone");
  });
});
