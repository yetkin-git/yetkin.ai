-- Sprint 3 — Vitrin pixel + mağaza kuponu.
-- BYO-POS yok. Yeni tablolar FORCE RLS + rls_deny_unscoped.

DO $$ BEGIN
  CREATE TYPE "StoreCouponType" AS ENUM ('PERCENT_BPS', 'FIXED_MINOR');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "commerce_storefront_pixels" (
  "store_id" TEXT NOT NULL,
  "ga4_measurement_id" VARCHAR(32) NOT NULL DEFAULT '',
  "meta_pixel_id" VARCHAR(32) NOT NULL DEFAULT '',
  "tiktok_pixel_id" VARCHAR(32) NOT NULL DEFAULT '',
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_storefront_pixels_pkey" PRIMARY KEY ("store_id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_storefront_pixels_store_fkey'
  ) THEN
    ALTER TABLE "commerce_storefront_pixels"
      ADD CONSTRAINT "commerce_storefront_pixels_store_fkey"
      FOREIGN KEY ("store_id") REFERENCES "commerce_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "commerce_store_coupons" (
  "id" TEXT NOT NULL,
  "store_id" TEXT NOT NULL,
  "code" VARCHAR(32) NOT NULL,
  "type" "StoreCouponType" NOT NULL,
  "value" INTEGER NOT NULL,
  "min_subtotal_minor" INTEGER NOT NULL DEFAULT 0,
  "max_redemptions" INTEGER,
  "redeemed_count" INTEGER NOT NULL DEFAULT 0,
  "starts_at" TIMESTAMP(3) NOT NULL,
  "ends_at" TIMESTAMP(3),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "respect_floor" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_store_coupons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "commerce_store_coupons_store_id_code_key"
  ON "commerce_store_coupons"("store_id", "code");

CREATE INDEX IF NOT EXISTS "commerce_store_coupons_store_id_active_idx"
  ON "commerce_store_coupons"("store_id", "active");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_store_coupons_store_fkey'
  ) THEN
    ALTER TABLE "commerce_store_coupons"
      ADD CONSTRAINT "commerce_store_coupons_store_fkey"
      FOREIGN KEY ("store_id") REFERENCES "commerce_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'commerce_storefront_pixels',
    'commerce_store_coupons'
  ]
  LOOP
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
  END LOOP;
END $$;
