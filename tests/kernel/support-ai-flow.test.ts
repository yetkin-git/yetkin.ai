import { describe, expect, it } from "vitest";
import { decideSupportReply } from "@/lib/kernel/support/decide";
import {
  acceptSupportReply,
  supportReplyCopyIssue,
} from "@/lib/kernel/support/draft";
import {
  SUPPORT_AI_DISCLAIMER,
  isSupportAutoReplyEnabled,
  supportAutoReplyConfidenceFloor,
  supportDailyAutoReplyLimit,
  supportMailFrom,
} from "@/lib/kernel/support/policy";
import { triageSupportInbound } from "@/lib/kernel/support/triage";
import { SUPPORT_OUTBOUND_HEADERS } from "@/lib/kernel/support/types";
import { HTTP_RATE_LIMITS, matchEdgeRateLimit } from "@/lib/kernel/security/http-rate-limit";
import { WEB_ONLY_WRITE_ROUTES } from "@/lib/kernel/http/web-only-write-routes";
import { ROUTE_AUTH_MAP } from "@/lib/kernel/security/route-auth-map";
import { INNGEST_EVENTS } from "@/lib/kernel/jobs/inngest";

function safeGeminiJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    reply:
      "Merhaba, kurs erişimin hesap panelinden açılır. Sorun sürerse bu e-postayı yanıtlaman yeterli; bir yönetici bakar. Destek: destek@yetkin.ai",
    sentiment: "NEUTRAL",
    confidence: 92,
    needsHuman: false,
    escalationReason: "none",
    summary: "Kurs erişimi sorusu; güvenli ilk temas.",
    ...overrides,
  });
}

describe("support AI L1 otomatik yanıt", () => {
  it("güvenli ilk soruda accept + decide → auto_send", () => {
    const accepted = acceptSupportReply(safeGeminiJson());
    expect(accepted).not.toBeNull();
    if (!accepted) {
      return;
    }
    expect(accepted.confidence).toBe(92);
    expect(accepted.needsHuman).toBe(false);

    const triage = triageSupportInbound({
      fromEmail: "musteri@ornek.com",
      subject: "Kurs erişimi",
      textBody: "Merhaba, satın aldığım kursa nasıl girerim?",
    });
    expect(triage.kind).toBe("continue");
    if (triage.kind !== "continue") {
      return;
    }

    const decision = decideSupportReply({
      triage,
      aiReplyCount: 0,
      inboundFingerprint: triage.fingerprint,
      confidence: accepted.confidence,
      sentiment: accepted.sentiment,
      autoReplyEnabled: true,
      confidenceFloor: 80,
    });
    expect(decision).toMatchObject({
      action: "auto_send",
      escalationReason: "none",
    });
    expect(SUPPORT_AI_DISCLAIMER).toMatch(/Yetkin AI/);
    expect(SUPPORT_OUTBOUND_HEADERS["X-Loop"]).toBe("destek@yetkin.ai");
  });

  it("uydurma fiyat / yabancı e-posta accept kapısından düşer", () => {
    expect(
      supportReplyCopyIssue(
        "Merhaba, paket fiyatı 1.999 TL olarak sabitlenmiştir ve garantilidir.",
      ),
    ).toBe("price");
    expect(
      acceptSupportReply(
        safeGeminiJson({
          reply:
            "Merhaba, lütfen info@baska-firma.com adresine yaz; oradan fiyatı 500 TL olarak onaylarız.",
        }),
      ),
    ).toBeNull();
  });
});

describe("support AI L2 admin taslak", () => {
  it("ikinci mesajda çözülmedi / insan yönetici → await_admin followup veya human_request", () => {
    const first = triageSupportInbound({
      fromEmail: "musteri@ornek.com",
      subject: "Kurs",
      textBody: "Kurs nasıl açılır?",
      aiReplyCount: 0,
    });
    expect(first.kind).toBe("continue");

    const followupBody =
      "Sorunum çözülmedi. Bir insan yönetici ile görüşmek istiyorum.";
    const second = triageSupportInbound({
      fromEmail: "musteri@ornek.com",
      subject: "Re: Kurs",
      textBody: followupBody,
      aiReplyCount: 1,
    });
    expect(second.kind).toBe("escalate");
    if (second.kind !== "escalate") {
      return;
    }
    expect(["human_request", "followup"]).toContain(second.reason);

    const decision = decideSupportReply({
      triage: second,
      aiReplyCount: 1,
      inboundFingerprint: "abc",
      confidence: 99,
      sentiment: "NEUTRAL",
      autoReplyEnabled: true,
      confidenceFloor: 80,
    });
    expect(decision.action).toBe("await_admin");
    expect(["human_request", "followup"]).toContain(decision.escalationReason);
  });

  it("şalter kapalıyken güvenli ilk temas bile await_admin", () => {
    const triage = triageSupportInbound({
      fromEmail: "musteri@ornek.com",
      subject: "Merhaba",
      textBody: "Panelde şifremi nasıl yenilerim?",
    });
    expect(triage.kind).toBe("continue");
    if (triage.kind !== "continue") {
      return;
    }
    expect(
      decideSupportReply({
        triage,
        aiReplyCount: 0,
        inboundFingerprint: triage.fingerprint,
        confidence: 95,
        sentiment: "NEUTRAL",
        autoReplyEnabled: false,
      }).action,
    ).toBe("await_admin");
  });
});

describe("support sistem bildirimi IGNORED", () => {
  it("LinkedIn ve Vercel sistem mailleri ignore", () => {
    const linkedin = triageSupportInbound({
      fromEmail: "notifications-noreply@linkedin.com",
      subject: "New message",
      textBody: "You have a new message on LinkedIn.",
    });
    expect(linkedin).toMatchObject({ kind: "ignore", reason: "loop" });

    const vercel = triageSupportInbound({
      fromEmail: "notifications@vercel.com",
      subject: "Deployment ready",
      textBody: "Your deployment is ready.",
    });
    expect(vercel).toMatchObject({ kind: "ignore", reason: "loop" });

    const github = triageSupportInbound({
      fromEmail: "noreply@github.com",
      subject: "[yetkin] CI",
      textBody: "Workflow failed.",
    });
    expect(github).toMatchObject({ kind: "ignore", reason: "loop" });
  });
});

describe("support policy ve sicil", () => {
  it("env okuyucuları varsayılanları taşır", () => {
    expect(isSupportAutoReplyEnabled({})).toBe(false);
    expect(isSupportAutoReplyEnabled({ SUPPORT_AUTO_REPLY_ENABLED: "true" })).toBe(true);
    expect(supportDailyAutoReplyLimit({})).toBe(40);
    expect(supportAutoReplyConfidenceFloor({})).toBe(80);
    expect(supportMailFrom({})).toContain("destek@yetkin.ai");
  });

  it("webhook sicili ve Inngest olayı kayıtlı", () => {
    expect(
      WEB_ONLY_WRITE_ROUTES.some(
        (row) => row.path === "/api/webhooks/resend/inbound" && row.method === "POST",
      ),
    ).toBe(true);
    expect(HTTP_RATE_LIMITS.supportWebhookIp.limit).toBe(120);
    expect(matchEdgeRateLimit("/api/webhooks/resend/inbound", "POST")?.keyPrefix).toBe(
      "support-webhook-ip",
    );
    expect(INNGEST_EVENTS.SUPPORT_REPLY_REQUESTED).toBe("support/reply-requested");
    // Harita `npm run verify:api-auth` sonrası yeşildir.
    expect(ROUTE_AUTH_MAP["/api/webhooks/resend/inbound"]).toBe("webhook");
  });
});
