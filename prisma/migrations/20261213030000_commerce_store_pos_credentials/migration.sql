-- Sprint 4 — BYO-POS (satıcının kendi PayTR / iyzico anahtarı).
-- Platform merchant OID / cüzdan / CommerceSubscription yazılmaz.
-- FORCE RLS + rls_deny_unscoped.

DO $$ BEGIN
  CREATE TYPE "StorePosProvider" AS ENUM ('PAYTR', 'IYZICO');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "commerce_store_pos_credentials" (
  "store_id" TEXT NOT NULL,
  "provider" "StorePosProvider" NOT NULL,
  "merchant_id_hint" VARCHAR(4) NOT NULL,
  "merchant_id_seal" TEXT NOT NULL,
  "api_key_seal" TEXT NOT NULL,
  "api_secret_seal" TEXT NOT NULL,
  "salt_seal" TEXT NOT NULL DEFAULT '',
  "status" "SalesChannelStatus" NOT NULL DEFAULT 'DISCONNECTED',
  "last_error" VARCHAR(500) NOT NULL DEFAULT '',
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_store_pos_credentials_pkey" PRIMARY KEY ("store_id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_store_pos_credentials_store_fkey'
  ) THEN
    ALTER TABLE "commerce_store_pos_credentials"
      ADD CONSTRAINT "commerce_store_pos_credentials_store_fkey"
      FOREIGN KEY ("store_id") REFERENCES "commerce_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
DECLARE
  t text := 'commerce_store_pos_credentials';
BEGIN
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t AND policyname = 'rls_deny_unscoped'
    ) THEN
      EXECUTE format(
        'CREATE POLICY rls_deny_unscoped ON public.%I FOR SELECT TO anon, authenticated USING (false)',
        t
      );
    END IF;
  END IF;
END $$;
