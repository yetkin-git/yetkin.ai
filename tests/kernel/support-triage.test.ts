import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decideSupportReply } from "@/lib/kernel/support/decide";
import {
  classifySupportEscalation,
  detectSupportLoop,
  fingerprintSupportBody,
  matchHumanRequest,
  matchSensitiveRequest,
  triageSupportInbound,
} from "@/lib/kernel/support/triage";
import { SUPPORT_LOOP_MARKER, SUPPORT_OUTBOUND_HEADERS } from "@/lib/kernel/support/types";
import { HTTP_RATE_LIMITS, matchEdgeRateLimit } from "@/lib/kernel/security/http-rate-limit";
import { RLS_FORCE_TABLES } from "@/lib/kernel/security/rls-policy-registry";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";
import { SUPER_ADMIN_AUDIT_ACTIONS } from "@/lib/kernel/admin/audit-log";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";

const ROOT = process.cwd();

describe("support triage — döngü katmanları", () => {
  it("L1 sistem gönderenlerini yok sayar", () => {
    expect(detectSupportLoop({ fromEmail: "mailer-daemon@example.com" }).ignored).toBe(true);
    expect(detectSupportLoop({ fromEmail: "noreply@yetkin.ai" }).ignored).toBe(true);
    expect(detectSupportLoop({ fromEmail: "destek@yetkin.ai" }).ignored).toBe(true);
    expect(detectSupportLoop({ fromEmail: "vatandas@ornek.com" }).ignored).toBe(false);
  });

  it("L2 LinkedIn/Vercel/GitHub/Resend alanlarını yok sayar", () => {
    expect(
      detectSupportLoop({ fromEmail: "notifications-noreply@linkedin.com" }).ignored,
    ).toBe(true);
    expect(detectSupportLoop({ fromEmail: "notifications@vercel.com" }).ignored).toBe(true);
    expect(detectSupportLoop({ fromEmail: "noreply@github.com" }).ignored).toBe(true);
    expect(detectSupportLoop({ fromEmail: "alerts@resend.com" }).ignored).toBe(true);
  });

  it("L3 RFC 3834 / liste başlıklarını yok sayar", () => {
    expect(
      detectSupportLoop({
        fromEmail: "kisi@ornek.com",
        headers: { autoSubmitted: "auto-replied" },
      }).ignored,
    ).toBe(true);
    expect(
      detectSupportLoop({
        fromEmail: "kisi@ornek.com",
        headers: { precedence: "bulk" },
      }).ignored,
    ).toBe(true);
    expect(
      detectSupportLoop({
        fromEmail: "kisi@ornek.com",
        headers: { listUnsubscribe: "<mailto:x>" },
      }).ignored,
    ).toBe(true);
    expect(
      detectSupportLoop({
        fromEmail: "kisi@ornek.com",
        headers: {
          contentType: "multipart/report; report-type=delivery-status",
        },
      }).ignored,
    ).toBe(true);
  });

  it("L4 X-Loop mührünü yok sayar", () => {
    const result = detectSupportLoop({
      fromEmail: "kisi@ornek.com",
      headers: { xLoop: SUPPORT_LOOP_MARKER },
    });
    expect(result).toEqual({ ignored: true, reason: "loop", detail: "x_loop" });
  });

  it("L5 60 sn hız limitini loop_suspect sayar", () => {
    const now = 1_000_000;
    const result = detectSupportLoop({
      fromEmail: "kisi@ornek.com",
      nowMs: now,
      lastOutboundAtMs: now - 10_000,
    });
    expect(result).toEqual({
      ignored: true,
      reason: "loop_suspect",
      detail: "cooldown_60s",
    });
    expect(
      detectSupportLoop({
        fromEmail: "kisi@ornek.com",
        nowMs: now,
        lastOutboundAtMs: now - 61_000,
      }).ignored,
    ).toBe(false);
  });
});

describe("support triage — eskalasyon filtreleri", () => {
  it("human_request kelimelerini yakalar", () => {
    expect(matchHumanRequest("Bir insan ile konuşmak istiyorum")).toBe(true);
    expect(matchHumanRequest("gerçek kişi lazım")).toBe(true);
    expect(matchHumanRequest("avukat talep ediyorum")).toBe(true);
    expect(matchHumanRequest("kurs ne zaman başlar")).toBe(false);
  });

  it("sensitive kelimelerini yakalar", () => {
    expect(matchSensitiveRequest("KVKK m.11 talebim var")).toBe(true);
    expect(matchSensitiveRequest("verilerimi sil")).toBe(true);
    expect(matchSensitiveRequest("ters ibraz açacağım")).toBe(true);
    expect(matchSensitiveRequest("ders videosu açılmıyor")).toBe(false);
  });

  it("followup: aiReplyCount veya fingerprint tekrarı", () => {
    expect(
      classifySupportEscalation({ textBody: "teşekkürler", aiReplyCount: 1 }),
    ).toEqual({ escalate: true, reason: "followup", detail: "ai_reply_count" });
    expect(
      classifySupportEscalation({
        textBody: "teşekkürler",
        fingerprintRepeated: true,
      }),
    ).toEqual({ escalate: true, reason: "followup", detail: "fingerprint_repeat" });
  });

  it("fingerprint stabilize olur", () => {
    const a = fingerprintSupportBody("  Merhaba   Dünya \n");
    const b = fingerprintSupportBody("merhaba dünya");
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it("triage insan talebini escalate eder", () => {
    const result = triageSupportInbound({
      fromEmail: "kisi@ornek.com",
      subject: "Yardım",
      textBody: "Lütfen bir yetkili bağla",
    });
    expect(result.kind).toBe("escalate");
    if (result.kind === "escalate") {
      expect(result.reason).toBe("human_request");
    }
  });
});

describe("support decide — fail-closed", () => {
  it("otomatik yanıt yalnız güvenli ilk temasta", () => {
    const continueTriage = triageSupportInbound({
      fromEmail: "kisi@ornek.com",
      subject: "Soru",
      textBody: "Kurs erişimi nasıl açılır?",
    });
    expect(continueTriage.kind).toBe("continue");
    if (continueTriage.kind !== "continue") {
      return;
    }
    expect(
      decideSupportReply({
        triage: continueTriage,
        aiReplyCount: 0,
        inboundFingerprint: continueTriage.fingerprint,
        confidence: 90,
        sentiment: "NEUTRAL",
        autoReplyEnabled: true,
      }).action,
    ).toBe("auto_send");
    expect(
      decideSupportReply({
        triage: continueTriage,
        aiReplyCount: 0,
        inboundFingerprint: continueTriage.fingerprint,
        confidence: 90,
        sentiment: "NEUTRAL",
        autoReplyEnabled: false,
      }).action,
    ).toBe("await_admin");
    expect(
      decideSupportReply({
        triage: continueTriage,
        aiReplyCount: 1,
        inboundFingerprint: continueTriage.fingerprint,
        confidence: 99,
        sentiment: "POSITIVE",
        autoReplyEnabled: true,
      }),
    ).toMatchObject({ action: "await_admin", escalationReason: "followup" });
  });

  it("giden başlık mührü sabit", () => {
    expect(SUPPORT_OUTBOUND_HEADERS["X-Loop"]).toBe(SUPPORT_LOOP_MARKER);
    expect(SUPPORT_OUTBOUND_HEADERS["Auto-Submitted"]).toBe("auto-replied");
  });
});

describe("support sicil ve göç kapıları", () => {
  it("RLS_FORCE_TABLES alfabetik support satırlarını taşır", () => {
    expect(RLS_FORCE_TABLES).toContain("support_messages");
    expect(RLS_FORCE_TABLES).toContain("support_threads");
    const idxSuper = RLS_FORCE_TABLES.indexOf("super_admin_audit_logs");
    const idxMsg = RLS_FORCE_TABLES.indexOf("support_messages");
    const idxThread = RLS_FORCE_TABLES.indexOf("support_threads");
    expect(idxSuper).toBeLessThan(idxMsg);
    expect(idxMsg).toBeLessThan(idxThread);
    expect(idxThread).toBe(idxMsg + 1);
  });

  it("göç FORCE RLS + rls_deny_unscoped taşır", () => {
    const sql = readFileSync(
      join(ROOT, "prisma/migrations/20261129220000_support_threads/migration.sql"),
      "utf8",
    );
    expect(sql).toContain('CREATE TABLE "support_threads"');
    expect(sql).toContain('CREATE TABLE "support_messages"');
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("rls_deny_unscoped");
    expect(sql).toContain("USING (false)");
  });

  it("audit eylemleri kayıtlıdır", () => {
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("support.draft");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("support.send");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("support.close");
    expect(SUPER_ADMIN_AUDIT_ACTIONS).toContain("support.ignore");
  });

  it("web-only ve rate limit sicilleri doludur", () => {
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.path === "/api/support/contact" && row.method === "POST",
      ),
    ).toBe(true);
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.path === "/api/admin/support" && row.method === "POST",
      ),
    ).toBe(true);
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.path === "/api/webhooks/resend/inbound" && row.method === "POST",
      ),
    ).toBe(true);
    expect(HTTP_RATE_LIMITS.supportContactIp.limit).toBe(8);
    expect(HTTP_RATE_LIMITS.supportWriteIp.limit).toBe(30);
    expect(HTTP_RATE_LIMITS.supportWebhookIp.limit).toBe(120);
    expect(matchEdgeRateLimit("/api/support/contact", "POST")?.keyPrefix).toBe(
      "support-contact-ip",
    );
    expect(matchEdgeRateLimit("/api/admin/support", "POST")?.keyPrefix).toBe(
      "support-write-ip",
    );
    expect(matchEdgeRateLimit("/api/webhooks/resend/inbound", "POST")?.keyPrefix).toBe(
      "support-webhook-ip",
    );
    expect(matchEdgeRateLimit("/api/admin/support", "GET")).toBeNull();
  });

  it("pilot başvurusu ayırt edilebilir loglanır ve form/CTA ölçümü bağlıdır", () => {
    const route = readFileSync(join(ROOT, "app/api/support/contact/route.ts"), "utf8");
    expect(route).toContain("isPilotContactSubject");
    expect(route).toContain('event: "support.contact.pilot"');
    expect(route).toContain('intent: pilot ? "pilot" : "support"');
    expect(route).not.toContain("reason: message");

    const form = readFileSync(join(ROOT, "components/public/support-contact-form.tsx"), "utf8");
    expect(form).toContain('emitSemConversion("form"');
    expect(form).toContain('intent: pilot ? "pilot" : "support"');
    expect(form).toContain('name="storeUrl"');
    expect(form).toContain('name="marketplace"');
    expect(form).toContain('name="skuBand"');
    expect(form).toContain('name="orderVolumeBand"');
    expect(form).toContain("message: outboundMessage");
    expect(form).not.toContain('name="companyWebsite"');

    const tracker = readFileSync(join(ROOT, "components/public/public-sem-click-tracker.tsx"), "utf8");
    expect(tracker).toContain('emitSemConversion("pilotCtaClick"');
    expect(tracker).toContain('emitSemConversion("whatsappClick"');
    expect(readFileSync(join(ROOT, "components/pricing/pilot-banner.tsx"), "utf8")).toContain('data-sem-kind="whatsapp"');
    expect(readFileSync(join(ROOT, "app/(public)/iletisim/page.tsx"), "utf8")).toContain('data-sem-kind="whatsapp"');
  });

  it("route-auth-map destek uçlarını taşır (üretilmiş)", () => {
    // Harita `npm run verify:api-auth` ile yenilenir; test üretim sonrası yeşildir.
    expect(ROUTE_AUTH_MAP["/api/support/contact"]).toBe("public");
    expect(ROUTE_AUTH_MAP["/api/admin/support"]).toBe("admin");
    expect(ROUTE_AUTH_MAP["/api/webhooks/resend/inbound"]).toBe("webhook");
  });
});
