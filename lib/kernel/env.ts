import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LIVE_BROADCAST_SHUTDOWN: z.string().optional(),
  SITE_MAINTENANCE_FREEZE: z.string().optional(),
  SITE_MAINTENANCE_BYPASS_TOKEN: z.string().optional(),
  MAINTENANCE_BYPASS_SECRET: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().optional(),
  NEXT_PUBLIC_SETTLEMENT_CURRENCY: z.string().optional(),
  NEXT_PUBLIC_GA_ID: z.string().optional(),
  /** GA4 Measurement Protocol — PayTR begin_checkout. Boşsa sunucu olayı gitmez. */
  GA4_CHECKOUT_API_SECRET: z.string().optional(),
  GA4_PROPERTY_ID: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_CLIENT_EMAIL: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: z.string().optional(),
  GOOGLE_SITE_VERIFICATION: z.string().optional(),
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: z.string().optional(),
  SITE_CONTENT_REVISED_AT: z.string().optional(),
  PAYTR_MERCHANT_ID: z.string().optional(),
  PAYTR_MERCHANT_KEY: z.string().optional(),
  PAYTR_MERCHANT_SALT: z.string().optional(),
  PAYTR_SANDBOX: z.string().optional(),
  PAYTR_ALLOW_LIVE_CHECKOUT_IN_DEV: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GOOGLE_API_KEY: z.string().optional(),
  LINKEDIN_CLIENT_ID: z.string().optional(),
  LINKEDIN_ORGANIZATION_ID: z.string().optional(),
  LINKEDIN_ACCESS_TOKEN: z.string().optional(),
  LINKEDIN_API_VERSION: z.string().optional(),
  /** LinkedIn jeton bitiş tarihi (ISO 8601). Boşsa kartta geri sayım basılmaz. */
  LINKEDIN_TOKEN_EXPIRES_AT: z.string().optional(),
  X_API_KEY: z.string().optional(),
  X_API_SECRET: z.string().optional(),
  X_ACCESS_TOKEN: z.string().optional(),
  X_ACCESS_TOKEN_SECRET: z.string().optional(),
  /** Son X jeton rotasyonu (ISO 8601). Kartta geri sayım referansı. */
  X_ACCESS_TOKEN_LAST_ROTATED_AT: z.string().optional(),
  X_BEARER_TOKEN: z.string().optional(),
  META_ADS_ACCESS_TOKEN: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  /** Meta yorum webhook abonelik doğrulaması (`hub.verify_token`). */
  META_WEBHOOK_VERIFY_TOKEN: z.string().optional(),
  META_PAGE_ID: z.string().optional(),
  META_PAGE_ACCESS_TOKEN: z.string().optional(),
  /** Meta sayfa jetonu bitiş tarihi (ISO 8601). Boşsa geri sayım basılmaz. */
  META_PAGE_ACCESS_TOKEN_EXPIRES_AT: z.string().optional(),
  META_INSTAGRAM_USER_ID: z.string().optional(),
  /** Sosyal CTA kökeni. Boşsa NEXT_PUBLIC_APP_URL veya https://yetkin.ai. */
  SOCIAL_ORIGIN: z.string().optional(),
  /** Sosyal otonom yayın şalteri. `1`/`true` değilse zamanlanmış satır ağa çıkmaz. */
  SOCIAL_AUTOPUBLISH_ENABLED: z.string().optional(),
  /**
   * Kanal şalterleri — **env yedeği**. Panelden yazılan `social_settings` satırı
   * varsa o kazanır. Boş değer varsayılana düşer (LinkedIn/Meta/X açık, Gemini kapalı).
   */
  SOCIAL_LINKEDIN_ENABLED: z.string().optional(),
  SOCIAL_META_ENABLED: z.string().optional(),
  SOCIAL_X_ENABLED: z.string().optional(),
  /** Gemini kapısı: içerik üretimi **ve** L1 otomatik yorum yanıtı. Boşsa kapalı. */
  SOCIAL_GEMINI_AUTO_REPLY_ENABLED: z.string().optional(),
  /** L1 otomatik yanıt güven eşiği 0–100. Boşsa 80. */
  SOCIAL_AUTO_REPLY_CONFIDENCE: z.string().optional(),
  /** Günlük otonom yayın tavanı (TRT günü). Boşsa 4. */
  SOCIAL_DAILY_LIMIT: z.string().optional(),
  /** Platform başına saatlik otonom tavan. Boşsa 1. */
  SOCIAL_PLATFORM_HOURLY_LIMIT: z.string().optional(),
  /**
   * Türkiye özel gün/hafta takvimi. Boşsa açık (`true`). Panel satırı
   * (`social_settings.special_days_enabled`) varsa o kazanır.
   */
  SOCIAL_SPECIAL_DAYS_ENABLED: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_PLATFORM_DAILY_CAP_MINOR: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  NEXT_PUBLIC_MEDIA_BASE_URL: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_ENDPOINT: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  SUPABASE_JWT_SECRET: z.string().optional(),
  SUPABASE_SECRET_KEY: z.string().optional(),
  INNGEST_EVENT_KEY: z.string().optional(),
  INNGEST_SIGNING_KEY: z.string().optional(),
  PLATFORM_TREASURY_USER_ID: z.string().optional(),
  SHADOW_DATABASE_URL: z.string().optional(),
  DEVLABS_KEY_PEPPER: z.string().optional(),
  SUPER_ADMIN_USER_ID: z.string().optional(),
  CANONICAL_SUPER_ADMIN_EMAIL: z.string().optional(),
  DRON_JUNIOR_OPEN: z.string().optional(),
  DRON_JUNIOR_ROOM_OPEN: z.string().optional(),
  DRON_YETKINHIBE_OPEN: z.string().optional(),
  JUNIOR_BETA_ALLOWLIST: z.string().optional(),
  JUNIOR_ALLOWED_EMAILS: z.string().optional(),
  JUNIOR_CHECKOUT_OPEN: z.string().optional(),
  JUNIOR_INVOICE_SEAL_KEY: z.string().optional(),
  COMMERCE_CREDENTIAL_ENCRYPTION_KEY: z.string().optional(),
  COMMERCE_SELLER_BINDING_HMAC_SECRET: z.string().optional(),
  COMMERCE_WEBHOOK_SECRET_TRENDYOL: z.string().optional(),
  COMMERCE_OS_WEBHOOK_SECRET: z.string().optional(),
  COMMERCE_ALLOW_SIMULATION: z.string().optional(),
  /**
   * Misafir kota öznesi ve cihaz çerezi HMAC tuzu (`lib/tezgah/guest-device.ts`).
   * Üretimde ≥32 bayt rastgele değer olmalı; boşsa sabit uygulama tuzuna düşer ve
   * üretimde `operator_attention` uyarısı basılır. Döndürülürse tüm misafir
   * sayaçları sıfırdan başlar (duyurulmalı).
   */
  GUEST_SUBJECT_SALT: z.string().optional(),
  OUTBOUND_PUBLIC_IP: z.string().optional(),
  ACADEMY_EXAM_SITTING_SECRET: z.string().optional(),
  CAREER_SEAL_HMAC_SECRET: z.string().optional(),
  ACADEMY_MEDIA_READ: z.string().optional(),
  ACADEMY_SEAL_DROP_MISSING: z.string().optional(),
  PAYTR_ALLOW_MOCK_CHECKOUT: z.string().optional(),
  PAYTR_WEBHOOK_IP_ALLOWLIST: z.string().optional(),
  E2E_BASE_URL: z.string().optional(),
  E2E_T3_EMAIL: z.string().optional(),
  E2E_T3_PASSWORD: z.string().optional(),
  E2E_T4_WORKER_EMAIL: z.string().optional(),
  E2E_T4_WORKER_PASSWORD: z.string().optional(),
  E2E_T4_CLIENT_EMAIL: z.string().optional(),
  E2E_T4_CLIENT_PASSWORD: z.string().optional(),
  STAGING_APP_URL: z.string().optional(),
  NOTICE_SMTP_HOST: z.string().optional(),
  NOTICE_SMTP_PORT: z.string().optional(),
  NOTICE_SMTP_USER: z.string().optional(),
  NOTICE_SMTP_PASS: z.string().optional(),
  NOTICE_MAIL_FROM: z.string().optional(),
  AUTH_SMTP_HOST: z.string().optional(),
  AUTH_SMTP_PORT: z.string().optional(),
  AUTH_SMTP_USER: z.string().optional(),
  AUTH_SMTP_PASS: z.string().optional(),
  AUTH_MAIL_FROM: z.string().optional(),
  AUTH_RESEND_API_KEY: z.string().optional(),
  AUTH_EMAIL_HOOK_SECRET: z.string().optional(),
  /**
   * Resend Inbound webhook sırı (`whsec_…`). AUTH_EMAIL_HOOK_SECRET ile paylaşılmaz.
   * Boşsa gelen e-posta webhook'u imza doğrulayamaz (fail-closed 401).
   */
  SUPPORT_INBOUND_WEBHOOK_SECRET: z.string().optional(),
  /** Destek yanıtı From. Boşsa `Yetkin Destek <destek@yetkin.ai>`. */
  SUPPORT_MAIL_FROM: z.string().optional(),
  /** `1`/`true` değilse L1 otomatik gönderim kapalı; taslak admin masasına düşer. */
  SUPPORT_AUTO_REPLY_ENABLED: z.string().optional(),
  /** Günlük L1 otomatik yanıt tavanı (TRT günü). Boşsa 40. */
  SUPPORT_DAILY_AUTO_REPLY_LIMIT: z.string().optional(),
  /** L1 güven eşiği 0–100. Boşsa 80. */
  SUPPORT_AUTO_REPLY_CONFIDENCE: z.string().optional(),
  /** Opsiyonel: L2 taslak eskalasyon uyarısı. Boşsa uyarı postası atılmaz. */
  SUPPORT_NOTIFY_EMAIL: z.string().optional(),
  /**
   * B2B outreach gönderen adresi. Transactional alan adından AYRIDIR
   * (ör. `ekip@iletisim.yetkin.ai`). Boşsa outreach gönderimi fail-closed durur.
   */
  OUTREACH_FROM_EMAIL: z.string().optional(),
  /** Tek tıkla RET bağlantısının HMAC anahtarı. Boşsa RET bağlantısı üretilmez. */
  OUTREACH_UNSUBSCRIBE_SECRET: z.string().optional(),
  RAIL_DRON_ORIGINS: z.string().optional(),
  TRUSTED_PROXY_HOPS: z.string().optional(),
  RATE_LIMIT_REDIS_REST_URL: z.string().optional(),
  RATE_LIMIT_REDIS_REST_TOKEN: z.string().optional(),
  /**
   * Vercel KV / Upstash REST. `RATE_LIMIT_REDIS_REST_*` boşken hız tavanı yedeği
   * (`rate-limit-runtime`). İkisi birden dolu olmalı; kısmi fail-closed.
   */
  KV_REST_API_URL: z.string().optional(),
  KV_REST_API_TOKEN: z.string().optional(),
  /**
   * OPS-5 (Faz 2) — tek süreçli bilinçli kabul. Boşsa üretimde Redis çifti zorunlu.
   * Vercel Production'da sayılmaz (`ops:runtime-readiness`).
   */
  RATE_LIMIT_SINGLE_NODE_ACK: z.string().optional(),
  DASHBOARD_PULSE_ROOM_TIMEOUT_MS: z.string().optional(),
  DASHBOARD_PULSE_LOAD_BUDGET_MS: z.string().optional(),
  DASHBOARD_PULSE_ROOM_CONCURRENCY: z.string().optional(),
  PRISMA_POOL_MAX: z.string().optional(),
  PRISMA_POOL_TIMEOUT_MS: z.string().optional(),
  KERNEL_BACKGROUND_READ_TIMEOUT_MS: z.string().optional(),
  DB_READ_TIMEOUT_MS: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(source);
}

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  cached ??= parseEnv();
  return cached;
}
