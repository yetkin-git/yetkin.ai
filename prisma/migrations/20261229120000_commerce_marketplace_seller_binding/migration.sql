-- Faz 2B-2: pazaryeri satıcı kimliği deneme kilidi.
-- Yıkıcı değildir: yeni tablo, yeni dizinler ve yeni FK. Mevcut tablo/kolon silinmez.
-- seller_hash HMAC-SHA256 hex'tir; düz supplier/merchant/seller kimliği veya saltsız hash saklanmaz.
-- Hesap/mağaza temizliğinde kaydın kaskadla silinmemesi için FK ON DELETE RESTRICT'tir.

CREATE TABLE IF NOT EXISTS "commerce_marketplace_seller_bindings" (
    "id" TEXT NOT NULL,
    "channel" "CommerceChannel" NOT NULL,
    "seller_hash" VARCHAR(64) NOT NULL,
    "first_trial_store_id" TEXT NOT NULL,
    "first_bound_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commerce_marketplace_seller_bindings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "commerce_seller_binding_channel_hash_uidx"
  ON "commerce_marketplace_seller_bindings"("channel", "seller_hash");

CREATE INDEX IF NOT EXISTS "commerce_seller_binding_first_store_idx"
  ON "commerce_marketplace_seller_bindings"("first_trial_store_id");

ALTER TABLE "commerce_marketplace_seller_bindings"
  ADD CONSTRAINT "commerce_seller_binding_first_store_fkey"
  FOREIGN KEY ("first_trial_store_id") REFERENCES "commerce_stores"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "commerce_marketplace_seller_bindings"
  ADD CONSTRAINT "commerce_seller_binding_hash_shape"
  CHECK ("seller_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "commerce_marketplace_seller_bindings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "commerce_marketplace_seller_bindings" FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'commerce_marketplace_seller_bindings'
         AND policyname = 'rls_deny_unscoped'
     ) THEN
    CREATE POLICY rls_deny_unscoped ON public."commerce_marketplace_seller_bindings"
      FOR SELECT TO anon, authenticated USING (false);
  END IF;
END $$;
