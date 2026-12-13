-- Açık Tedarikçi Dizini: satıcılar ID aramadan public tedarikçileri görür.
-- Feed URL / auth mühürü / webhook gibi gizli alanlar dizin API'sinde dönmez.

ALTER TABLE "supplier_profiles"
  ADD COLUMN IF NOT EXISTS "is_public_directory" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "category_summary" VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "city" VARCHAR(60) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "supplier_profiles_is_public_directory_display_name_idx"
  ON "supplier_profiles"("is_public_directory", "display_name");
