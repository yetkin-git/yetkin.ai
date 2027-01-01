/**
 * Üretim iş kuyruğu ve nakit webhook env sicili — sır basmaz.
 * Fail-closed (503 / CREDIT yok) üretimin *doğru* cevabıdır; bu rapor
 * o cevabın üretimde *unutulmaması* içindir. `verify:prebuild` zincirindedir —
 * yalnız NODE_ENV=production iken bloklar; geliştirme derlemesi yeşil kalır.
 */

import { readServiceEnvChecks } from "@/lib/kernel/health/probe";
import { isLiveBroadcastShutdownEnvActive } from "@/lib/kernel/http/live-broadcast-shutdown";
import { resolveInngestServeMode } from "@/lib/kernel/jobs/inngest-guard";
import { inspectPublicIp, type PublicIpRejectReason } from "@/lib/kernel/security/public-ip";
import {
  CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS,
  parseTrustedProxyHops,
} from "@/lib/kernel/security/trusted-proxy";

export type RuntimePresence = "configured" | "unconfigured";
export type OutboundPublicIpState = "configured" | PublicIpRejectReason;

export type RuntimeReadinessReport = {
  production: boolean;
  database: RuntimePresence;
  supabaseAuth: RuntimePresence;
  inngest: RuntimePresence;
  payments: RuntimePresence;
  /** Yenileme CAPI beyanı. Eksik/geçersiz uyarıdır; deploy bloğu değildir. */
  outboundPublicIp: OutboundPublicIpState;
  smtp: RuntimePresence;
  /** HMAC biberi. Boş = kod varsayılanı (yalnız geliştirme). Nakit 503 değildir. */
  devlabsPepper: RuntimePresence;
  /** Kenar HS256 yedek. Boş = JWKS-only (anayasa-uyumlu). */
  jwtHs256Fallback: RuntimePresence;
  /** Sınav oturumu MAC. Dedicated boş = JWT derive fallback; ikisi de yoksa sınav 503. Health 503 değildir. */
  examSitting: RuntimePresence;
  /** XFF sağdan hop. Cloudflare+Vercel canlı reçete 2; kod boş varsayılanı 1. */
  trustedProxyHops: number;
  /** Gün 0 operatör uyarıları — süreç bloğu değildir (nakit durmaz). */
  liveDay0Warnings: readonly string[];
  /** serve() kapalı — GET/POST/PUT /api/jobs/inngest 503. */
  inngestServeFailClosed: boolean;
  /** Üretimde Inngest veya DATABASE_URL boş. PayTR unconfigured süreç bloğu değildir. */
  productionBlocked: boolean;
  blocking: readonly string[];
};

function presence(ok: boolean): RuntimePresence {
  return ok ? "configured" : "unconfigured";
}

function envFilled(
  env: Record<string, string | undefined>,
  keys: readonly string[],
): boolean {
  return keys.every((key) => Boolean(env[key]?.trim()));
}

export function evaluateRuntimeReadiness(
  env: Record<string, string | undefined> = process.env,
): RuntimeReadinessReport {
  const services = readServiceEnvChecks(env);
  const database = presence(Boolean(env.DATABASE_URL?.trim()));
  const smtp = presence(envFilled(env, ["NOTICE_SMTP_HOST", "NOTICE_MAIL_FROM"]));
  const devlabsPepper = presence(Boolean(env.DEVLABS_KEY_PEPPER?.trim()));
  const jwtHs256Fallback = presence(Boolean(env.SUPABASE_JWT_SECRET?.trim()));
  const production = env.NODE_ENV === "production";
  const outboundInspection = inspectPublicIp(env.OUTBOUND_PUBLIC_IP);
  const outboundPublicIp: OutboundPublicIpState = outboundInspection.ok ? "configured" : outboundInspection.reason;
  const inngestServeFailClosed = resolveInngestServeMode(env) === "fail-closed";
  const trustedProxyHops = parseTrustedProxyHops(env as NodeJS.ProcessEnv);

  const blocking: string[] = [];
  if (production && database === "unconfigured") {
    blocking.push("DATABASE_URL boş — GET /api/health 503.");
  }
  if (production && services.inngest === "unconfigured") {
    blocking.push(
      "INNGEST_EVENT_KEY + INNGEST_SIGNING_KEY boş — /api/jobs/inngest 503; valör ve emanet TTL durur.",
    );
  }

  const liveDay0Warnings: string[] = [];
  if (production && isLiveBroadcastShutdownEnvActive(env)) {
    liveDay0Warnings.push(
      "LIVE_BROADCAST_SHUTDOWN — ürün 503; Inngest serve/send ve PayTR bildirim fail-closed. Süreç bloğu değil (deploy açılır).",
    );
  }
  if (production && services.payments === "unconfigured") {
    liveDay0Warnings.push(
      "PAYTR_MERCHANT_ID + PAYTR_MERCHANT_KEY + PAYTR_MERCHANT_SALT eksik — tahsilat ve yenileme blocked_config; süreç bloğu değildir.",
    );
  }
  if (production && outboundPublicIp !== "configured") {
    liveDay0Warnings.push(
      `OUTBOUND_PUBLIC_IP eksik veya genel adres değil (${outboundPublicIp}) — yenileme çekimi blocked_config; süreç bloğu değildir.`,
    );
  }
  if (production && smtp === "unconfigured") {
    liveDay0Warnings.push(
      "NOTICE_SMTP_HOST + NOTICE_MAIL_FROM boş — gün 0 akademi makbuzu/bildirim yok; nakit durmaz (SMTP skipped).",
    );
  }
  if (production && services.examSitting === "unconfigured") {
    liveDay0Warnings.push(
      "ACADEMY_EXAM_SITTING_SECRET boş veya <16 — JWT derive fallback sınavı ayakta tutar; dedicated secret yazılmalı. Health 503 değildir.",
    );
  }
  if (production && trustedProxyHops < CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS) {
    liveDay0Warnings.push(
      `TRUSTED_PROXY_HOPS=${trustedProxyHops} — Cloudflare+Vercel canlı reçete ${CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS}; user_ip Cloudflare kenarı olabilir.`,
    );
  }

  return {
    production,
    database,
    supabaseAuth: services.supabaseAuth,
    inngest: services.inngest,
    payments: services.payments,
    outboundPublicIp,
    smtp,
    devlabsPepper,
    jwtHs256Fallback,
    examSitting: services.examSitting,
    trustedProxyHops,
    liveDay0Warnings,
    inngestServeFailClosed,
    productionBlocked: blocking.length > 0,
    blocking,
  };
}

export function runtimeReadinessExitCode(report: RuntimeReadinessReport): number {
  return report.productionBlocked ? 1 : 0;
}

export function formatRuntimeReadiness(report: RuntimeReadinessReport): string {
  const lines = [
    `NODE_ENV production=${report.production ? "evet" : "hayır"}`,
    `database=${report.database}`,
    `supabaseAuth=${report.supabaseAuth}`,
    `inngest=${report.inngest} serveFailClosed=${report.inngestServeFailClosed ? "evet" : "hayır"}`,
    `payments=${report.payments} (unconfigured ≠ süreç down; tahsilat kapalı)`,
    `outboundPublicIp=${report.outboundPublicIp} (eksik/geçersiz uyarıdır; deploy bloğu yok)`,
    `examSitting=${report.examSitting} (dedicated boşsa JWT derive fallback; ikisi de yoksa sınav 503; health 503 değildir)`,
    `smtp=${report.smtp} (boşsa nakit durmaz; gün 0 akademi makbuzu SMTP skipped; deliverAcademyReceiptMail/deliverCitizenNoticeMail → skipped)`,
    `trustedProxyHops=${report.trustedProxyHops} (CF+Vercel canlı reçete=${CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS}; kod boş varsayılan=1)`,
    `devlabsPepper=${report.devlabsPepper} (donmuş oda; üretim bloğu değil; boşsa kod varsayılanı)`,
    `jwtHs256Fallback=${report.jwtHs256Fallback} (boşsa JWKS-only; HS256 düşer)`,
  ];
  if (report.liveDay0Warnings.length > 0) {
    lines.push("Gün 0 uyarı (süreç bloğu değil):");
    for (const row of report.liveDay0Warnings) {
      lines.push(`- ${row}`);
    }
  }
  if (report.blocking.length > 0) {
    lines.push("Üretim bloğu:");
    for (const row of report.blocking) {
      lines.push(`- ${row}`);
    }
  } else if (report.production) {
    lines.push("Üretim bloğu yok. Kamu GET /api/health status=ok; ayrıntı için Super Admin GET /api/admin/health checks.inngest=configured doğrula.");
  } else {
    lines.push("Geliştirme: Cloud yoksa INNGEST_DEV=1. Çıkış kodu 0 (uyarı).");
    if (report.inngest === "unconfigured" && !report.inngestServeFailClosed) {
      lines.push("INNGEST_DEV yerel duman açık; üretim kilidini açmaz.");
    }
  }
  return lines.join("\n");
}
