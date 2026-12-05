import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  expectedPrismaMigrations,
  listSqlSealFiles,
  assertHostedApplyTargetUrl,
  hostedApplyForbidsLabStub,
  inspectHostedApplyDiskPlan,
  isHostedSupabaseDirectUrl,
  isLabLoopbackUrl,
} from "../../scripts/ops-migrate-lib";
import { cashIntegrityEqual } from "../../scripts/ops-pg-backup-restore-lib";
import { parseAnomalyListCliArgs } from "../../scripts/ops-list-payment-anomalies-lib";
import { parseRevokeCliArgs } from "../../scripts/ops-revoke-academy-certificate-lib";
import { isPaytrSandboxEnabled } from "@/lib/kernel/payments/paytr/checkout";
import { SEN_VOICE } from "@/lib/copy/sen-voice";
import { RAIL_IS_COPY } from "../../apps/rail-is/src/ui/copy";

const ROOT = process.cwd();

function readSrc(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

describe("saha pilotu — hosted apply disk planı", () => {
  it("Prisma klasörleri diskten türer; on beş SQL kilitlidir; ops:migrate lab stub basmaz", () => {
    const sealed = expectedPrismaMigrations(ROOT);
    expect(sealed).toContain("20261005093000_junior_paytr_grade_switch");
    expect(sealed).toContain("20261005140000_junior_progress_quiz_mode");
    expect(sealed).toContain("20261005160000_junior_guardian_consent");
    const sqlFiles = listSqlSealFiles(join(ROOT, "supabase", "migrations"));
    expect(sqlFiles).toContain("20261005160000_junior_yearly_price_seed.sql");
    expect(sqlFiles).toContain("20261005190000_vitrine_catalog_publish.sql");
    // Sayı diske bağlıdır; yeni mühür dosyası eklendiğinde test sayıyı takip eder.
    expect(sqlFiles.length).toBeGreaterThanOrEqual(16);
    const plan = inspectHostedApplyDiskPlan(ROOT);
    expect(plan.issues).toEqual([]);
    expect(plan.prismaFolders).toEqual([...sealed]);
    expect(plan.sqlFiles).toEqual(sqlFiles);
    expect(
      hostedApplyForbidsLabStub(
        readSrc("scripts/ops-migrate.ts"),
        readSrc("scripts/ops-lab-postgres.ts"),
      ),
    ).toEqual([]);
    expect(readSrc("scripts/ops-hosted-apply-preflight.ts")).toContain("assertHostedApplyTargetUrl");
    expect(readSrc("scripts/ops-hosted-apply-preflight.ts")).not.toContain("ensureLabAuthSchema");
    expect(readSrc("scripts/ops-hosted-apply-preflight.ts")).not.toContain("resetLabPublicSchema");
  });

  it("hosted Direct URL lab loopback'u reddeder; pooler yasak", () => {
    expect(isHostedSupabaseDirectUrl("postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres")).toBe(
      true,
    );
    expect(isLabLoopbackUrl("postgresql://postgres:postgres@127.0.0.1:5432/yetkin_rail_lab")).toBe(true);
    expect(
      isHostedSupabaseDirectUrl("postgresql://postgres:postgres@127.0.0.1:5432/yetkin_rail_lab"),
    ).toBe(false);
    expect(() =>
      assertHostedApplyTargetUrl("postgresql://postgres:postgres@127.0.0.1:5432/yetkin_rail_lab"),
    ).toThrow(/lab loopback/);
    expect(() =>
      assertHostedApplyTargetUrl(
        "postgresql://postgres:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres",
      ),
    ).toThrow(/havuz/);
  });
});

describe("saha pilotu — iptal CLI ve yedek sapması", () => {
  it("revoke CLI hash+gerekçe ister; kamu iptali yoktur", () => {
    expect("error" in parseRevokeCliArgs([])).toBe(true);
    const short = parseRevokeCliArgs(["--hash", "abc"]);
    expect("error" in short && short.error.includes("Hash")).toBe(true);
    const missingReason = parseRevokeCliArgs(["--hash", "deadbeefdeadbeef"]);
    expect("error" in missingReason && missingReason.error.includes("--reason")).toBe(true);
    expect(parseRevokeCliArgs(["--hash", "deadbeefdeadbeef", "--reason", "sahte belge gerekçesi"])).toEqual({
      hash: "deadbeefdeadbeef",
      reason: "sahte belge gerekçesi",
    });
    expect(readSrc("scripts/ops-revoke-academy-certificate.ts")).toContain("runOperatorCertificateRevoke");
    expect(readSrc("scripts/ops-revoke-academy-certificate-lib.ts")).toContain("revokeAcademyCertificate");
    expect(readSrc("lib/academy/certificate-lifecycle.ts")).toContain("Kamuya açık iptal yoktur");
    expect(readSrc("app/api/(kernel)/admin/ops/certificate-revoke/route.ts")).toContain(
      'export const auth = "admin"',
    );
    expect(readSrc("scripts/ops-list-payment-anomalies.ts")).toContain("listPaymentAnomalies");
    expect(parseAnomalyListCliArgs(["--limit", "20"]).limit).toBe(20);
  });

  it("nakit anlık görüntü sapmasını yakalar", () => {
    const left = {
      ledgerCount: 2,
      ledgerIdempotencyKeys: ["a", "b"],
      idempotencyCount: 1,
      idempotencySlots: ["u\t/r\tk"],
      anomalyCount: 1,
      anomalyRequestIds: ["req-1"],
      walletCount: 1,
      walletSumMinor: 100,
    };
    expect(cashIntegrityEqual(left, { ...left })).toEqual([]);
    expect(
      cashIntegrityEqual(left, { ...left, ledgerCount: 3, ledgerIdempotencyKeys: ["a", "b", "c"] }),
    ).not.toEqual([]);
    expect(cashIntegrityEqual(left, { ...left, anomalyRequestIds: ["req-2"] })).toContain(
      "payment_anomalies.request_id sapması",
    );
  });
});

describe("saha pilotu — PayTR sandbox ve usta kopyası", () => {
  it("PAYTR_SANDBOX=1 test_mode; mock bakiyeye düşmez", () => {
    expect(isPaytrSandboxEnabled({ PAYTR_SANDBOX: "1" })).toBe(true);
    expect(isPaytrSandboxEnabled({ PAYTR_SANDBOX: "" })).toBe(false);
    expect(readSrc("components/kernel/wallet-top-up-form.tsx")).toContain("sandboxHint");
    expect(readSrc("components/kernel/wallet-top-up-form.tsx")).toContain("sandboxMode");
    expect(readSrc("app/(kernel)/cuzdan/page.tsx")).toContain("isPaytrSandboxEnabled");
    expect(readSrc("app/api/(kernel)/wallet/top-up/route.ts")).toContain("sandboxMode");
    expect(readSrc("lib/kernel/payments/paytr/webhook-settle.ts")).toContain("recordPaymentAnomaly");
    expect(readSrc(".env.example")).toContain('PAYTR_SANDBOX="1"');
    expect(readSrc(".env.example")).toContain("ops:list-payment-anomalies");
  });

  it("kazandın / bakiyen arttı yok; freeze metni usta yüzeyinde durur", () => {
    const ustaSurfaces = [
      readSrc("lib/copy/sen-voice/freelancer.ts"),
      readSrc("lib/copy/sen-voice/dashboard.ts"),
      readSrc("lib/copy/sen-voice/notice.ts"),
      readSrc("apps/rail-is/src/ui/copy.ts"),
      readSrc("components/freelancer/contract-actions.tsx"),
      readSrc("components/freelancer/delivery-hero-card.tsx"),
    ].join("\n");
    expect(ustaSurfaces.toLocaleLowerCase("tr")).not.toContain("kazandın");
    expect(ustaSurfaces.toLocaleLowerCase("tr")).not.toContain("bakiyen arttı");
    expect(ustaSurfaces).not.toContain("Aktarılıyor");
    expect(readSrc("lib/copy/sen-voice/ux.ts")).not.toContain("İşi onayla ve");
    expect(readSrc("lib/copy/sen-voice/ux.ts").toLocaleLowerCase("tr")).not.toContain(
      "bakiyen arttı",
    );
    expect(SEN_VOICE.ux.bridge.bidAccepted.title.toLocaleLowerCase("tr")).not.toContain("kazandın");
    expect(SEN_VOICE.freelancer.actions.freezeBanner).toContain("para hareketi oluşmaz");
    expect(SEN_VOICE.ux.bridge.released.body).toContain("para hareketi oluşmaz");
    expect(SEN_VOICE.ux.delivery.releaseFrozen("₺10,00")).toContain("para hareketi oluşmaz");
    expect(RAIL_IS_COPY.release.hint).toContain("cüzdanına yazılmaz");
    expect(readSrc("components/freelancer/escrow-hold-steps.tsx")).not.toContain("freezeBanner");
    expect(readSrc("components/freelancer/delivery-hero-card.tsx")).toContain("freezeBanner");
  });
});
