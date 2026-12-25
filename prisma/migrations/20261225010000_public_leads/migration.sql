-- Faz 3: ücretsiz araçlardan gelen anonim trafiğin izinli lead kaydı.
-- Yeni tablo kamuya açık yazma API'si tarafından kullanılır; PostgREST okuması kapalıdır.
-- `context_json` yalnız minimize edilmiş araç özetidir; ham form/kişisel veri taşımaz.

CREATE TYPE "PublicLeadStatus" AS ENUM (
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'WON',
  'LOST',
  'UNSUBSCRIBED'
);

CREATE TABLE "public_leads" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(160) NOT NULL,
    "source" VARCHAR(40) NOT NULL,
    "context_json" JSONB NOT NULL,
    "consent_version" VARCHAR(64) NOT NULL,
    "marketing_consent" BOOLEAN NOT NULL,
    "status" "PublicLeadStatus" NOT NULL DEFAULT 'NEW',
    "duplicate_fingerprint" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "public_leads_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "public_leads_source_created_at_idx"
  ON "public_leads"("source", "created_at");

CREATE INDEX "public_leads_status_created_at_idx"
  ON "public_leads"("status", "created_at");

CREATE INDEX "public_leads_duplicate_fingerprint_created_at_idx"
  ON "public_leads"("duplicate_fingerprint", "created_at");

CREATE INDEX "public_leads_email_source_created_at_idx"
  ON "public_leads"("email", "source", "created_at");

ALTER TABLE "public_leads"
  ADD CONSTRAINT "public_leads_email_shape"
  CHECK ("email" ~* '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$');

ALTER TABLE "public_leads"
  ADD CONSTRAINT "public_leads_source_known"
  CHECK ("source" IN (
    'tetkik',
    'profit-audit',
    'pos-audit',
    'desi-audit',
    'hibe-scan',
    'pilot',
    'newsletter'
  ));

ALTER TABLE "public_leads"
  ADD CONSTRAINT "public_leads_marketing_consent_state"
  CHECK ("marketing_consent" = true OR "status" = 'UNSUBSCRIBED');

ALTER TABLE "public_leads"
  ADD CONSTRAINT "public_leads_duplicate_fingerprint_sha256"
  CHECK ("duplicate_fingerprint" ~ '^[0-9a-f]{64}$');

ALTER TABLE "public_leads"
  ADD CONSTRAINT "public_leads_context_object"
  CHECK (jsonb_typeof("context_json") = 'object');

ALTER TABLE "public_leads" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public_leads" FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'public_leads'
         AND policyname = 'rls_deny_unscoped'
     ) THEN
    CREATE POLICY rls_deny_unscoped ON public."public_leads"
      FOR SELECT TO anon, authenticated USING (false);
  END IF;
END $$;
