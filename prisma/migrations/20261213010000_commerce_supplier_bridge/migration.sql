-- Sprint 1 — Tedarik köprüsü: profil, katalog, mağaza bağlantısı, sipariş iletisi iskeleti.
-- Para / escrow / PayTR yazılmaz. Yeni tablolar FORCE RLS + rls_deny_unscoped.

DO $$ BEGIN
  ALTER TYPE "CommerceCatalogSource" ADD VALUE IF NOT EXISTS 'SUPPLIER_FEED';
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "SupplierFeedFormat" AS ENUM ('XML', 'CSV', 'MANUAL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "SupplierLinkStatus" AS ENUM ('PENDING', 'ACTIVE', 'PAUSED', 'REVOKED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "SupplierCatalogItemStatus" AS ENUM ('ACTIVE', 'STALE', 'REMOVED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "SupplierOrderForwardStatus" AS ENUM ('QUEUED', 'SENT', 'ACKED', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "supplier_profiles" (
  "id" TEXT NOT NULL,
  "owner_user_id" TEXT NOT NULL,
  "display_name" VARCHAR(120) NOT NULL,
  "contact_email" VARCHAR(160) NOT NULL,
  "contact_phone" VARCHAR(20),
  "feed_url" VARCHAR(500),
  "feed_format" "SupplierFeedFormat" NOT NULL DEFAULT 'CSV',
  "feed_auth_seal" TEXT NOT NULL DEFAULT '',
  "feed_auth_hint" VARCHAR(4) NOT NULL DEFAULT '',
  "order_notify_email" VARCHAR(160),
  "order_webhook_url" VARCHAR(500),
  "order_webhook_seal" TEXT NOT NULL DEFAULT '',
  "last_synced_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_profiles_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "supplier_profiles_owner_user_id_created_at_idx"
  ON "supplier_profiles"("owner_user_id", "created_at");

CREATE TABLE IF NOT EXISTS "supplier_catalog_items" (
  "id" TEXT NOT NULL,
  "supplier_id" TEXT NOT NULL,
  "external_sku" VARCHAR(64) NOT NULL,
  "barcode" VARCHAR(14),
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT NOT NULL,
  "category" VARCHAR(80) NOT NULL,
  "attributes_json" JSONB NOT NULL DEFAULT '[]',
  "image_urls_json" JSONB NOT NULL DEFAULT '[]',
  "wholesale_minor" INTEGER NOT NULL,
  "msrp_minor" INTEGER,
  "available_qty" INTEGER NOT NULL DEFAULT 0,
  "desi_grams" INTEGER NOT NULL DEFAULT 0,
  "vat_bps" INTEGER NOT NULL DEFAULT 2000,
  "status" "SupplierCatalogItemStatus" NOT NULL DEFAULT 'ACTIVE',
  "content_hash" VARCHAR(64) NOT NULL,
  "last_seen_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_catalog_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "supplier_catalog_items_supplier_id_external_sku_key"
  ON "supplier_catalog_items"("supplier_id", "external_sku");

CREATE INDEX IF NOT EXISTS "supplier_catalog_items_supplier_id_status_updated_at_idx"
  ON "supplier_catalog_items"("supplier_id", "status", "updated_at");

CREATE TABLE IF NOT EXISTS "store_supplier_links" (
  "id" TEXT NOT NULL,
  "store_id" TEXT NOT NULL,
  "supplier_id" TEXT NOT NULL,
  "catalog_item_id" TEXT,
  "commerce_product_id" TEXT,
  "status" "SupplierLinkStatus" NOT NULL DEFAULT 'PENDING',
  "target_margin_bps" INTEGER NOT NULL DEFAULT 1500,
  "floor_locked" BOOLEAN NOT NULL DEFAULT true,
  "rewritten_hash" VARCHAR(64) NOT NULL DEFAULT '',
  "last_stock_sync_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "store_supplier_links_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "store_supplier_links_commerce_product_id_key"
  ON "store_supplier_links"("commerce_product_id");

CREATE UNIQUE INDEX IF NOT EXISTS "store_supplier_links_store_id_catalog_item_id_key"
  ON "store_supplier_links"("store_id", "catalog_item_id");

CREATE INDEX IF NOT EXISTS "store_supplier_links_store_id_status_idx"
  ON "store_supplier_links"("store_id", "status");

CREATE INDEX IF NOT EXISTS "store_supplier_links_supplier_id_status_idx"
  ON "store_supplier_links"("supplier_id", "status");

CREATE TABLE IF NOT EXISTS "supplier_order_forwards" (
  "id" TEXT NOT NULL,
  "store_id" TEXT NOT NULL,
  "supplier_id" TEXT NOT NULL,
  "fulfillment_order_id" TEXT NOT NULL,
  "link_id" TEXT,
  "status" "SupplierOrderForwardStatus" NOT NULL DEFAULT 'QUEUED',
  "payload_json" TEXT NOT NULL,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "last_error" VARCHAR(500) NOT NULL DEFAULT '',
  "external_ack_ref" VARCHAR(64) NOT NULL DEFAULT '',
  "cargo_tracking_code" VARCHAR(64) NOT NULL DEFAULT '',
  "sent_at" TIMESTAMP(3),
  "acked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_order_forwards_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "supplier_order_forwards_fulfillment_order_id_supplier_id_key"
  ON "supplier_order_forwards"("fulfillment_order_id", "supplier_id");

CREATE INDEX IF NOT EXISTS "supplier_order_forwards_store_id_status_created_at_idx"
  ON "supplier_order_forwards"("store_id", "status", "created_at");

ALTER TABLE "commerce_products"
  ADD COLUMN IF NOT EXISTS "supplier_link_id" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "commerce_products_supplier_link_id_key"
  ON "commerce_products"("supplier_link_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'supplier_profiles_owner_fkey'
  ) THEN
    ALTER TABLE "supplier_profiles"
      ADD CONSTRAINT "supplier_profiles_owner_fkey"
      FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'supplier_catalog_items_supplier_fkey'
  ) THEN
    ALTER TABLE "supplier_catalog_items"
      ADD CONSTRAINT "supplier_catalog_items_supplier_fkey"
      FOREIGN KEY ("supplier_id") REFERENCES "supplier_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'store_supplier_links_store_fkey'
  ) THEN
    ALTER TABLE "store_supplier_links"
      ADD CONSTRAINT "store_supplier_links_store_fkey"
      FOREIGN KEY ("store_id") REFERENCES "commerce_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'store_supplier_links_supplier_fkey'
  ) THEN
    ALTER TABLE "store_supplier_links"
      ADD CONSTRAINT "store_supplier_links_supplier_fkey"
      FOREIGN KEY ("supplier_id") REFERENCES "supplier_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'store_supplier_links_catalog_item_fkey'
  ) THEN
    ALTER TABLE "store_supplier_links"
      ADD CONSTRAINT "store_supplier_links_catalog_item_fkey"
      FOREIGN KEY ("catalog_item_id") REFERENCES "supplier_catalog_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_products_supplier_link_fkey'
  ) THEN
    ALTER TABLE "commerce_products"
      ADD CONSTRAINT "commerce_products_supplier_link_fkey"
      FOREIGN KEY ("supplier_link_id") REFERENCES "store_supplier_links"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'supplier_order_forwards_store_fkey'
  ) THEN
    ALTER TABLE "supplier_order_forwards"
      ADD CONSTRAINT "supplier_order_forwards_store_fkey"
      FOREIGN KEY ("store_id") REFERENCES "commerce_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'supplier_order_forwards_supplier_fkey'
  ) THEN
    ALTER TABLE "supplier_order_forwards"
      ADD CONSTRAINT "supplier_order_forwards_supplier_fkey"
      FOREIGN KEY ("supplier_id") REFERENCES "supplier_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'supplier_order_forwards_fulfillment_fkey'
  ) THEN
    ALTER TABLE "supplier_order_forwards"
      ADD CONSTRAINT "supplier_order_forwards_fulfillment_fkey"
      FOREIGN KEY ("fulfillment_order_id") REFERENCES "commerce_fulfillment_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'supplier_order_forwards_link_fkey'
  ) THEN
    ALTER TABLE "supplier_order_forwards"
      ADD CONSTRAINT "supplier_order_forwards_link_fkey"
      FOREIGN KEY ("link_id") REFERENCES "store_supplier_links"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'supplier_profiles',
    'supplier_catalog_items',
    'store_supplier_links',
    'supplier_order_forwards'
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
