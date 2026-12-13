-- Commerce / supplier Sprint tabloları — RLS FORCE mühür (idempotent).
-- Tablolar: commerce_store_coupons, commerce_store_pos_credentials,
-- commerce_storefront_pixels, store_supplier_links, supplier_catalog_items,
-- supplier_order_forwards, supplier_profiles.
-- PostgREST: rls_deny_unscoped (anon/authenticated SELECT fail-closed).
-- Prisma / service_role: BYPASSRLS; yazma yalnız sunucu yolu.

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'commerce_store_coupons',
    'commerce_store_pos_credentials',
    'commerce_storefront_pixels',
    'store_supplier_links',
    'supplier_catalog_items',
    'supplier_order_forwards',
    'supplier_profiles'
  ]
  LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);

    IF EXISTS (
      SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname = 'yetkin_seal_rls_policies_for_table'
    ) THEN
      PERFORM public.yetkin_seal_rls_policies_for_table(t);
    ELSIF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
       AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = t AND policyname = 'rls_deny_unscoped'
      ) THEN
        EXECUTE format(
          'CREATE POLICY rls_deny_unscoped ON public.%I FOR SELECT TO anon, authenticated USING (false)',
          t
        );
      END IF;
    END IF;
  END LOOP;
END $$;
