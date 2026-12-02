-- YetkinCV 70+ rozeti ve tezgâh gövdesi için açık onay.
-- Açılış fazındaki hibe başvuruları bu migrasyonla silinmez; otomatik damga durur.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'CareerVisaSourceKind'
      AND e.enumlabel = 'YETKINCV_SEAL'
  ) THEN
    ALTER TYPE "CareerVisaSourceKind" ADD VALUE 'YETKINCV_SEAL';
  END IF;
END $$;

ALTER TABLE "career_portfolio_items"
  ADD COLUMN IF NOT EXISTS "body_public" BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN "career_portfolio_items"."body_public" IS
  'Kamu kartında tezgâh gövdesi yalnız true ise basılır. Varsayılan yalnız başlık.';
