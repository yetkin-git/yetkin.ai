import { NextResponse } from "next/server";
import { buildV1FailBody, canonicalApiPathname } from "@/lib/kernel/http/api-v1";
import { v1EnvelopeHeaders } from "@/lib/kernel/http/unversioned-sunset";
import { REQUEST_ID_HEADER, resolveRequestId } from "@/lib/kernel/http/request-id";
import {
  OUTREACH_UNSUBSCRIBE_RATE_PREFIX,
  type RateLimitDecision,
  type RateLimitWindow,
} from "@/lib/kernel/security/rate-limit-port";
import { resolveRateLimitPort } from "@/lib/kernel/security/rate-limit-runtime";
import { resolveTrustedForwardedIp } from "@/lib/kernel/security/trusted-proxy";

export type HttpRateLimitConfig = RateLimitWindow;

export type HttpRateLimitResult = RateLimitDecision & {
  headers: Record<string, string>;
};

const TEN_MINUTES_MS = 10 * 60_000;
const ONE_DAY_MS = 24 * 60 * 60_000;

let httpRateLimitPort = resolveRateLimitPort();

export const HTTP_RATE_LIMITS = {
  walletTopUpIp: { keyPrefix: "wallet-top-up-ip", limit: 8, windowMs: TEN_MINUTES_MS },
  walletTopUpUser: { keyPrefix: "wallet-top-up-user", limit: 4, windowMs: TEN_MINUTES_MS },
  checkoutIp: { keyPrefix: "checkout-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  checkoutUser: { keyPrefix: "checkout-user", limit: 30, windowMs: TEN_MINUTES_MS },
  financialMutationIp: { keyPrefix: "financial-mutation-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  /**
   * `/generate` ve diğer LLM POST'ları — IP başına.
   * Sosyal / CGNAT çıkışında 20/10 dk meşru kitleyi kesiyordu. Maliyet tavanı
   * misafir cihaz kotası ve üye kredisindedir; bu kalkan yalnız patlamayı keser.
   */
  llmIp: { keyPrefix: "llm-ip", limit: 60, windowMs: TEN_MINUTES_MS },
  llmUser: { keyPrefix: "llm-user", limit: 12, windowMs: TEN_MINUTES_MS },
  aiChatUser: { keyPrefix: "ai-chat-user", limit: 5, windowMs: ONE_DAY_MS },
  careerCoachUser: { keyPrefix: "career-coach-user", limit: 20, windowMs: ONE_DAY_MS },
  /** Kariyer sınav / SWOT / pulse / desk / vize — oturum bazlı burst. */
  careerUser: { keyPrefix: "career-user", limit: 40, windowMs: TEN_MINUTES_MS },
  /** Kamu vitrinden iletişim talebi. */
  careerContactIp: { keyPrefix: "career-contact-ip", limit: 8, windowMs: TEN_MINUTES_MS },
  /** Kamuya açık mühür doğrulama (HMAC / hash). */
  careerVerifyIp: { keyPrefix: "career-verify-ip", limit: 60, windowMs: TEN_MINUTES_MS },
  /** Akademi seviye tespiti önizleme — anonim notlandırma (DB+CPU), mühür yazmaz. */
  academyExamPreviewIp: { keyPrefix: "academy-exam-preview-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  /** Akademi sertifika mühür doğrulama GET — kamu, hash yüksek entropili. */
  academyCertificateVerifyIp: { keyPrefix: "academy-certificate-verify-ip", limit: 60, windowMs: TEN_MINUTES_MS },
  /** Form koçu — IP burst (misafir + üye ortak kenar). */
  formCoachIp: { keyPrefix: "form-coach-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  /** Form koçu — oturum/guest kova (10 dk / 20). */
  formCoachUser: { keyPrefix: "form-coach-user", limit: 20, windowMs: TEN_MINUTES_MS },
  authIp: { keyPrefix: "auth-ip", limit: 40, windowMs: TEN_MINUTES_MS },
  adminIp: { keyPrefix: "admin-ip", limit: 20, windowMs: TEN_MINUTES_MS },
  yetkinhibeMatchUser: { keyPrefix: "yetkinhibe-match-user", limit: 30, windowMs: TEN_MINUTES_MS },
  yetkinhibeCatalogIp: { keyPrefix: "yetkinhibe-catalog-ip", limit: 60, windowMs: TEN_MINUTES_MS },
  yetkinhibeExportUser: { keyPrefix: "yetkinhibe-export-user", limit: 30, windowMs: TEN_MINUTES_MS },
  tetkikPublicIp: { keyPrefix: "tetkik-public-ip", limit: 8, windowMs: TEN_MINUTES_MS },
  /** Tetkik anlık önizleme — hafif meta okuma (kota/kredi düşmez, LLM yok). */
  tetkikPreviewIp: { keyPrefix: "tetkik-preview-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  /**
   * S-01 — Tezgâh üretim hattı kullanıcı bazlı tavan.
   *
   * Kenar `llmIp` (60/10dk) **IP başına** çalışır; bir çıkış IP'sini paylaşan yüzlerce
   * kullanıcı (CGNAT, kurumsal NAT) aynı kovayı paylaşır. Bu tavan kullanıcı/guest
   * kimliği başına sayılır: paylaşılan IP adaletsizliği kapanır ve `AI_PLATFORM_DAILY_CAP_MINOR`
   * tek kalkanının tek IP'den tüketilmesi engellenir.
   */
  tezgahGenerateUser: { keyPrefix: "tezgah-generate-user", limit: 30, windowMs: TEN_MINUTES_MS },
  tezgahGrantDossierUser: { keyPrefix: "tezgah-grant-dossier-user", limit: 10, windowMs: TEN_MINUTES_MS },
  /**
   * Misafir üretim — cihaz çerezinden bağımsız günlük IP tavanı.
   * Cihaz kovası (`guest:` + IP + çerez) çerez döndürülerek aşılır.
   * 24/gün paylaşılan çıkışa (ev, ofis, CGNAT) birkaç cihaz bırakır;
   * sayaç `resolveRateLimitPort` ile üretimde Redis/KV, laboratuvarda süreç belleğidir.
   */
  tezgahGuestIpDay: { keyPrefix: "tezgah-guest-ip-day", limit: 24, windowMs: ONE_DAY_MS },
  tezgahQuotaReadIp: { keyPrefix: "tezgah-quota-read-ip", limit: 60, windowMs: TEN_MINUTES_MS },
  tezgahOffersReadIp: { keyPrefix: "tezgah-offers-read-ip", limit: 60, windowMs: TEN_MINUTES_MS },
  /** Site yayınlama ve özel alan adı — oturum başına yazma tavanı (LLM çağrısı yok). */
  tezgahHostingUser: { keyPrefix: "tezgah-hosting-user", limit: 20, windowMs: TEN_MINUTES_MS },
  /** Web Site Oluşturucu AI alan doldurma — IP burst ve aktör tavanı (LITE_STREAM). */
  dukkanAutofillIp: { keyPrefix: "dukkan-autofill-ip", limit: 20, windowMs: TEN_MINUTES_MS },
  dukkanAutofillUser: { keyPrefix: "dukkan-autofill-user", limit: 15, windowMs: TEN_MINUTES_MS },
  /** Sohbetle site düzenleme — LLM çağrısı var; oturum başına tavan (hak düşümü ayrıca atomiktir). */
  tezgahReviseUser: { keyPrefix: "tezgah-revise-user", limit: 10, windowMs: TEN_MINUTES_MS },
  /** Tezgâh çıktı geri bildirim ucu — IP başına hafif yazma tavanı. */
  tezgahFeedbackIp: { keyPrefix: "tezgah-feedback-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  /** Misafir checkout — kart denemesi patlamasını keser. E-posta tekilliği handler'da. */
  guestCheckoutIp: { keyPrefix: "guest-checkout-ip", limit: 5, windowMs: TEN_MINUTES_MS },
  /** `/claim/[token]` şifre belirleme — kaba kuvvet ve token denemesi. */
  claimOrderIp: { keyPrefix: "claim-order-ip", limit: 10, windowMs: TEN_MINUTES_MS },
  /** Kurumsal teklif formu — IP başına (lead). */
  leadIp: { keyPrefix: "kurumsal-lead", limit: 5, windowMs: TEN_MINUTES_MS },
  /** Ücretsiz araç lead yakalama — IP başına. */
  publicLeadIp: { keyPrefix: "public-lead-ip", limit: 5, windowMs: TEN_MINUTES_MS },
  /** Anonim dönüşüm sayacı — DB upsert patlamasını keser; kova anahtarı ham IP değil tuzlu özetdir. */
  metricsEventIpHash: { keyPrefix: "metrics-event-ip-hash", limit: 120, windowMs: TEN_MINUTES_MS },
  /** Kurumsal ilan oluşturma — IP+userId (O-03 / F2.8). */
  kurumsalIlanUser: { keyPrefix: "kurumsal-ilan-user", limit: 8, windowMs: TEN_MINUTES_MS },
  /** Kurumsal başvuru — IP+userId (O-03 / F2.8). */
  kurumsalApplyUser: { keyPrefix: "kurumsal-apply-user", limit: 8, windowMs: TEN_MINUTES_MS },
  /** Kenar: kurumsal mutasyon yolları IP burst. */
  kurumsalMutationIp: { keyPrefix: "kurumsal-mutation-ip", limit: 20, windowMs: TEN_MINUTES_MS },
  /**
   * Tek tıkla RET. Oturumsuz uç; jeton imzalı olsa da uç noktayı yoklamak için
   * saniyede yüzlerce istek atılabilir. 10 dakikada 20 yeterli, kötüye kullanımı keser.
   * Redis erişilemezse veya gövde okunamazsa bu kova süreç-içi pencereye iner
   * (`redis-rate-limit-port`); gerçek sayaç doluysa yine 429 döner.
   */
  outreachUnsubscribeIp: {
    keyPrefix: OUTREACH_UNSUBSCRIBE_RATE_PREFIX,
    limit: 20,
    windowMs: TEN_MINUTES_MS,
  },
  /**
   * Sosyal masa yazmaları. Her çağrı platform/LLM'e çıkar; çift tık ve kazara
   * tekrar LLM tavanını yiyordu. IP başına 10 dakikada 30 yeterli.
   */
  socialWriteIp: { keyPrefix: "social-write-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  /** Meta yorum webhook'u — imza doğrulaması öncesi gövde patlamasını keser. */
  socialWebhookIp: { keyPrefix: "social-webhook-ip", limit: 120, windowMs: TEN_MINUTES_MS },
  /** Kamu web destek formu — IP başına. */
  supportContactIp: { keyPrefix: "support-contact-ip", limit: 8, windowMs: TEN_MINUTES_MS },
  /** Kamu vitrin kupon quote — stok düşmez; IP burst. */
  storefrontQuoteIp: { keyPrefix: "storefront-quote-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  storefrontCheckoutIp: { keyPrefix: "storefront-checkout-ip", limit: 12, windowMs: TEN_MINUTES_MS },
  /** Destek masası yazmaları — Super Admin; çift tık / burst. */
  supportWriteIp: { keyPrefix: "support-write-ip", limit: 30, windowMs: TEN_MINUTES_MS },
  /** Resend inbound webhook — imza doğrulaması öncesi gövde patlamasını keser. */
  supportWebhookIp: { keyPrefix: "support-webhook-ip", limit: 120, windowMs: TEN_MINUTES_MS },
  /**
   * Pazaryeri kurulum `scan`/`activate` — her çağrı pazaryerine gerçek GET atar
   * (Amazon'da ayrıca LWA token POST). Kenarda IP, handler'da kullanıcı kimliği
   * ile sayılır; kota suistimali ve credential brute-force'u keser.
   */
  commerceSetupScanUser: { keyPrefix: "commerce-setup-scan-user", limit: 10, windowMs: TEN_MINUTES_MS },
} as const;

export const HTTP_RATE_LIMIT_ERROR = "Çok fazla istek. Biraz sonra yeniden dene.";

const FINANCIAL_EXACT_PATHS = new Set([
  "/api/wallet/top-up",
  "/api/freelancer/jobs",
]);

const FINANCIAL_SUFFIXES = [
  "/purchase",
  "/lock",
  "/award",
  "/refund",
  "/release",
  "/confirm",
  "/accept",
] as const;

const LLM_EXACT_PATHS = new Set([
  "/api/ai/chat",
  "/api/ai/form-coach",
  "/api/career/coach",
  "/api/tezgah/dukkan/autofill",
  "/api/tezgah/studio-photo",
]);
function withRateLimitHeaders(decision: RateLimitDecision): HttpRateLimitResult {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
  };
  if (!decision.allowed) {
    headers["Retry-After"] = String(decision.retryAfterSec);
  }
  return { ...decision, headers };
}

export function resolveRequestIp(
  request: Request,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return resolveTrustedForwardedIp(request.headers, env);
}

export async function consumeHttpRateLimit(
  identityKey: string,
  config: HttpRateLimitConfig,
  now: number = Date.now(),
): Promise<HttpRateLimitResult> {
  return withRateLimitHeaders(await httpRateLimitPort.consume(identityKey, config, now));
}

export async function applyHttpRateLimit(
  request: Request,
  config: HttpRateLimitConfig,
  extraIdentity?: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<HttpRateLimitResult> {
  const ip = resolveRequestIp(request, env);
  const identity = extraIdentity?.trim() ? `${ip}:${extraIdentity.trim()}` : ip;
  return consumeHttpRateLimit(identity, config);
}

export function isLlmMutationPath(pathname: string): boolean {
  const path = canonicalApiPathname(pathname);
  return LLM_EXACT_PATHS.has(path) || path.endsWith("/generate");
}

const CHECKOUT_EXACT_PATHS = new Set(["/api/tezgah/checkout", "/api/junior-pilot/checkout"]);

export function isCheckoutMutationPath(pathname: string): boolean {
  const path = canonicalApiPathname(pathname);
  if (CHECKOUT_EXACT_PATHS.has(path)) {
    return true;
  }
  return /^\/api\/commerce\/stores\/[^/]+\/subscription$/.test(path);
}

export function isFinancialMutationPath(pathname: string): boolean {
  const path = canonicalApiPathname(pathname);
  if (FINANCIAL_EXACT_PATHS.has(path)) {
    return true;
  }
  return FINANCIAL_SUFFIXES.some((suffix) => path.endsWith(suffix));
}

/** Kurumsal ilan / başvuru / lead mutasyon yolları — kenar IP tavanı (O-03 / F2.8). */
export function isKurumsalMutationPath(pathname: string): boolean {
  const path = canonicalApiPathname(pathname);
  if (path === "/api/lead" || path === "/api/kurumsal/ilanlar" || path === "/api/kurumsal/satin-al") {
    return true;
  }
  if (path.startsWith("/api/kurumsal/ilanlar/")) {
    return true;
  }
  if (/^\/api\/ilan\/[^/]+\/basvuru(?:\/teslim)?$/.test(path)) {
    return true;
  }
  return false;
}

export function matchEdgeRateLimit(
  pathname: string,
  method: string,
): HttpRateLimitConfig | null {
  const path = canonicalApiPathname(pathname);
  const verb = method.toUpperCase();
  if (verb === "OPTIONS") {
    return null;
  }
  if (path === "/api/wallet/top-up" && verb === "POST") {
    return HTTP_RATE_LIMITS.walletTopUpIp;
  }
  if (isCheckoutMutationPath(path) && verb !== "GET" && verb !== "HEAD") {
    return HTTP_RATE_LIMITS.checkoutIp;
  }
  if (isLlmMutationPath(path) && verb === "POST") {
    return HTTP_RATE_LIMITS.llmIp;
  }
  if (isFinancialMutationPath(path) && verb !== "GET" && verb !== "HEAD") {
    return HTTP_RATE_LIMITS.financialMutationIp;
  }
  if (path === "/api/public-lead" && verb === "POST") {
    return HTTP_RATE_LIMITS.publicLeadIp;
  }
  // `/api/metrics/event` kenarda ham IP kovası açmaz; route içinde tuzlu özetle sınırlanır.
  if (isKurumsalMutationPath(path) && verb !== "GET" && verb !== "HEAD") {
    if (path === "/api/lead") {
      return HTTP_RATE_LIMITS.leadIp;
    }
    return HTTP_RATE_LIMITS.kurumsalMutationIp;
  }
  if (path === "/api/auth" || path.startsWith("/api/auth/")) {
    return HTTP_RATE_LIMITS.authIp;
  }
  if (path === "/api/outreach/unsubscribe") {
    return HTTP_RATE_LIMITS.outreachUnsubscribeIp;
  }
  if (path === "/api/admin/funnel" || path === "/api/admin/ai-models") {
    return HTTP_RATE_LIMITS.adminIp;
  }
  // Sosyal masa Super Admin yazar; LLM ve platform çağrısı tetikler (O-09).
  if (
    (path === "/api/admin/social" ||
      path === "/api/admin/social/publish" ||
      path === "/api/admin/social/reply" ||
      path === "/api/admin/social/inbound") &&
    verb !== "GET" &&
    verb !== "HEAD"
  ) {
    return HTTP_RATE_LIMITS.socialWriteIp;
  }
  // Meta yorum webhook'u imzalıdır; yine de istem dışı gövde patlamasını kes.
  if (path === "/api/webhooks/meta/comments" && verb === "POST") {
    return HTTP_RATE_LIMITS.socialWebhookIp;
  }
  if (path === "/api/support/contact" && verb === "POST") {
    return HTTP_RATE_LIMITS.supportContactIp;
  }
  if (path === "/api/admin/support" && verb !== "GET" && verb !== "HEAD") {
    return HTTP_RATE_LIMITS.supportWriteIp;
  }
  if (path === "/api/webhooks/resend/inbound" && verb === "POST") {
    return HTTP_RATE_LIMITS.supportWebhookIp;
  }
  // Kurulum scan/activate pazaryerine gerçek istek atar; kenar IP tavanı.
  if (/^\/api\/commerce\/stores\/[^/]+\/setup$/.test(path) && verb === "POST") {
    return HTTP_RATE_LIMITS.commerceSetupScanUser;
  }
  return null;
}

export function rateLimitedJsonResponse(
  result: HttpRateLimitResult,
  request?: Request,
): NextResponse {
  const requestId = request ? resolveRequestId(request) : crypto.randomUUID();
  return NextResponse.json(buildV1FailBody(HTTP_RATE_LIMIT_ERROR, requestId), {
    status: 429,
    headers: {
      ...result.headers,
      [REQUEST_ID_HEADER]: requestId,
      ...v1EnvelopeHeaders(),
    },
  });
}

/** Test sızıntısını keser — üretim çağırmaz. Env stub sonrası portu yeniden bağlar. */
export function resetHttpRateLimitBucketsForTests(): void {
  httpRateLimitPort.resetForTests();
  httpRateLimitPort = resolveRateLimitPort();
}
