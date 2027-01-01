/**
 * ops:runtime-readiness ek sicili — sır basmaz, canlı DB ping atmaz.
 * DIRECT_URL: Direct :5432. DATABASE_URL: Vercel'de transaction pooler :6543.
 * Migrasyon `pooler.supabase.com` / :6543 yasaktır; runtime havuzu değildir.
 * Kernel `evaluateRuntimeReadiness` nakit 503 davranışını değiştirmez; bu katman
 * operatör tablosudur (DEVLABS_KEY_PEPPER, SMTP, JWT yedek, auth yön, hız tavanı).
 */

import { SUPABASE_DASHBOARD_REDIRECT_PATHS } from "@/lib/kernel/auth/redirects";
import { readMediaPublicBaseUrl } from "@/lib/media/public-url";
import { readServiceEnvChecks } from "@/lib/kernel/health/probe";
import { resolveInngestServeMode } from "@/lib/kernel/jobs/inngest-guard";
import {
  evaluateRuntimeReadiness,
  formatRuntimeReadiness,
  runtimeReadinessExitCode,
  type RuntimeReadinessReport,
} from "@/lib/kernel/jobs/runtime-readiness";
import {
  DIRECT_POSTGRES_PORT,
  FORBIDDEN_POOLER_PORT,
  isForbiddenPoolerUrl,
  parseDirectConnectionUrl,
} from "./ops-migrate-lib";
import {
  classifyRateLimitStore,
  type RateLimitStoreMode,
} from "@/lib/kernel/security/rate-limit-runtime";
import { inspectPublicIp, type PublicIpRejectReason } from "@/lib/kernel/security/public-ip";
import {
  CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS,
  parseTrustedProxyHops,
} from "@/lib/kernel/security/trusted-proxy";
import {
  isRuntimePoolerUrl,
  isSupabaseDirectSessionUrl,
  supabasePoolerUsernameOk,
} from "@/lib/kernel/postgres-url";

export const PAYTR_WEBHOOK_PATH = "/api/payments/webhooks/paytr" as const;

/** Dashboard Redirect URLs: /auth/callback /sifre-yenile — origin basılmaz. SSOT: lib/kernel/auth/redirects.ts */
export const AUTH_DASHBOARD_REDIRECT_PATHS = SUPABASE_DASHBOARD_REDIRECT_PATHS;

export type PostgresHostClass =
  | "unconfigured"
  | "unparseable"
  | "supabase-direct"
  | "supabase-pooler"
  | "forbidden-pooler"
  | "loopback"
  | "other";

export type PostgresUrlOps = {
  name: "DATABASE_URL" | "DIRECT_URL";
  present: boolean;
  hostClass: PostgresHostClass;
  port: number | null;
  sessionMode: boolean;
  transactionModeForbidden: boolean;
  okForDirectProtocol: boolean;
  okForRuntime: boolean;
  poolerUsernameOk: boolean;
};

export type AppUrlClass = "unconfigured" | "unparseable" | "localhost" | "https-public" | "http-public";

export type PaytrOps = {
  triple: "configured" | "unconfigured";
  outboundPublicIp: "configured" | PublicIpRejectReason;
  sandboxSet: boolean;
  mockCheckoutSet: boolean;
  webhookIpAllowlistSet: boolean;
  appUrlClass: AppUrlClass;
  webhookPath: typeof PAYTR_WEBHOOK_PATH;
  trustedProxyHops: number;
};

export type HealthSimChecks = {
  db: "unconfigured" | "present-not-pinged";
  supabaseAuth: "configured" | "unconfigured";
  inngest: "configured" | "unconfigured";
  payments: "configured" | "unconfigured";
  examSitting: "configured" | "unconfigured";
};

export type HealthSimulation = {
  ping: "skipped";
  checks: HealthSimChecks;
  inngestServeFailClosed: boolean;
  inngestServeMode: ReturnType<typeof resolveInngestServeMode>;
  /** DB ping yok: HTTP 200 iddia edilmez. Inngest sicili admin health `checks.inngest` ile aynı anlamdadır; kamu yanıtı bu alanı basmaz. */
  note: string;
};

export type JwtFallbackMode = "jwks-only" | "hs256-fallback-set";
export type NoticeSmtpMode = "configured" | "honest-skip" | "partial";
export type DronOriginsMode = "native-no-cors" | "allowlist-set";
/** `uuid-unset`: UUID kolonu boş. Kanonik e-posta varsayılanı bu etiketi admin yok diye okumaz. */
export type SuperAdminMode = "configured" | "uuid-unset";
export type DevlabsPepperMode = "configured" | "dev-default";
export type { RateLimitStoreMode };
export type HostingClass = "vercel" | "unspecified";

export type NoticeSmtpOps = {
  mode: NoticeSmtpMode;
  host: boolean;
  port: boolean;
  user: boolean;
  pass: boolean;
  mailFrom: boolean;
};

export type LlmProviderOps = {
  gemini: boolean;
  openai: boolean;
  anthropic: boolean;
};

export type SafeDefaultOps = {
  jwtFallback: JwtFallbackMode;
  noticeSmtp: NoticeSmtpOps;
  railDronOrigins: DronOriginsMode;
  superAdmin: SuperAdminMode;
  devlabsPepper: DevlabsPepperMode;
  authRedirectPaths: readonly string[];
  appUrlClass: AppUrlClass;
  llm: LlmProviderOps;
  rateLimitStore: RateLimitStoreMode;
  /** Tek süreçli bilinçli kabul (yalnız Vercel dışı üretim). */
  rateLimitSingleNodeAck: boolean;
  hosting: HostingClass;
  trustedProxyHops: number;
};

function filled(env: Record<string, string | undefined>, key: string): boolean {
  return Boolean(env[key]?.trim());
}

function classifyPostgresUrl(
  name: PostgresUrlOps["name"],
  url: string | undefined,
): PostgresUrlOps {
  const trimmed = url?.trim() ?? "";
  if (!trimmed) {
    return {
      name,
      present: false,
      hostClass: "unconfigured",
      port: null,
      sessionMode: false,
      transactionModeForbidden: false,
      okForDirectProtocol: false,
      okForRuntime: false,
      poolerUsernameOk: true,
    };
  }
  const forbidden = isForbiddenPoolerUrl(trimmed);
  const runtimePooler = isRuntimePoolerUrl(trimmed);
  const shape = parseDirectConnectionUrl(trimmed);
  if (!shape) {
    return {
      name,
      present: true,
      hostClass: "unparseable",
      port: null,
      sessionMode: false,
      transactionModeForbidden: forbidden && name === "DIRECT_URL",
      okForDirectProtocol: false,
      okForRuntime: false,
      poolerUsernameOk: true,
    };
  }
  const poolerUsernameOk = !runtimePooler || supabasePoolerUsernameOk(trimmed);
  if (name === "DATABASE_URL" && runtimePooler) {
    const sessionPooler = shape.port === DIRECT_POSTGRES_PORT;
    return {
      name,
      present: true,
      hostClass: "supabase-pooler",
      port: shape.port,
      sessionMode: sessionPooler,
      transactionModeForbidden: false,
      okForDirectProtocol: false,
      okForRuntime: poolerUsernameOk,
      poolerUsernameOk,
    };
  }
  const hostClass: PostgresHostClass = forbidden
    ? "forbidden-pooler"
    : shape.isSupabaseDirectHost
      ? "supabase-direct"
      : shape.isLoopback
        ? "loopback"
        : "other";
  const okForRuntime =
    hostClass === "supabase-direct" ||
    hostClass === "loopback" ||
    hostClass === "other";
  return {
    name,
    present: true,
    hostClass,
    port: shape.port,
    sessionMode: shape.isDirectPort && !forbidden,
    transactionModeForbidden: name === "DIRECT_URL" && (forbidden || shape.port === FORBIDDEN_POOLER_PORT),
    okForDirectProtocol: shape.ok,
    okForRuntime: name === "DATABASE_URL" ? okForRuntime : shape.ok,
    poolerUsernameOk,
  };
}

export function inspectPostgresOps(env: Record<string, string | undefined>): {
  database: PostgresUrlOps;
  direct: PostgresUrlOps;
} {
  return {
    database: classifyPostgresUrl("DATABASE_URL", env.DATABASE_URL),
    direct: classifyPostgresUrl("DIRECT_URL", env.DIRECT_URL),
  };
}

export function classifyAppUrl(url: string | undefined): AppUrlClass {
  const trimmed = url?.trim() ?? "";
  if (!trimmed) {
    return "unconfigured";
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    const loopback = host === "localhost" || host === "127.0.0.1" || host === "::1";
    if (loopback) {
      return "localhost";
    }
    if (parsed.protocol === "https:") {
      return "https-public";
    }
    return "http-public";
  } catch {
    return "unparseable";
  }
}

export function inspectPaytrOps(env: Record<string, string | undefined>): PaytrOps {
  const services = readServiceEnvChecks(env);
  return {
    triple: services.payments,
    outboundPublicIp: inspectPublicIp(env.OUTBOUND_PUBLIC_IP).reasonOrNull ?? "configured",
    sandboxSet: filled(env, "PAYTR_SANDBOX"),
    mockCheckoutSet: filled(env, "PAYTR_ALLOW_MOCK_CHECKOUT"),
    webhookIpAllowlistSet: filled(env, "PAYTR_WEBHOOK_IP_ALLOWLIST"),
    appUrlClass: classifyAppUrl(env.NEXT_PUBLIC_APP_URL),
    webhookPath: PAYTR_WEBHOOK_PATH,
    trustedProxyHops: parseTrustedProxyHops(env as NodeJS.ProcessEnv),
  };
}

export function simulateHealthEnv(env: Record<string, string | undefined>): HealthSimulation {
  const services = readServiceEnvChecks(env);
  const dbPresent = filled(env, "DATABASE_URL");
  return {
    ping: "skipped",
    checks: {
      db: dbPresent ? "present-not-pinged" : "unconfigured",
      supabaseAuth: services.supabaseAuth,
      inngest: services.inngest,
      payments: services.payments,
      examSitting: services.examSitting,
    },
    inngestServeFailClosed: resolveInngestServeMode(env) === "fail-closed",
    inngestServeMode: resolveInngestServeMode(env),
    note: "Canlı SELECT 1 yok. Bu tablo operatör env simülasyonudur; kamu /api/health bileşen envanteri basmaz, yalnız status döner. Liveness /api/health/live.",
  };
}

export function inspectNoticeSmtp(env: Record<string, string | undefined>): NoticeSmtpOps {
  const host = filled(env, "NOTICE_SMTP_HOST");
  const port = filled(env, "NOTICE_SMTP_PORT");
  const user = filled(env, "NOTICE_SMTP_USER");
  const pass = filled(env, "NOTICE_SMTP_PASS");
  const mailFrom = filled(env, "NOTICE_MAIL_FROM");
  const configured = host && mailFrom;
  const any = host || port || user || pass || mailFrom;
  const mode: NoticeSmtpMode = configured ? "configured" : any ? "partial" : "honest-skip";
  return { mode, host, port, user, pass, mailFrom };
}

export function inspectSafeDefaultOps(env: Record<string, string | undefined>): SafeDefaultOps {
  return {
    jwtFallback: filled(env, "SUPABASE_JWT_SECRET") ? "hs256-fallback-set" : "jwks-only",
    noticeSmtp: inspectNoticeSmtp(env),
    railDronOrigins: filled(env, "RAIL_DRON_ORIGINS") ? "allowlist-set" : "native-no-cors",
    superAdmin: filled(env, "SUPER_ADMIN_USER_ID") ? "configured" : "uuid-unset",
    devlabsPepper: filled(env, "DEVLABS_KEY_PEPPER") ? "configured" : "dev-default",
    authRedirectPaths: AUTH_DASHBOARD_REDIRECT_PATHS,
    appUrlClass: classifyAppUrl(env.NEXT_PUBLIC_APP_URL),
    llm: {
      gemini: filled(env, "GEMINI_API_KEY"),
      openai: filled(env, "OPENAI_API_KEY"),
      anthropic: filled(env, "ANTHROPIC_API_KEY"),
    },
    rateLimitStore: classifyRateLimitStore(env),
    rateLimitSingleNodeAck:
      filled(env, "RATE_LIMIT_SINGLE_NODE_ACK") && env.VERCEL_ENV?.trim() !== "production",
    hosting: env.VERCEL?.trim() === "1" || filled(env, "VERCEL_ENV") ? "vercel" : "unspecified",
    trustedProxyHops: parseTrustedProxyHops(env as NodeJS.ProcessEnv),
  };
}

function rateLimitStoreLines(mode: RateLimitStoreMode, hosting: HostingClass): string[] {
  if (mode === "redis-rest") {
    return [
      "  paylaşılan depo (Upstash REST). Çok instance aynı sayacı okur.",
      "  Kaynak: RATE_LIMIT_REDIS_REST_* veya yedek KV_REST_API_* (ikisi birden dolu).",
    ];
  }
  if (mode === "fail-closed-partial") {
    return [
      "  UYARI: RATE_LIMIT_REDIS_REST_URL/_TOKEN veya KV_REST_API_URL/_TOKEN birlikte dolu olmalı.",
      "  Çalışma zamanı fail-closed kalır. ÜRETİMDE BUILD DÜŞER (OPS-5, Faz 2): kısmi çift çıkış 1.",
    ];
  }
  if (hosting === "vercel") {
    return [
      "  UYARI: VERCEL algılandı — süreç-içi kota replica'lar arasında paylaşılmaz.",
      "  RATE_LIMIT_REDIS_REST_* veya KV_REST_API_* eksik. Çok instance sessiz delik: limit × örnek. ÜRETİMDE BUILD DÜŞER (OPS-5, Faz 2).",
    ];
  }
  return [
    "  beklenen mod: tek süreç (in-process-single-node). Vercel öncesi paylaşılan depo ikisi birden dolu olmalı.",
    "  ÜRETİMDE (NODE_ENV=production) bu mod BUILD DÜŞÜRÜR: RATE_LIMIT_REDIS_REST_* veya KV_REST_API_* zorunlu (OPS-5).",
  ];
}

function yesNo(value: boolean): "evet" | "hayır" {
  return value ? "evet" : "hayır";
}

/**
 * Junior medya CDN kapısı. NODE_ENV'den bağımsız çalışır: `verify:prebuild` gibi ayrı
 * süreçlerde NODE_ENV atanmamış olabilir; Next yalnız kendi sürecinde atar.
 * Junior ses, kapak ve ısınma yerel yedeği Vercel'e taşımaz (`.vercelignore`); Production'da
 * CDN kökü yoksa bu medya canlıda 404 verir ve kullanıcıya hata gösterilmez.
 */
function mediaCdnProductionBlocks(env: Record<string, string | undefined>): string[] {
  if (env.VERCEL_ENV?.trim() !== "production") {
    return [];
  }
  const mediaBase = readMediaPublicBaseUrl(env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "");
  if (mediaBase === null || !mediaBase.startsWith("https://")) {
    return [
      "NEXT_PUBLIC_MEDIA_BASE_URL Vercel Production'da https CDN kökü ister (ör. https://cdn.yetkin.ai; yol, sorgu veya http yok). Boşsa junior ses, kapak ve ısınma yerel /media yoluna düşer ve canlıda 404 verir.",
    ];
  }
  return [];
}

/**
 * T-03: üretimde `SUPER_ADMIN_USER_ID` zorunlu. Boşsa süper admin kurtarma kapısı kapalıdır ve build engellenir.
 * `NODE_ENV=production` veya Vercel Production ortamı üretim sayılır.
 */
function superAdminUuidProductionBlocks(env: Record<string, string | undefined>): string[] {
  const production = env.NODE_ENV === "production" || env.VERCEL_ENV?.trim() === "production";
  if (!production || filled(env, "SUPER_ADMIN_USER_ID")) {
    return [];
  }
  return [
    "SUPER_ADMIN_USER_ID üretimde zorunlu (T-03). Boşsa hiçbir hesap Super Admin olmaz; yerleşik kanonik e-posta tek başına yetki vermez.",
  ];
}

/**
 * OPS-5 hız tavanı üretim kapısı (Faz 2).
 *
 * Tespit §3.5: `RATE_LIMIT_REDIS_REST_URL` / `_TOKEN` boşken runtime sessizce
 * `in-process-single-node` moduna düşüyordu. Vercel'de her serverless örnek
 * kendi sayacını tuttuğu için gerçek limit **limit × örnek** oluyor; LLM maliyet
 * koruması ve form/IP hız tavanı sessizce deliniyordu. Uyarı basılıyordu ama
 * build düşmüyordu — yani yanlış yapılandırılmış dağıtım fark edilmiyordu.
 *
 * Kural (yalnız üretim):
 *   - `RATE_LIMIT_*` çifti dolu → geçer (paylaşılan Upstash REST sayacı).
 *   - `RATE_LIMIT_*` boş + `KV_REST_API_*` çifti dolu → geçer (Vercel KV yedeği).
 *   - Her iki çift de boş **veya** herhangi biri kısmi → **engelleyici** (exit 1).
 *   - Kısmi `RATE_LIMIT_*`, dolu `KV_*` ile tamamlanmaz.
 *
 * Tek süreçli bilinçli kurulum (kendi sunucusunda `next start`) için tek kaçış
 * yolu `RATE_LIMIT_SINGLE_NODE_ACK=1` bayrağıdır: sessiz değil, **adı konmuş**
 * bir kabuldür ve OPS-5 tablosunda `acknowledged-single-node` olarak basılır.
 * Vercel Production'da bu bayrak **sayılmaz** — orada replica sayısı sabit
 * değildir, süreç-içi sayaç mimari olarak yanlıştır.
 *
 * Test ve geliştirme ortamları etkilenmez: kapı yalnız `NODE_ENV=production`
 * veya `VERCEL_ENV=production` altında çalışır. Bu iki bayrak bilinçli olarak
 * `SUPER_ADMIN_USER_ID` kapısıyla aynıdır (Vercel build alt süreci `NODE_ENV`
 * atamayabilir).
 */
function rateLimitProductionBlocks(env: Record<string, string | undefined>): string[] {
  const production = env.NODE_ENV === "production" || env.VERCEL_ENV?.trim() === "production";
  if (!production) {
    return [];
  }
  const mode = classifyRateLimitStore({
    RATE_LIMIT_REDIS_REST_URL: env.RATE_LIMIT_REDIS_REST_URL,
    RATE_LIMIT_REDIS_REST_TOKEN: env.RATE_LIMIT_REDIS_REST_TOKEN,
    KV_REST_API_URL: env.KV_REST_API_URL,
    KV_REST_API_TOKEN: env.KV_REST_API_TOKEN,
  });
  if (mode === "redis-rest") {
    return [];
  }
  if (mode === "fail-closed-partial") {
    return [
      "RATE_LIMIT_REDIS_REST_URL/_TOKEN veya KV_REST_API_URL/_TOKEN üretimde birlikte dolu olmalı (OPS-5). Kısmi çift çalışma zamanını fail-closed yapar: form, LLM ucu ve API hız tavanı 503 döner. Kısmi RATE_LIMIT çifti KV ile tamamlanmaz.",
    ];
  }
  const vercelProduction = env.VERCEL_ENV?.trim() === "production";
  const singleNodeAck = filled(env, "RATE_LIMIT_SINGLE_NODE_ACK") && !vercelProduction;
  if (singleNodeAck) {
    return [];
  }
  return [
    "RATE_LIMIT_REDIS_REST_URL + RATE_LIMIT_REDIS_REST_TOKEN (veya KV_REST_API_URL + KV_REST_API_TOKEN) üretimde zorunlu (OPS-5). Boşken sayaç süreç-içidir ve her örnek kendi sayacını tutar: gerçek limit = limit × örnek. LLM maliyet koruması ve IP hız tavanı sessizce delinir. Tek süreçli bilinçli kurulumda RATE_LIMIT_SINGLE_NODE_ACK=1 yaz (Vercel Production'da sayılmaz).",
  ];
}

export function extraProductionBlocks(
  env: Record<string, string | undefined>,
): readonly string[] {
  if (env.NODE_ENV !== "production") {
    return [
      ...superAdminUuidProductionBlocks(env),
      ...mediaCdnProductionBlocks(env),
      ...rateLimitProductionBlocks(env),
    ];
  }
  const { database, direct } = inspectPostgresOps(env);
  const blocking: string[] = [];
  const vercel = env.VERCEL?.trim() === "1" || Boolean(env.VERCEL_ENV?.trim());

  if (database.present) {
    if (!database.poolerUsernameOk) {
      blocking.push(
        "DATABASE_URL havuz kullanıcısı postgres.<project-ref> olmalı (düz postgres tenant not found).",
      );
    } else if (database.hostClass === "loopback") {
      blocking.push(
        `DATABASE_URL loopback (lab) — üretim Direct veya transaction pooler ister. yetkin_rail_lab production .env'e yapışmaz.`,
      );
    } else if (database.hostClass === "unparseable") {
      blocking.push("DATABASE_URL URI parse edilemedi — Direct :5432 veya pooler :6543 beklenir.");
    } else if (vercel && isSupabaseDirectSessionUrl(env.DATABASE_URL ?? "")) {
      blocking.push(
        `DATABASE_URL Direct host — Vercel serverless IPv4 transaction pooler :${FORBIDDEN_POOLER_PORT} ister.`,
      );
    }
  }

  if (direct.present) {
    if (direct.transactionModeForbidden || direct.hostClass === "forbidden-pooler") {
      blocking.push(
        `DIRECT_URL transaction-mode/havuz (:${FORBIDDEN_POOLER_PORT} veya pooler.supabase.com) — migrate Direct :${DIRECT_POSTGRES_PORT} ister.`,
      );
    } else if (direct.hostClass === "loopback") {
      blocking.push(
        `DIRECT_URL loopback (lab) — üretim Direct db.<ref>.supabase.co:${DIRECT_POSTGRES_PORT} ister.`,
      );
    } else if (direct.hostClass === "unparseable") {
      blocking.push(`DIRECT_URL URI parse edilemedi — Direct session-mode beklenir.`);
    }
  }
  const paytr = inspectPaytrOps(env);
  if (paytr.triple === "configured" && paytr.mockCheckoutSet) {
    blocking.push("PAYTR_ALLOW_MOCK_CHECKOUT üretimde dolu — throw; CREDIT yok.");
  }
  if (
    paytr.triple === "configured" &&
    (paytr.appUrlClass === "unconfigured" ||
      paytr.appUrlClass === "unparseable" ||
      paytr.appUrlClass === "localhost" ||
      paytr.appUrlClass === "http-public")
  ) {
    blocking.push(
      "NEXT_PUBLIC_APP_URL üretimde https genel köken ister (localhost / http Bildirim URL'yi kırar).",
    );
  }
  blocking.push(...superAdminUuidProductionBlocks(env));
  blocking.push(...mediaCdnProductionBlocks(env));
  blocking.push(...rateLimitProductionBlocks(env));
  return blocking;
}

export function formatPostgresLine(row: PostgresUrlOps): string {
  if (!row.present) {
    return `${row.name}=unconfigured`;
  }
  const mode =
    row.hostClass === "supabase-pooler"
      ? row.port === FORBIDDEN_POOLER_PORT
        ? "transaction-pooler"
        : "session-pooler"
      : row.sessionMode
        ? "session-mode"
        : row.transactionModeForbidden && row.port === FORBIDDEN_POOLER_PORT
          ? "transaction-mode-YASAK"
          : row.transactionModeForbidden
            ? "session-pooler-YASAK"
            : "port-belirsiz";
  const protocol =
    row.name === "DIRECT_URL"
      ? row.okForDirectProtocol
        ? "direct-ok"
        : "direct-fail"
      : row.okForRuntime
        ? "runtime-ok"
        : "runtime-fail";
  return `${row.name} host=${row.hostClass} port=${row.port ?? "?"} ${mode} ${protocol}`;
}

export function formatPaytrLines(paytr: PaytrOps): string[] {
  return [
    `paytrTriple=${paytr.triple} sandboxSet=${paytr.sandboxSet ? "evet" : "hayır"} mockCheckoutSet=${paytr.mockCheckoutSet ? "evet" : "hayır"}`,
    `paytrWebhookPath=${paytr.webhookPath} ipAllowlistSet=${paytr.webhookIpAllowlistSet ? "evet" : "hayır"}`,
    `outboundPublicIp=${paytr.outboundPublicIp} (yenileme CAPI; eksik/geçersiz uyarı, deploy bloğu değil)`,
    `paytrAppUrl=${paytr.appUrlClass} (iFrame yetkisi panel; env yok)`,
    `trustedProxyHops=${paytr.trustedProxyHops} (CF+Vercel canlı reçete=${CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS}; kod boş varsayılan=1)`,
  ];
}

export function formatHealthSimLines(sim: HealthSimulation): string[] {
  return [
    `OPS-3 readiness env simülasyonu (ping=${sim.ping}; kamu /api/health bileşen basmaz):`,
    `  checks.db=${sim.checks.db}`,
    `  checks.supabaseAuth=${sim.checks.supabaseAuth}`,
    `  checks.inngest=${sim.checks.inngest}`,
    `  checks.payments=${sim.checks.payments}`,
    `  inngestServeMode=${sim.inngestServeMode} serveFailClosed=${sim.inngestServeFailClosed ? "evet" : "hayır"}`,
    `  ${sim.note}`,
  ];
}

export function formatSafeDefaultLines(ops: SafeDefaultOps): string[] {
  const smtp = ops.noticeSmtp;
  const llm = ops.llm;
  const lines = [
    "OPS-4 Güvenli varsayılanlar (sır yok; boş = dürüst kapalı):",
    `  devlabsPepper=${ops.devlabsPepper} (donmuş oda; üretim bloğu değil; kod varsayılanını env'e yapıştırma)`,
    `  jwtFallback=${ops.jwtFallback} (boş = JWKS-only; HS256 token düşer)`,
    `  noticeSmtp=${smtp.mode} host=${yesNo(smtp.host)} port=${yesNo(smtp.port)} user=${yesNo(smtp.user)} pass=${yesNo(smtp.pass)} from=${yesNo(smtp.mailFrom)} (gün 0 dolu olmalı; boşsa nakit durmaz)`,
    `  trustedProxyHops=${ops.trustedProxyHops} (CF+Vercel=2)`,
    `  railDronOrigins=${ops.railDronOrigins} (üretim doğru varsayılan: native-no-cors)`,
    `  superAdmin=${ops.superAdmin} (uuid-unset = SUPER_ADMIN_USER_ID boş; üretimde engelleyici, T-03 fail-closed)`,
    `  authRedirects=${ops.authRedirectPaths.join(" ")} originClass=${ops.appUrlClass} (Dashboard Redirect URLs; origin basılmaz)`,
    `  llm gemini=${yesNo(llm.gemini)} openai=${yesNo(llm.openai)} anthropic=${yesNo(llm.anthropic)}`,
    "OPS-5 Hız tavanı (lansman kararı 19 Ağustos 2026; Faz 2 üretim kapısı):",
    `  rateLimitStore=${ops.rateLimitStore} hosting=${ops.hosting} singleNodeAck=${ops.rateLimitSingleNodeAck ? "evet" : "hayır"}`,
  ];
  lines.push(...rateLimitStoreLines(ops.rateLimitStore, ops.hosting));
  if (ops.railDronOrigins === "allowlist-set") {
    lines.push(
      "  UYARI: RAIL_DRON_ORIGINS dolu — üretim/Closed Testing varsayılanı boş (CORS yok).",
    );
  }
  return lines;
}

/** Super Admin kontrol listesi — sır yok; canlı DB/PayTR paneli açılmaz. */
export function formatSuperAdminChecklistLines(
  env: Record<string, string | undefined>,
): string[] {
  const report = evaluateRuntimeReadiness(env);
  const smtp = inspectNoticeSmtp(env);
  const paytr = inspectPaytrOps(env);
  const serveMode = resolveInngestServeMode(env);
  const lines = [
    "OPS-6 Super Admin kontrol listesi (Sıra 7 — Merchant mühürü öncesi):",
    `  [ ] Inngest: serve=${serveMode} (üretim fail-closed=503; EVENT_KEY yoksa webhook defer 503, SDK crash yok)`,
    `  [ ] SMTP: mode=${smtp.mode} (gün 0 NOTICE_SMTP_HOST + NOTICE_MAIL_FROM dolu — akademi makbuzu E5; honest-skip/partial → mail atlanır, nakit durmaz)`,
    `  [ ] npm run ops:runtime-readiness → çıkış ${runtimeReadinessExitCode(report) === 0 ? "0 (beklenen lab)" : "1 (üretim bloğu)"}`,
    "  [ ] npm run ops:ghost-wallet-holds — PENDING wallet_id / ledger DEBIT hayalet sayımı (CREDIT yazmaz)",
    "  [ ] P3 DROP disk: prisma/migrations/20260822010000_drop_frozen_room_tables/migration.sql DROP TABLE mühürlü",
    `  [ ] PayTR üretim flag: sandboxSet=${paytr.sandboxSet ? "evet" : "hayır"} mockCheckoutSet=${paytr.mockCheckoutSet ? "evet" : "hayır"} (üretimde ikisi de yasak)`,
    "  [ ] Merchant lab iskeleti: vitest merchant-academy-lab + ops:t3-academy-loop (canlı panel ayrı idari kapı)",
    "  [ ] Split stub: beginHold/settle not_configured — Freelancer kazanç mühürü bu pakette verilmez",
  ];
  if (smtp.mode === "honest-skip" || smtp.mode === "partial") {
    lines.push(
      "  UYARI: Gün 0 SMTP eksik — müşteri akademi makbuzu/bildirim almaz. NOTICE_SMTP_HOST + NOTICE_MAIL_FROM doldur.",
    );
  }
  if (paytr.triple === "unconfigured") {
    lines.push(
      "  UYARI: PayTR üçlüsü eksik — tahsilat/yenileme kapalı veya blocked_config. Vercel env doğrulanana kadar deploy bloğu değildir.",
    );
  }
  if (paytr.outboundPublicIp !== "configured") {
    lines.push(
      `  UYARI: OUTBOUND_PUBLIC_IP ${paytr.outboundPublicIp} — yenileme CAPI çekimi blocked_config. Vercel env doğrulanana kadar deploy bloğu değildir.`,
    );
  }
  if (paytr.trustedProxyHops < CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS) {
    lines.push(
      `  UYARI: TRUSTED_PROXY_HOPS=${paytr.trustedProxyHops} — Cloudflare+Vercel canlı reçete ${CLOUDFLARE_VERCEL_TRUSTED_PROXY_HOPS}.`,
    );
  }
  if (smtp.mode === "partial") {
    lines.push(
      "  UYARI: SMTP partial — NOTICE_SMTP_HOST + NOTICE_MAIL_FROM birlikte veya ikisi de boş olmalı.",
    );
  }
  if (report.production && report.inngestServeFailClosed) {
    lines.push("  BLOK: üretimde Inngest serve fail-closed — valör/TTL durur.");
  }
  return lines;
}

export function formatFullRuntimeReadiness(env: Record<string, string | undefined>): {
  report: RuntimeReadinessReport;
  extraBlocking: readonly string[];
  body: string;
  exitCode: number;
} {
  const report = evaluateRuntimeReadiness(env);
  const extraBlocking = extraProductionBlocks(env);
  const postgres = inspectPostgresOps(env);
  const paytr = inspectPaytrOps(env);
  const health = simulateHealthEnv(env);
  const safeDefaults = inspectSafeDefaultOps(env);

  const lines = [
    formatRuntimeReadiness(report),
    "",
    "OPS-1 Database (sır yok, ping yok):",
    formatPostgresLine(postgres.database),
    formatPostgresLine(postgres.direct),
    `DIRECT_URL Direct :${DIRECT_POSTGRES_PORT}; DATABASE_URL runtime transaction pooler :${FORBIDDEN_POOLER_PORT} (session-mode pooler :${DIRECT_POSTGRES_PORT})`,
    "",
    "OPS-2 PayTR (webhook + iFrame kök):",
    ...formatPaytrLines(paytr),
    "",
    "OPS-3 Inngest (health simülasyon):",
    ...formatHealthSimLines(health),
    "",
    ...formatSafeDefaultLines(safeDefaults),
    "",
    ...formatSuperAdminChecklistLines(env),
  ];

  if (extraBlocking.length > 0) {
    lines.push("", "Ek üretim bloğu (ops script):");
    for (const row of extraBlocking) {
      lines.push(`- ${row}`);
    }
  }

  const kernelCode = runtimeReadinessExitCode(report);
  const extraCode = extraBlocking.length > 0 ? 1 : 0;
  const exitCode = kernelCode !== 0 || extraCode !== 0 ? 1 : 0;

  return { report, extraBlocking, body: lines.join("\n"), exitCode };
}
