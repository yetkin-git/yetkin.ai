-- Sosyal Medya Masası — canlı şalterler (DB + env fallback) ve L1/L2 gelen etkileşim disiplini.
--
-- 1) social_settings: tek satır (`id = 'social-engine'`). DB satırı env yedeğinin önüne geçer.
--    Satır yoksa `.env` (`SOCIAL_AUTOPUBLISH_ENABLED`, `SOCIAL_META_ENABLED`, ...) okunur.
-- 2) social_inbound_messages: L1 otomatik yanıt izi (auto_replied, ai_confidence, escalation_reason).
-- 3) super_admin_audit_logs: `social.settings` eylemi (şalter değişimi denetim mührü).
--
-- FORCE RLS: her iki tablo da kapsamsız deny politikası alır. PostgREST yazma politikası
-- üretilmez (INSERT/UPDATE/DELETE politikası yok).

CREATE TABLE IF NOT EXISTS "social_settings" (
    "id" TEXT NOT NULL,
    "key" VARCHAR(80) NOT NULL,
    "autopublish_enabled" BOOLEAN NOT NULL DEFAULT false,
    "meta_enabled" BOOLEAN NOT NULL DEFAULT true,
    "linkedin_enabled" BOOLEAN NOT NULL DEFAULT true,
    "x_enabled" BOOLEAN NOT NULL DEFAULT true,
    "gemini_auto_reply_enabled" BOOLEAN NOT NULL DEFAULT false,
    "auto_reply_confidence_floor" INTEGER NOT NULL DEFAULT 80,
    "updated_by" VARCHAR(40),
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "social_settings_key_key" UNIQUE ("key"),
    CONSTRAINT "social_settings_confidence_range"
      CHECK ("auto_reply_confidence_floor" >= 0 AND "auto_reply_confidence_floor" <= 100)
);

-- Tek satır: ikinci ayar satırı açılmaz. Panel upsert ile aynı satırı yazar.
CREATE UNIQUE INDEX IF NOT EXISTS "social_settings_singleton_idx"
  ON "social_settings" ((true));

ALTER TABLE "social_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "social_settings" FORCE ROW LEVEL SECURITY;

ALTER TABLE "social_inbound_messages"
  ADD COLUMN IF NOT EXISTS "auto_replied" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "social_inbound_messages"
  ADD COLUMN IF NOT EXISTS "ai_confidence" INTEGER;
ALTER TABLE "social_inbound_messages"
  ADD COLUMN IF NOT EXISTS "escalation_reason" VARCHAR(80) NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'social_inbound_messages_ai_confidence_range'
  ) THEN
    ALTER TABLE "social_inbound_messages"
      ADD CONSTRAINT "social_inbound_messages_ai_confidence_range"
      CHECK ("ai_confidence" IS NULL OR ("ai_confidence" >= 0 AND "ai_confidence" <= 100));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "social_inbound_messages_status_auto_replied_idx"
  ON "social_inbound_messages"("status", "auto_replied");

DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH tbl IN ARRAY ARRAY['social_settings', 'social_inbound_messages'] LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = tbl
          AND policyname = 'rls_deny_unscoped'
      ) THEN
        EXECUTE format(
          'CREATE POLICY rls_deny_unscoped ON public.%I FOR SELECT TO anon, authenticated USING (false)',
          tbl
        );
      END IF;
    END LOOP;
  END IF;
END $$;

-- Denetim eylemi: şalter değişimi (jeton ve anahtar değeri yazılmaz).
ALTER TABLE "super_admin_audit_logs" DROP CONSTRAINT IF EXISTS "super_admin_audit_logs_action_known";

ALTER TABLE "super_admin_audit_logs"
  ADD CONSTRAINT "super_admin_audit_logs_action_known"
  CHECK ("action" IN (
    'catalog_publish',
    'catalog_price',
    'license_grant',
    'manual_refund',
    'certificate_revoke',
    'room_flag',
    'b2b_switch',
    'b2b_send',
    'ai_model_bind',
    'employer_verify',
    'offer_request_status',
    'outreach_switch',
    'outreach_draft',
    'outreach_send',
    'outreach_import',
    'social.publish',
    'social.publish.auto',
    'social.edit',
    'social.archive',
    'social.settings',
    'social.reply.auto',
    'social.reply.admin',
    'support.draft',
    'support.send',
    'support.close',
    'support.ignore',
    -- Go-live: sonraki mühürlerle aynı allowlist (tezgah.hosting.*) — eski CHECK
    -- yeniden uygulanınca mevcut denetim satırlarını kırmaz.
    'tezgah.hosting.publish',
    'tezgah.hosting.domain',
    'tezgah.hosting.revise'
  ));
