-- Faz 2 / Adım 2 — barındırılan site aylık yayın aboneliği (PayTR).
--
-- 1) Ödeme niyeti sınıfı: `PaymentOrderPurpose.HOSTED_SITE`. Sınıflanmazsa defter
--    "Cüzdan yükleme" yazar ve satın alınan yayın nakit iadeye açık kalır
--    (bkz. 20261124220000_academy_junior_payment_purpose). Yeni değer bu dosyada
--    kullanılmaz; yalnız tip genişletilir.
-- 2) `hosted_sites.applied_merchant_oids`: aboneliği uzatan siparişlerin JSON listesi.
--    Aynı merchantOid ikinci kez süre/revizyon hakkı açmaz (idempotent teslim).
--
-- RLS / FORCE RLS değişmez; yeni politika eklenmez. Yazma sunucuda Prisma'dan geçer.

ALTER TYPE "PaymentOrderPurpose" ADD VALUE IF NOT EXISTS 'HOSTED_SITE';

ALTER TABLE "hosted_sites"
  ADD COLUMN "applied_merchant_oids" TEXT NOT NULL DEFAULT '';
