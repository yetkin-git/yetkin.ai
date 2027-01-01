import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  evaluateRuntimeReadiness,
  formatRuntimeReadiness,
  runtimeReadinessExitCode,
} from "@/lib/kernel/jobs/runtime-readiness";
import { LIVE_BROADCAST_SHUTDOWN } from "@/lib/kernel/http/live-broadcast-shutdown";
import {
  extraProductionBlocks,
  formatFullRuntimeReadiness,
  inspectPaytrOps,
  inspectPostgresOps,
  inspectSafeDefaultOps,
  simulateHealthEnv,
} from "../../scripts/ops-runtime-readiness-lib";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("üretim runtime readiness (Inngest / PayTR)", () => {
  it("üretimde boş Inngest çifti bloğu ve çıkış 1", () => {
    const report = evaluateRuntimeReadiness({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://session/rail",
      INNGEST_EVENT_KEY: "",
      INNGEST_SIGNING_KEY: "",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
    });
    expect(report.inngest).toBe("unconfigured");
    expect(report.payments).toBe("configured");
    expect(report.inngestServeFailClosed).toBe(true);
    expect(report.productionBlocked).toBe(true);
    expect(report.blocking.some((row) => row.includes("INNGEST"))).toBe(true);
    expect(runtimeReadinessExitCode(report)).toBe(1);
    expect(formatRuntimeReadiness(report)).toContain("503");
  });

  it("üretimde dolu çift + PayTR üçlü bloğu kapatır", () => {
    const report = evaluateRuntimeReadiness({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://session/rail",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    });
    expect(report.inngest).toBe("configured");
    expect(report.inngestServeFailClosed).toBe(LIVE_BROADCAST_SHUTDOWN);
    expect(report.productionBlocked).toBe(false);
    expect(runtimeReadinessExitCode(report)).toBe(0);
  });

  it("üretimde PayTR üçlüsü boşken süreç bloğu açılmaz", () => {
    const report = evaluateRuntimeReadiness({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://session/rail",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    });
    expect(report.payments).toBe("unconfigured");
    expect(report.productionBlocked).toBe(false);
    expect(runtimeReadinessExitCode(report)).toBe(0);
    expect(report.liveDay0Warnings.some((row) => row.includes("PAYTR_MERCHANT_ID"))).toBe(true);
    expect(formatRuntimeReadiness(report)).toContain("unconfigured ≠ süreç down");
  });

  it("OUTBOUND_PUBLIC_IP eksik/geçersiz üretimde görünür uyarıdır; deploy bloğu değildir", () => {
    const base = {
      NODE_ENV: "production",
      DATABASE_URL: "postgres://session/rail",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    } as const;
    const missing = evaluateRuntimeReadiness(base);
    expect(missing.outboundPublicIp).toBe("missing");
    expect(missing.liveDay0Warnings.some((row) => row.includes("OUTBOUND_PUBLIC_IP"))).toBe(true);
    expect(missing.productionBlocked).toBe(false);
    expect(runtimeReadinessExitCode(missing)).toBe(0);
    expect(formatRuntimeReadiness(missing)).toContain("outboundPublicIp=missing");

    const privateIp = evaluateRuntimeReadiness({ ...base, OUTBOUND_PUBLIC_IP: "192.168.1.10" });
    expect(privateIp.outboundPublicIp).toBe("private");
    expect(privateIp.productionBlocked).toBe(false);

    const publicIp = evaluateRuntimeReadiness({ ...base, OUTBOUND_PUBLIC_IP: "85.105.141.10" });
    expect(publicIp.outboundPublicIp).toBe("configured");
    expect(publicIp.liveDay0Warnings.some((row) => row.includes("OUTBOUND_PUBLIC_IP"))).toBe(false);
  });

  it("geliştirmede boş anahtar çıkış 0; INNGEST_DEV olmadan serve kapalı", () => {
    const report = evaluateRuntimeReadiness({
      NODE_ENV: "development",
      DATABASE_URL: "",
      INNGEST_EVENT_KEY: "",
      INNGEST_SIGNING_KEY: "",
    });
    expect(report.productionBlocked).toBe(false);
    expect(report.inngestServeFailClosed).toBe(true);
    expect(runtimeReadinessExitCode(report)).toBe(0);
  });

  it("INNGEST_DEV geliştirmede serve açar; üretim kilidini açmaz", () => {
    const dev = evaluateRuntimeReadiness({
      NODE_ENV: "development",
      INNGEST_DEV: "1",
      INNGEST_EVENT_KEY: "",
      INNGEST_SIGNING_KEY: "",
    });
    expect(dev.inngest).toBe("unconfigured");
    expect(dev.inngestServeFailClosed).toBe(false);
    expect(runtimeReadinessExitCode(dev)).toBe(0);
    expect(formatRuntimeReadiness(dev)).toContain("üretim kilidini açmaz");

    const prod = evaluateRuntimeReadiness({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://session/rail",
      INNGEST_DEV: "1",
      INNGEST_EVENT_KEY: "",
      INNGEST_SIGNING_KEY: "",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
    });
    expect(prod.inngestServeFailClosed).toBe(true);
    expect(prod.productionBlocked).toBe(true);
  });

  it("SMTP boş üretim bloğu değildir", () => {
    const report = evaluateRuntimeReadiness({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://session/rail",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
    });
    expect(report.smtp).toBe("unconfigured");
    expect(report.devlabsPepper).toBe("unconfigured");
    expect(report.jwtHs256Fallback).toBe("unconfigured");
    expect(report.productionBlocked).toBe(false);
    expect(report.liveDay0Warnings.some((row) => row.includes("NOTICE_SMTP"))).toBe(true);
    expect(report.liveDay0Warnings.some((row) => row.includes("TRUSTED_PROXY_HOPS"))).toBe(true);
    expect(report.liveDay0Warnings.some((row) => row.includes("LIVE_BROADCAST_SHUTDOWN"))).toBe(
      LIVE_BROADCAST_SHUTDOWN,
    );
  });

  it("yüzey: ops betiği prebuild zincirinde üretim kapısıdır; sır basmaz", () => {
    const pkg = JSON.parse(readSrc("package.json")) as { scripts: Record<string, string> };
    expect(pkg.scripts["ops:runtime-readiness"]).toBe("tsx scripts/ops-runtime-readiness.ts");
    // Phase 2 tedavisi: readiness verify:prebuild zincirindedir — geliştirmede tablo basar
    // çıkış 0; yalnız NODE_ENV=production derlemesinde eksik env build hatasına döner
    // (env'siz prod deploy'un sessiz 503'ü build kapısında yakalanır).
    expect(pkg.scripts["verify:prebuild"]).toContain("ops:runtime-readiness");
    expect(pkg.scripts["build"]).toContain("verify:prebuild");
    const script = readSrc("scripts/ops-runtime-readiness.ts");
    expect(script).toContain("Sır basmaz");
    expect(script).toContain("§5.1");
    expect(script).not.toContain("INNGEST_SIGNING_KEY=");
    expect(script).toContain("formatFullRuntimeReadiness");
    expect(script).toContain("canlı DB ping atılmaz");
    const lib = readSrc("scripts/ops-runtime-readiness-lib.ts");
    expect(lib).toContain("OPS-1");
    expect(lib).toContain("OPS-4");
    expect(lib).toContain("OPS-5");
    expect(lib).toContain("session-mode");
    expect(lib).toContain("5432");
    expect(lib).toContain("6543");
    expect(lib).toContain("/api/payments/webhooks/paytr");
    expect(lib).toContain("/auth/callback");
    expect(lib).toContain("/sifre-yenile");
    expect(lib).toContain("DEVLABS_KEY_PEPPER");
    expect(lib).toContain("NOTICE_SMTP_HOST");
    expect(lib).toContain("in-process-single-node");
    expect(lib).toContain("checks.inngest");
    expect(lib).not.toContain("INNGEST_SIGNING_KEY=");
    expect(lib).not.toContain("PAYTR_MERCHANT_SALT=");
    expect(readSrc("instrumentation.ts")).not.toContain("ops.devlabs.pepper_unconfigured");
    expect(readSrc("instrumentation.ts")).toContain("ops.smtp.honest_skip");
    expect(readSrc("instrumentation.ts")).toContain("ops.proxy.trusted_hops");
    expect(readSrc("instrumentation.ts")).toContain("if (report.trustedProxyHops < 2)");
    expect(readSrc("instrumentation.ts")).not.toContain(
      'report.trustedProxyHops < 2 ? "warn" : "info"',
    );
  });
});

describe("ops:runtime-readiness Direct / PayTR / health ek sicili", () => {
  it("OPS-1: Direct :5432 session-mode geçer; runtime DATABASE_URL pooler :6543 serbest", () => {
    const ok = inspectPostgresOps({
      DATABASE_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      DIRECT_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
    });
    expect(ok.database.hostClass).toBe("supabase-direct");
    expect(ok.database.port).toBe(5432);
    expect(ok.database.sessionMode).toBe(true);
    expect(ok.database.okForDirectProtocol).toBe(true);
    expect(ok.direct.okForDirectProtocol).toBe(true);

    const pooler = inspectPostgresOps({
      DATABASE_URL:
        "postgresql://postgres.abcdefgh:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres",
    });
    expect(pooler.database.hostClass).toBe("supabase-pooler");
    expect(pooler.database.transactionModeForbidden).toBe(false);
    expect(pooler.database.sessionMode).toBe(false);
    expect(pooler.database.okForRuntime).toBe(true);
    expect(pooler.database.port).toBe(6543);

    const directPooler = inspectPostgresOps({
      DIRECT_URL:
        "postgresql://postgres.abcdefgh:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres",
    });
    expect(directPooler.direct.hostClass).toBe("forbidden-pooler");
    expect(directPooler.direct.transactionModeForbidden).toBe(true);
  });

  it("OPS-2: PayTR üçlü ve iFrame kök sınıfı; sır basılmaz", () => {
    const paytr = inspectPaytrOps({
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
      PAYTR_SANDBOX: "1",
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    });
    expect(paytr.triple).toBe("configured");
    expect(paytr.outboundPublicIp).toBe("missing");
    expect(inspectPaytrOps({ OUTBOUND_PUBLIC_IP: "85.105.141.10" }).outboundPublicIp).toBe("configured");
    expect(paytr.sandboxSet).toBe(true);
    expect(paytr.appUrlClass).toBe("localhost");
    expect(paytr.webhookPath).toBe("/api/payments/webhooks/paytr");
    const body = formatFullRuntimeReadiness({
      NODE_ENV: "development",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    }).body;
    expect(body).toContain("paytrWebhookPath=/api/payments/webhooks/paytr");
    expect(body).not.toContain("salt");
    expect(body).not.toContain("localhost:3000");
  });

  it("OPS-3: GET /api/health Inngest sicili ping atmadan simüle edilir", () => {
    const configured = simulateHealthEnv({
      DATABASE_URL: "postgres://session/rail",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
    });
    expect(configured.ping).toBe("skipped");
    expect(configured.checks.db).toBe("present-not-pinged");
    expect(configured.checks.inngest).toBe("configured");
    expect(configured.inngestServeFailClosed).toBe(false);

    const empty = simulateHealthEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://session/rail",
      INNGEST_EVENT_KEY: "",
      INNGEST_SIGNING_KEY: "",
    });
    expect(empty.checks.inngest).toBe("unconfigured");
    expect(empty.inngestServeFailClosed).toBe(true);
  });

  it("üretimde DIRECT_URL pooler / Vercel Direct DATABASE_URL ek bloğu basar; runtime pooler geçerlidir", () => {
    // Faz 2 (OPS-5): paylaşılan hız tavanı olmadan üretim temiz çıkmaz; bu test
    // DB sınıflandırmasını ölçer, bu yüzden Redis çifti dolu verilir.
    const SHARED_RATE_LIMIT = {
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
      RATE_LIMIT_REDIS_REST_TOKEN: "token",
    } as const;

    expect(
      extraProductionBlocks({
        NODE_ENV: "production",
        SUPER_ADMIN_USER_ID: "11111111-1111-4111-8111-111111111111",
        DATABASE_URL:
          "postgresql://postgres.abcdefgh:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres",
        ...SHARED_RATE_LIMIT,
      }),
    ).toEqual([]);

    expect(
      extraProductionBlocks({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://postgres:x@aws-0.pooler.supabase.com:6543/postgres",
      }).some((row) => row.includes("postgres.<project-ref>")),
    ).toBe(true);

    expect(
      extraProductionBlocks({
        NODE_ENV: "production",
        DIRECT_URL: "postgresql://postgres:x@aws-0.pooler.supabase.com:6543/postgres",
      }).some((row) => row.includes("6543")),
    ).toBe(true);

    expect(
      extraProductionBlocks({
        NODE_ENV: "production",
        VERCEL: "1",
        DATABASE_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      }).some((row) => row.includes("6543")),
    ).toBe(true);

    expect(
      extraProductionBlocks({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5432/yetkin_rail_lab",
      }).some((row) => row.includes("loopback")),
    ).toBe(true);

    const lab = formatFullRuntimeReadiness({
      NODE_ENV: "development",
      DATABASE_URL: "",
      INNGEST_EVENT_KEY: "",
      INNGEST_SIGNING_KEY: "",
    });
    expect(lab.exitCode).toBe(0);
    expect(lab.body).toContain("OPS-1");
    expect(lab.body).toContain("OPS-4");
    expect(lab.body).toContain("OPS-6");
    expect(lab.body).toContain("ops:ghost-wallet-holds");
    expect(lab.body).toContain("Merchant lab");
    expect(lab.body).toContain("devlabsPepper=dev-default");
    expect(lab.body).toContain("jwtFallback=jwks-only");
    expect(lab.body).toContain("noticeSmtp=honest-skip");
    expect(lab.body).toContain("authRedirects=/auth/callback /sifre-yenile");
    expect(lab.body).toContain("OPS-3 readiness env simülasyonu");
    expect(lab.body).toContain("in-process-single-node");
    expect(lab.body).toContain("beklenen mod");
    expect(lab.body).not.toContain("sessiz delik");
    expect(lab.body).not.toContain("VERCEL algılandı");
  });

  it("OPS-4/5: pepper üretim bloğu; SMTP/JWT boş nakit 503 değildir; sır ve origin basılmaz", () => {
    expect(
      extraProductionBlocks({
        NODE_ENV: "production",
        PAYTR_MERCHANT_ID: "id",
        PAYTR_MERCHANT_KEY: "key",
        PAYTR_MERCHANT_SALT: "salt",
        NEXT_PUBLIC_APP_URL: "https://rail.example",
      }).some((row) => row.includes("PAYTR_WEBHOOK_IP_ALLOWLIST")),
    ).toBe(false);

    const missingPepper = extraProductionBlocks({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
      NEXT_PUBLIC_APP_URL: "https://rail.example",
    });
    expect(missingPepper.some((row) => row.includes("DEVLABS_KEY_PEPPER"))).toBe(false);

    const ready = formatFullRuntimeReadiness({
      NODE_ENV: "production",
      SUPER_ADMIN_USER_ID: "11111111-1111-4111-8111-111111111111",
      DATABASE_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      DIRECT_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
      NEXT_PUBLIC_APP_URL: "https://rail.example",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      DEVLABS_KEY_PEPPER: "unit-test-pepper",
      PAYTR_WEBHOOK_IP_ALLOWLIST: "203.0.113.10",
      // Faz 2 (OPS-5): üretimde paylaşılan hız tavanı zorunlu; aksi hâlde build düşer.
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
      RATE_LIMIT_REDIS_REST_TOKEN: "token",
    });
    expect(ready.report.productionBlocked).toBe(false);
    expect(ready.report.devlabsPepper).toBe("configured");
    expect(ready.report.smtp).toBe("unconfigured");
    expect(ready.report.jwtHs256Fallback).toBe("unconfigured");
    expect(ready.exitCode).toBe(0);
    expect(ready.body).toContain("devlabsPepper=configured");
    expect(ready.body).not.toContain("unit-test-pepper");
    expect(ready.body).not.toContain("rail.example");
    expect(ready.body).not.toContain("salt");

    const smtpPartial = inspectSafeDefaultOps({
      NOTICE_SMTP_HOST: "smtp.example.test",
    });
    expect(smtpPartial.noticeSmtp.mode).toBe("partial");
    expect(smtpPartial.jwtFallback).toBe("jwks-only");
    expect(smtpPartial.railDronOrigins).toBe("native-no-cors");
    expect(smtpPartial.rateLimitStore).toBe("in-process-single-node");

    const vercel = inspectSafeDefaultOps({ VERCEL: "1" });
    expect(vercel.hosting).toBe("vercel");
    const vercelBody = formatFullRuntimeReadiness({
      NODE_ENV: "development",
      VERCEL: "1",
    }).body;
    expect(vercelBody).toContain("VERCEL algılandı");
    expect(vercelBody).toContain("sessiz delik");
    expect(vercelBody).not.toContain("smtp.example.test");
  });

  it("paylaşılan hız tavanı Vercel uyarısını kapatır; eksik Redis üretimde derlemeyi düşürür", () => {
    const shared = inspectSafeDefaultOps({
      VERCEL: "1",
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
      RATE_LIMIT_REDIS_REST_TOKEN: "token",
    });
    expect(shared.rateLimitStore).toBe("redis-rest");
    const body = formatFullRuntimeReadiness({
      NODE_ENV: "development",
      VERCEL: "1",
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
      RATE_LIMIT_REDIS_REST_TOKEN: "token",
    }).body;
    expect(body).toContain("rateLimitStore=redis-rest");
    expect(body).toContain("paylaşılan depo");
    expect(body).not.toContain("VERCEL algılandı");
    expect(body).not.toContain("sessiz delik");
    expect(body).not.toContain("example.upstash.io");

    expect(
      inspectSafeDefaultOps({ RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io" }).rateLimitStore,
    ).toBe("fail-closed-partial");

    const vercelProdBase = {
      NODE_ENV: "production",
      VERCEL: "1",
      SUPER_ADMIN_USER_ID: "11111111-1111-4111-8111-111111111111",
      DATABASE_URL:
        "postgresql://postgres.abcdefgh:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres",
      DIRECT_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
      NEXT_PUBLIC_APP_URL: "https://rail.example",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    };

    // Faz 2 (OPS-5): üretimde eksik çift artık engelleyicidir. Sessiz süreç-içi
    // sayaç, Vercel'de gerçek limiti "limit × örnek" yapıyordu.
    const missingRedis = formatFullRuntimeReadiness(vercelProdBase);
    expect(missingRedis.extraBlocking.some((row) => row.includes("RATE_LIMIT_REDIS_REST"))).toBe(
      true,
    );
    expect(missingRedis.exitCode).toBe(1);
    expect(missingRedis.body).toContain("sessiz delik");
    expect(missingRedis.body).not.toContain("example.upstash.io");

    // Kısmi çift: build düşer, çalışma zamanı fail-closed (503).
    const partialRedis = formatFullRuntimeReadiness({
      ...vercelProdBase,
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
    });
    expect(partialRedis.extraBlocking.some((row) => row.includes("RATE_LIMIT_REDIS_REST"))).toBe(
      true,
    );
    expect(partialRedis.exitCode).toBe(1);
    expect(partialRedis.body).toContain("birlikte dolu olmalı");
    expect(partialRedis.body).not.toContain("example.upstash.io");

    // Kısmi çift kabul bayrağıyla da açılmaz: yalnız tam çift yeterlidir.
    const partialAck = formatFullRuntimeReadiness({
      ...vercelProdBase,
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
      RATE_LIMIT_SINGLE_NODE_ACK: "1",
    });
    expect(partialAck.exitCode).toBe(1);

    const open = extraProductionBlocks({
      ...vercelProdBase,
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
      RATE_LIMIT_REDIS_REST_TOKEN: "token",
    });
    expect(open.some((row) => row.includes("RATE_LIMIT_REDIS_REST"))).toBe(false);

    // Vercel KV entegrasyonu: RATE_LIMIT boşken tam KV çifti OPS-5'i açar.
    const kvFallback = formatFullRuntimeReadiness({
      ...vercelProdBase,
      KV_REST_API_URL: "https://kv.example.upstash.io",
      KV_REST_API_TOKEN: "kv-token",
    });
    expect(kvFallback.exitCode).toBe(0);
    expect(kvFallback.extraBlocking.some((row) => row.includes("RATE_LIMIT_REDIS_REST"))).toBe(
      false,
    );
    expect(inspectSafeDefaultOps({
      ...vercelProdBase,
      KV_REST_API_URL: "https://kv.example.upstash.io",
      KV_REST_API_TOKEN: "kv-token",
    }).rateLimitStore).toBe("redis-rest");

    // Kısmi KV üretimde build düşürür; RATE_LIMIT kısmi + KV dolu da düşer.
    const kvPartial = formatFullRuntimeReadiness({
      ...vercelProdBase,
      KV_REST_API_URL: "https://kv.example.upstash.io",
    });
    expect(kvPartial.exitCode).toBe(1);
    const mixedPartial = formatFullRuntimeReadiness({
      ...vercelProdBase,
      RATE_LIMIT_REDIS_REST_URL: "https://example.upstash.io",
      KV_REST_API_URL: "https://kv.example.upstash.io",
      KV_REST_API_TOKEN: "kv-token",
    });
    expect(mixedPartial.exitCode).toBe(1);
  });

  it("OPS-5: tek süreç kabulü yalnız adı konmuş bayrakla ve Vercel dışında geçer", () => {
    const singleNodeAck = (env: Record<string, string | undefined>): boolean =>
      inspectSafeDefaultOps(env).rateLimitSingleNodeAck;

    expect(singleNodeAck({})).toBe(false);
    expect(singleNodeAck({ RATE_LIMIT_SINGLE_NODE_ACK: "1" })).toBe(true);
    // Vercel Production'da replica sayısı sabit değildir; kabul sayılmaz.
    expect(
      singleNodeAck({ RATE_LIMIT_SINGLE_NODE_ACK: "1", VERCEL_ENV: "production" }),
    ).toBe(false);

    const selfHosted = extraProductionBlocks({
      NODE_ENV: "production",
      SUPER_ADMIN_USER_ID: "11111111-1111-4111-8111-111111111111",
      DATABASE_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      DIRECT_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    });
    expect(selfHosted.some((row) => row.includes("RATE_LIMIT_REDIS_REST"))).toBe(true);

    const selfHostedAcked = extraProductionBlocks({
      NODE_ENV: "production",
      RATE_LIMIT_SINGLE_NODE_ACK: "1",
      SUPER_ADMIN_USER_ID: "11111111-1111-4111-8111-111111111111",
      DATABASE_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      DIRECT_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    });
    expect(selfHostedAcked.some((row) => row.includes("RATE_LIMIT_REDIS_REST"))).toBe(false);

    // Vercel Production'da bayrak bloklamayı açmaz.
    const vercelAcked = extraProductionBlocks({
      VERCEL_ENV: "production",
      RATE_LIMIT_SINGLE_NODE_ACK: "1",
      SUPER_ADMIN_USER_ID: "11111111-1111-4111-8111-111111111111",
      NEXT_PUBLIC_MEDIA_BASE_URL: "https://cdn.yetkin.ai",
      DATABASE_URL:
        "postgresql://postgres.abcdefgh:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres",
      DIRECT_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres",
      INNGEST_EVENT_KEY: "evt",
      INNGEST_SIGNING_KEY: "sign",
      PAYTR_MERCHANT_ID: "id",
      PAYTR_MERCHANT_KEY: "key",
      PAYTR_MERCHANT_SALT: "salt",
      NEXT_PUBLIC_APP_URL: "https://rail.example",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    });
    expect(vercelAcked.some((row) => row.includes("RATE_LIMIT_REDIS_REST"))).toBe(true);
  });

  it("geliştirme ve test ortamları OPS-5 kapısından etkilenmez", () => {
    for (const env of [{ NODE_ENV: "development" }, { NODE_ENV: "test" }, {}]) {
      expect(
        extraProductionBlocks(env).some((row) => row.includes("RATE_LIMIT_REDIS_REST")),
      ).toBe(false);
    }
    expect(formatFullRuntimeReadiness({ NODE_ENV: "test" }).exitCode).toBe(0);
  });

  it("Vercel Production medya CDN kökü ister; Preview ve geçerli https kök bloklamaz", () => {
    const mediaBlocked = (env: Record<string, string | undefined>): boolean =>
      extraProductionBlocks({ NODE_ENV: "production", ...env }).some((row) =>
        row.includes("NEXT_PUBLIC_MEDIA_BASE_URL"),
      );

    expect(mediaBlocked({ VERCEL_ENV: "production" })).toBe(true);
    expect(mediaBlocked({ VERCEL_ENV: "production", NEXT_PUBLIC_MEDIA_BASE_URL: "" })).toBe(true);
    expect(
      mediaBlocked({
        VERCEL_ENV: "production",
        NEXT_PUBLIC_MEDIA_BASE_URL: "https://cdn.yetkin.ai/media",
      }),
    ).toBe(true);
    expect(
      mediaBlocked({ VERCEL_ENV: "production", NEXT_PUBLIC_MEDIA_BASE_URL: "http://cdn.yetkin.ai" }),
    ).toBe(true);
    expect(
      mediaBlocked({ VERCEL_ENV: "production", NEXT_PUBLIC_MEDIA_BASE_URL: "https://cdn.yetkin.ai" }),
    ).toBe(false);
    expect(
      mediaBlocked({ VERCEL_ENV: "production", NEXT_PUBLIC_MEDIA_BASE_URL: "https://cdn.yetkin.ai/" }),
    ).toBe(false);
    expect(mediaBlocked({ VERCEL_ENV: "preview" })).toBe(false);
    expect(mediaBlocked({})).toBe(false);
  });

  it("NODE_ENV atanmamış build alt sürecinde de Vercel Production medya kapısı çalışır", () => {
    const mediaRows = (env: Record<string, string | undefined>): string[] =>
      extraProductionBlocks(env).filter((row) => row.includes("NEXT_PUBLIC_MEDIA_BASE_URL"));

    expect(mediaRows({ VERCEL_ENV: "production" })).toHaveLength(1);
    expect(
      mediaRows({ VERCEL_ENV: "production", NEXT_PUBLIC_MEDIA_BASE_URL: "http://cdn.yetkin.ai" }),
    ).toHaveLength(1);
    expect(
      mediaRows({ VERCEL_ENV: "production", NEXT_PUBLIC_MEDIA_BASE_URL: "https://cdn.yetkin.ai" }),
    ).toEqual([]);
    expect(mediaRows({ VERCEL_ENV: "preview" })).toEqual([]);
    expect(mediaRows({})).toEqual([]);
  });

  it("T-03: üretimde SUPER_ADMIN_USER_ID boşsa engelleyici; Vercel Production da üretim sayılır", () => {
    const superAdminRows = (env: Record<string, string | undefined>): string[] =>
      extraProductionBlocks(env).filter((row) => row.includes("SUPER_ADMIN_USER_ID"));

    expect(superAdminRows({ NODE_ENV: "production" })).toHaveLength(1);
    expect(superAdminRows({ NODE_ENV: "production", SUPER_ADMIN_USER_ID: "  " })).toHaveLength(1);
    expect(superAdminRows({ VERCEL_ENV: "production" })).toHaveLength(1);
    expect(
      superAdminRows({
        NODE_ENV: "production",
        SUPER_ADMIN_USER_ID: "11111111-1111-4111-8111-111111111111",
      }),
    ).toEqual([]);
    expect(superAdminRows({ NODE_ENV: "development" })).toEqual([]);
    expect(superAdminRows({ VERCEL_ENV: "preview" })).toEqual([]);

    const body = formatFullRuntimeReadiness({ NODE_ENV: "production" }).body;
    expect(body).toContain("uuid-unset");
    expect(body).not.toContain("kanonik e-posta varsayılanı ayrı kapıdır");
  });
});
