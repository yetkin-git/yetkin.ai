-- Faz 2 (devam) — hosted_sites yayın alanları.
-- Katman, durum, yayındaki onaylı HTML, sohbet taslağı, işletme meta'sı,
-- abonelik bitişi ve aylık revizyon hakkı.
-- Kamu okuması yalnız status='active' VE subscription_ends_at > now() iken HTML verir;
-- bu kapı sunucuda (Prisma) uygulanır. PostgREST yazma politikası eklenmez.
-- Para, cüzdan ve defter bu tabloda yoktur. RLS / FORCE RLS değişmez.

ALTER TABLE "hosted_sites"
  ADD COLUMN "tier" VARCHAR(16) NOT NULL DEFAULT 'basit',
  ADD COLUMN "status" VARCHAR(16) NOT NULL DEFAULT 'draft',
  ADD COLUMN "published_html" TEXT,
  ADD COLUMN "draft_html" TEXT,
  ADD COLUMN "site_meta" JSONB,
  ADD COLUMN "subscription_ends_at" TIMESTAMP(3),
  ADD COLUMN "revision_quota_remaining" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "hosted_sites"
  ADD CONSTRAINT "hosted_sites_tier_known"
    CHECK ("tier" IN ('basit', 'standart', 'kurumsal')),
  ADD CONSTRAINT "hosted_sites_status_known"
    CHECK ("status" IN ('draft', 'active', 'suspended')),
  ADD CONSTRAINT "hosted_sites_revision_quota_non_negative"
    CHECK ("revision_quota_remaining" >= 0),
  -- Aktif site yayınlanmış HTML ve abonelik bitişi olmadan açılamaz.
  ADD CONSTRAINT "hosted_sites_active_needs_publication"
    CHECK (
      "status" <> 'active'
      OR ("published_html" IS NOT NULL AND "subscription_ends_at" IS NOT NULL)
    );
