import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  SUPER_ADMIN_AUDIT_ACTIONS,
  planRoomFlagAudit,
  planSuperAdminAuditInsert,
} from "@/lib/kernel/admin/audit-log";

const ENV_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

describe("süper yönetici günlüğü", () => {
  it("yalnız ortam UUID’si eşleşince satır planlar", () => {
    expect(
      planSuperAdminAuditInsert(
        {
          actorUserId: ENV_ID,
          action: "catalog_publish",
          target: "ai-temel",
          detail: "Yayında. gerekçe yeter",
        },
        ENV_ID,
      ),
    ).toEqual({
      actorUserId: ENV_ID,
      action: "catalog_publish",
      target: "ai-temel",
      detail: "Yayında. gerekçe yeter",
    });
    expect(
      planSuperAdminAuditInsert(
        {
          actorUserId: OTHER_ID,
          action: "manual_refund",
          target: OTHER_ID,
          detail: "refundedMinor=0",
        },
        ENV_ID,
      ),
    ).toBeNull();
    expect(
      planSuperAdminAuditInsert(
        {
          actorUserId: ENV_ID,
          action: "license_grant",
          target: "user:course",
          detail: "ai-temel",
        },
        "not-a-uuid",
      ),
    ).toBeNull();
    expect(
      planRoomFlagAudit({ actorUserId: ENV_ID, roomId: "ornek-kapali", open: false }, ENV_ID),
    ).toMatchObject({ action: "room_flag", target: "ornek-kapali", detail: "closed" });
  });

  it("tablo append-only ve eylem listesi SQL ile aynıdır", () => {
    const sql = [
      read("prisma/migrations/20261102160000_super_admin_audit_log/migration.sql"),
      read("prisma/migrations/20261104121000_super_admin_audit_certificate_and_price/migration.sql"),
    ].join("\n");
    const b2b = read("prisma/migrations/20261115213000_b2b_outbound_engine/migration.sql");
    const bind = read("prisma/migrations/20261120223000_ai_product_model_settings/migration.sql");
    // İşveren doğrulaması `employer_verify` eylemini ekler; kısıt son hâli burada.
    const employer = read(
      "prisma/migrations/20261124190000_super_admin_audit_employer_verify/migration.sql",
    );
    // Faz 2 lead iş akışı `offer_request_status` eylemini ekler.
    const offerStatus = read(
      "prisma/migrations/20261126020000_super_admin_audit_offer_request_status/migration.sql",
    );
    // Otonom outreach motoru `outreach_switch`, `outreach_draft`, `outreach_send` ekler.
    const outreach = read("prisma/migrations/20261127210000_outreach_engine/migration.sql");
    // Hedef listesi içe aktarma `outreach_import` eylemini ekler.
    const outreachImport = read("prisma/migrations/20261127223000_outreach_import_audit/migration.sql");
    // Sosyal masa T3 `social.publish` / `social.edit` eylemlerini ekler.
    const socialResilience = read(
      "prisma/migrations/20261129140000_social_resilience_t3/migration.sql",
    );
    // T4 kuyruk arşivi `social.archive` eylemini ekler.
    const socialArchive = read(
      "prisma/migrations/20261129180000_social_queue_archived/migration.sql",
    );
    // R-04 otonom yayın `social.publish.auto` eylemini ekler.
    const socialAutoAudit = read(
      "prisma/migrations/20261129210000_social_external_id_and_auto_audit/migration.sql",
    );
    // Destek masası `support.draft` / `support.send` / `support.close` / `support.ignore`.
    const supportAudit = read(
      "prisma/migrations/20261129220000_support_threads/migration.sql",
    );
    // Canlı şalterler + L1/L2: `social.settings` / `social.reply.auto` / `social.reply.admin`.
    const socialSettingsAudit = read(
      "prisma/migrations/20261129233000_social_settings_and_l1_l2/migration.sql",
    );
    // Tezgâh Hosted Sites Super Admin ürün muafiyeti.
    const tezgahHostingAudit = read(
      "prisma/migrations/20261208140000_tezgah_hosting_admin_audit/migration.sql",
    );
    // Lisans sapması heal / fulfill.
    const licenseGapHealAudit = read(
      "prisma/migrations/20261214100000_license_gap_heal_audit/migration.sql",
    );
    // Tam Otonom outreach `outreach_auto_approve` eylemini ekler.
    const outreachAutoApproveAudit = read(
      "prisma/migrations/20261220120000_outreach_auto_approve/migration.sql",
    );
    const actionSql = `${sql}\n${b2b.slice(b2b.lastIndexOf("super_admin_audit_logs_action_known"))}\n${bind.slice(bind.lastIndexOf("super_admin_audit_logs_action_known"))}\n${employer}\n${offerStatus}\n${outreach.slice(outreach.lastIndexOf("super_admin_audit_logs_action_known"))}\n${outreachImport}\n${socialResilience}\n${socialArchive}\n${socialAutoAudit}\n${supportAudit}\n${socialSettingsAudit}\n${tezgahHostingAudit}\n${licenseGapHealAudit}\n${outreachAutoApproveAudit}`;
    for (const action of SUPER_ADMIN_AUDIT_ACTIONS) {
      expect(actionSql).toContain(`'${action}'`);
    }
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("social.publish");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("social.publish.auto");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("social.edit");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("social.archive");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("license_gap_heal");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("support.draft");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("support.send");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("support.close");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("support.ignore");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("tezgah.hosting.publish");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("tezgah.hosting.domain");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("tezgah.hosting.revise");
    expect(socialAutoAudit).toContain("VARCHAR(500)");
    expect(socialAutoAudit).toContain("external_post_id");
    expect(sql).toContain("BEFORE UPDATE OR DELETE");
    expect(sql).toContain("super_admin_audit_logs is append-only");
    expect(sql).not.toContain("CREATE TYPE");

    const schema = read("prisma/schema/kernel.prisma");
    const model = schema.slice(schema.indexOf("model SuperAdminAuditLog"));
    const body = model.slice(0, model.indexOf("model CheckoutPriceLock"));
    expect(body).toContain('@@map("super_admin_audit_logs")');
    expect(body).not.toContain("updatedAt");
    expect(body).not.toContain("role");

    const writer = read("lib/kernel/admin/audit-log.ts");
    expect(writer).not.toContain(".update(");
    expect(writer).not.toContain(".delete(");
    expect(read("lib/kernel/admin/prisma-course-publish.ts")).toContain('action: "catalog_publish"');
    expect(read("lib/kernel/admin/prisma-catalog-write.ts")).toContain('action: "catalog_price"');
    expect(read("app/api/(kernel)/admin/ops/certificate-revoke/route.ts")).toContain(
      'action: "certificate_revoke"',
    );
    expect(read("lib/kernel/payments/prisma-wallet-card-refund.ts")).toContain('action: "manual_refund"');
    expect(read("scripts/ops-super-admin-academy-grant-lib.ts")).toContain('action: "license_grant"');
    expect(read("lib/academy/prisma-store.ts")).toContain('action: "license_grant"');
    expect(read("lib/kernel/admin/room-flag-audit.ts")).toContain('action: "room_flag"');
    expect(read("scripts/ops-super-admin-room-flag-lib.ts")).toContain("appendRoomFlagAudit");
    expect(read("lib/kernel/auth/super-admin.ts")).toContain("SUPER_ADMIN_USER_ID");
  });
});
