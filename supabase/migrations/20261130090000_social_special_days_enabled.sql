-- Sosyal Medya Masası — Türkiye özel gün/hafta takvimi şalteri.
-- Varsayılan açık: o gün aktif özel gün varken birleştirici kutlama/anma taslağı üretilir.
-- Mükerrer kutlama uygulama katmanında (`özel-gün:{id}` mührü) engellenir.
-- Prisma ağacı ile aynı zaman damgası: prisma/migrations/20261130090000_social_special_days_enabled/

ALTER TABLE "social_settings"
  ADD COLUMN IF NOT EXISTS "special_days_enabled" BOOLEAN NOT NULL DEFAULT true;
