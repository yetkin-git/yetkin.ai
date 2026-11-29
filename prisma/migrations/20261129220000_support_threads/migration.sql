-- Destek konuşması ve mesajı. Super Admin. Sahiplik kolonu yoktur.
-- FORCE RLS. PostgREST yazma politikası üretilmez. anon/authenticated SELECT USING false.
-- external_id / external_key tekildir: tekrar teslim aynı satırı açmaz.

CREATE TYPE "SupportChannel" AS ENUM ('EMAIL', 'WEB');
CREATE TYPE "SupportThreadStatus" AS ENUM (
  'NEW',
  'AI_SENT',
  'AWAITING_ADMIN',
  'DRAFT_READY',
  'SENT',
  'CLOSED',
  'IGNORED'
);
CREATE TYPE "SupportSentiment" AS ENUM ('NEGATIVE', 'NEUTRAL', 'POSITIVE');
CREATE TYPE "SupportDirection" AS ENUM ('INBOUND', 'OUTBOUND');
CREATE TYPE "SupportMessageStatus" AS ENUM (
  'RECEIVED',
  'DRAFT',
  'SENDING',
  'SENT',
  'FAILED',
  'IGNORED'
);
CREATE TYPE "SupportActor" AS ENUM ('AI', 'ADMIN', 'SYSTEM');

CREATE TABLE "support_threads" (
    "id" TEXT NOT NULL,
    "external_key" VARCHAR(200) NOT NULL,
    "requester_email" VARCHAR(320) NOT NULL,
    "requester_name" VARCHAR(120) NOT NULL DEFAULT '',
    "subject" VARCHAR(300) NOT NULL,
    "channel" "SupportChannel" NOT NULL,
    "status" "SupportThreadStatus" NOT NULL DEFAULT 'NEW',
    "escalation_reason" VARCHAR(80) NOT NULL DEFAULT '',
    "sentiment" "SupportSentiment",
    "ai_reply_count" INTEGER NOT NULL DEFAULT 0,
    "inbound_count" INTEGER NOT NULL DEFAULT 0,
    "fingerprint" VARCHAR(64) NOT NULL DEFAULT '',
    "last_inbound_at" TIMESTAMP(3) NOT NULL,
    "last_outbound_at" TIMESTAMP(3),
    "assigned_admin_user_id" VARCHAR(40),
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_threads_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "support_threads_ai_reply_count_nonneg"
      CHECK ("ai_reply_count" >= 0),
    CONSTRAINT "support_threads_inbound_count_nonneg"
      CHECK ("inbound_count" >= 0)
);

CREATE UNIQUE INDEX "support_threads_external_key_key"
  ON "support_threads"("external_key");

CREATE INDEX "support_threads_status_last_inbound_at_idx"
  ON "support_threads"("status", "last_inbound_at");

CREATE INDEX "support_threads_requester_email_last_inbound_at_idx"
  ON "support_threads"("requester_email", "last_inbound_at");

CREATE TABLE "support_messages" (
    "id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "direction" "SupportDirection" NOT NULL,
    "external_id" VARCHAR(200) NOT NULL,
    "from_email" VARCHAR(320) NOT NULL,
    "to_email" VARCHAR(320) NOT NULL,
    "subject" VARCHAR(300) NOT NULL DEFAULT '',
    "text_body" TEXT NOT NULL,
    "status" "SupportMessageStatus" NOT NULL DEFAULT 'RECEIVED',
    "actor" "SupportActor" NOT NULL DEFAULT 'SYSTEM',
    "ai_draft" TEXT NOT NULL DEFAULT '',
    "ai_model" VARCHAR(80) NOT NULL DEFAULT '',
    "ai_confidence" INTEGER,
    "ignore_reason" VARCHAR(80) NOT NULL DEFAULT '',
    "last_error" VARCHAR(500) NOT NULL DEFAULT '',
    "received_at" TIMESTAMP(3) NOT NULL,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "support_messages_text_body_len"
      CHECK (char_length("text_body") <= 20000),
    CONSTRAINT "support_messages_ai_confidence_range"
      CHECK ("ai_confidence" IS NULL OR ("ai_confidence" >= 0 AND "ai_confidence" <= 100))
);

CREATE UNIQUE INDEX "support_messages_external_id_key"
  ON "support_messages"("external_id");

CREATE INDEX "support_messages_thread_id_received_at_idx"
  ON "support_messages"("thread_id", "received_at");

CREATE INDEX "support_messages_status_created_at_idx"
  ON "support_messages"("status", "created_at");

ALTER TABLE "support_messages"
  ADD CONSTRAINT "support_messages_thread_id_fkey"
  FOREIGN KEY ("thread_id") REFERENCES "support_threads"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "support_threads" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "support_threads" FORCE ROW LEVEL SECURITY;
ALTER TABLE "support_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "support_messages" FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH tbl IN ARRAY ARRAY['support_threads', 'support_messages'] LOOP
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

-- Destek masası denetim eylemleri: support.draft | send | close | ignore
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
    'support.draft',
    'support.send',
    'support.close',
    'support.ignore'
  ));
