-- COM-05: rızadan bağımsız anonim dönüşüm sayacı.
-- Yalnız UTC gün × sabit olay × sabit yüzey/plan enumu × toplam sayı.
-- IP, User-Agent, kullanıcı/oturum/çerez kimliği, e-posta ve serbest metin yoktur.
-- Boş string "boyut yok" demektir; kişisel korelasyon anahtarı üretilemez.

CREATE TABLE "conversion_daily_counters" (
    "day_utc" DATE NOT NULL,
    "event_name" TEXT NOT NULL,
    "surface" TEXT NOT NULL DEFAULT '',
    "plan_slug" TEXT NOT NULL DEFAULT '',
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "conversion_daily_counters_pkey" PRIMARY KEY ("day_utc", "event_name", "surface", "plan_slug")
);

ALTER TABLE "conversion_daily_counters"
  ADD CONSTRAINT "conversion_daily_counters_event_allowlist"
  CHECK ("event_name" IN (
    'pricing_view',
    'pricing_cta_click',
    'sign_up',
    'tezgah_first_output',
    'free_tool_result',
    'purchase',
    'generate_lead'
  ));

ALTER TABLE "conversion_daily_counters"
  ADD CONSTRAINT "conversion_daily_counters_surface_allowlist"
  CHECK ("surface" = '' OR "surface" IN (
    'pricing',
    'tezgah',
    'tetkik',
    'hibe',
    'profit-audit',
    'pos-audit',
    'desi-audit',
    'support',
    'kurumsal',
    'auth',
    'checkout'
  ));

ALTER TABLE "conversion_daily_counters"
  ADD CONSTRAINT "conversion_daily_counters_plan_slug_allowlist"
  CHECK ("plan_slug" = '' OR "plan_slug" IN (
    'free-start',
    'tezgah-pro',
    'tezgah-credit-pack',
    'tezgah-hosted-basit',
    'tezgah-hosted-standart',
    'tezgah-hosted-kurumsal',
    'commerce-starter',
    'commerce-growth',
    'commerce-scale',
    'hibe-grant-dossier',
    'hibe-agency',
    'career-yetkincv-exam',
    'kurumsal-screening'
  ));

ALTER TABLE "conversion_daily_counters"
  ADD CONSTRAINT "conversion_daily_counters_count_nonnegative"
  CHECK ("count" >= 0);

ALTER TABLE "conversion_daily_counters" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "conversion_daily_counters" FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'conversion_daily_counters'
         AND policyname = 'rls_deny_unscoped'
     ) THEN
    CREATE POLICY rls_deny_unscoped ON public."conversion_daily_counters"
      FOR SELECT TO anon, authenticated USING (false);
  END IF;
END $$;
