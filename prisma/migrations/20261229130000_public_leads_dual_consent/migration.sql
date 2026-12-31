-- Faz 2B-2 / H-05: kamu lead kaydında işlemsel ve ticari ileti rızasının ayrımı.
-- Yıkıcı değildir: kolonlar nullable eklenir; tablo/kolon silinmez, mevcut veri düşmez.
-- Eski tek rıza metni iki ayrı onaya bölündüğü için CHECK gevşetilir:
-- ticari rıza yoksa lead yalnız NEW (işlemsel özet) veya UNSUBSCRIBED kalabilir.

ALTER TABLE "public_leads"
  ADD COLUMN IF NOT EXISTS "transactional_consent_version" VARCHAR(64);

ALTER TABLE "public_leads"
  ADD COLUMN IF NOT EXISTS "marketing_consent_version" VARCHAR(64);

ALTER TABLE "public_leads"
  DROP CONSTRAINT IF EXISTS "public_leads_marketing_consent_state";

ALTER TABLE "public_leads"
  ADD CONSTRAINT "public_leads_marketing_consent_state"
  CHECK ("marketing_consent" = true OR "status" IN ('NEW', 'UNSUBSCRIBED'));
