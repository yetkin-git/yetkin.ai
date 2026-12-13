-- Tedarikçi sipariş iletim modu: Tek Tıkla İlet vs. Sipariş Geldiğinde Otomatik İlet.

DO $$ BEGIN
  CREATE TYPE "SupplierForwardMode" AS ENUM ('MANUAL_ONE_CLICK', 'AUTO_ON_ORDER');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "store_supplier_links"
  ADD COLUMN IF NOT EXISTS "forward_mode" "SupplierForwardMode" NOT NULL DEFAULT 'MANUAL_ONE_CLICK';
