-- Gelen sosyal yorum/mention kutusu. Super Admin. Sahiplik kolonu yoktur.
-- FORCE RLS. PostgREST yazma politikası üretilmez. anon/authenticated SELECT USING false.
-- external_id tekildir: tekrar teslim aynı satırı açmaz.

CREATE TYPE "SocialInboundStatus" AS ENUM ('NEW', 'DRAFT', 'SENT', 'FAILED');

CREATE TABLE "social_inbound_messages" (
    "id" TEXT NOT NULL,
    "external_id" VARCHAR(200) NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "author_handle" VARCHAR(120) NOT NULL DEFAULT '',
    "text" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL,
    "status" "SocialInboundStatus" NOT NULL DEFAULT 'NEW',
    "parent_external_id" VARCHAR(200),
    "reply_draft" TEXT NOT NULL DEFAULT '',
    "reply_module" "SocialModule",
    "reply_external_id" VARCHAR(200),
    "last_error" VARCHAR(500) NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_inbound_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "social_inbound_messages_external_id_key"
  ON "social_inbound_messages"("external_id");

CREATE INDEX "social_inbound_messages_status_received_at_idx"
  ON "social_inbound_messages"("status", "received_at");

CREATE INDEX "social_inbound_messages_received_at_idx"
  ON "social_inbound_messages"("received_at");

ALTER TABLE "social_inbound_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "social_inbound_messages" FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'social_inbound_messages'
        AND policyname = 'rls_deny_unscoped'
    ) THEN
      CREATE POLICY rls_deny_unscoped ON public.social_inbound_messages
        FOR SELECT TO anon, authenticated USING (false);
    END IF;
  END IF;
END $$;
