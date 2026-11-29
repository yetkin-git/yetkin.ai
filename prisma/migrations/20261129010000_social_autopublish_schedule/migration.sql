-- Sosyal otonom yayın: zamanlama, deneme, onay bayrağı + BLOCKED durumu.
-- Aynı transaction'da yeni enum değeri kullanılamaz; tip önce genişletilir.

ALTER TYPE "SocialPostStatus" ADD VALUE IF NOT EXISTS 'BLOCKED';

ALTER TABLE "social_post_queue_items"
  ADD COLUMN IF NOT EXISTS "scheduled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "next_retry_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_attempt_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "auto_approved" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "social_post_queue_items_status_scheduled_at_idx"
  ON "social_post_queue_items"("status", "scheduled_at");
