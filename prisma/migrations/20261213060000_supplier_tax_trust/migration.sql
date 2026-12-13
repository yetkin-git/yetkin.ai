-- Tedarikçi güven skoru: VKN/TCKN hash + doğrulama bayrağı.
-- Ham kimlik numarası saklanmaz; dizin API'sinde tax_id_hash / tax_id_hint dönmez.

ALTER TABLE "supplier_profiles"
  ADD COLUMN IF NOT EXISTS "tax_id_hash" VARCHAR(64) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "tax_id_hint" VARCHAR(4) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "tax_verified" BOOLEAN NOT NULL DEFAULT false;
