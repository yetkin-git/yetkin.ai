-- Faz 2 — barındırılan Tezgâh sitesi (tool=dukkan | tool=mobil).
-- Adres yetkin.ai/v/[slug]; isteğe bağlı özel alan adı custom_domain.
-- Sahiplik user_id. PostgREST yalnız satır sahibine SELECT verir (rls_own_user_id).
-- INSERT / UPDATE / DELETE politikası üretilmez; yazma sunucuda Prisma'dan geçer.
-- Para, cüzdan ve defter bu tabloda yoktur.
-- FORCE RLS.

CREATE TABLE "hosted_sites" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "tool_key" VARCHAR(16) NOT NULL,
    "slug" VARCHAR(48) NOT NULL,
    "custom_domain" VARCHAR(253),
    "domain_verified" BOOLEAN NOT NULL DEFAULT false,
    "domain_verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hosted_sites_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "hosted_sites_tool_key_known"
      CHECK ("tool_key" IN ('dukkan', 'mobil')),
    CONSTRAINT "hosted_sites_slug_shape"
      CHECK (
        char_length("slug") >= 3
        AND "slug" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
      ),
    CONSTRAINT "hosted_sites_custom_domain_shape"
      CHECK (
        "custom_domain" IS NULL
        OR (
          "custom_domain" = lower("custom_domain")
          AND "custom_domain" ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'
          AND "custom_domain" !~ '(^|\.)yetkin\.ai$'
        )
      ),
    CONSTRAINT "hosted_sites_domain_verified_needs_domain"
      CHECK (
        ("domain_verified" = false AND "domain_verified_at" IS NULL)
        OR ("domain_verified" = true AND "custom_domain" IS NOT NULL AND "domain_verified_at" IS NOT NULL)
      )
);

CREATE UNIQUE INDEX "hosted_sites_slug_key" ON "hosted_sites"("slug");

-- NULL özel alan adı birden çok satırda olabilir; dolu değer tekildir.
CREATE UNIQUE INDEX "hosted_sites_custom_domain_key" ON "hosted_sites"("custom_domain");

CREATE INDEX "hosted_sites_user_id_created_at_idx"
  ON "hosted_sites"("user_id", "created_at");

ALTER TABLE "hosted_sites"
  ADD CONSTRAINT "hosted_sites_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "hosted_sites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "hosted_sites" FORCE ROW LEVEL SECURITY;

-- Sahip SELECT politikası tek kaynaktan gelir: yetkin_apply_rls_owner_policies
-- (user_id → rls_own_user_id). Olay tetikleyicisi yoksa burada elle çağrılır.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'yetkin_seal_rls_policies_for_table'
  ) THEN
    PERFORM public.yetkin_seal_rls_policies_for_table('hosted_sites');
  END IF;
END $$;
