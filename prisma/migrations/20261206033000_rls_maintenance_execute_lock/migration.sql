-- G-06 — RLS bakım fonksiyonlarının EXECUTE yetkisi.
-- Politika ifadesi yetkin_auth_user_id() authenticated için açık kalır.
-- Bakım fonksiyonları PUBLIC / anon / authenticated tarafından çağrılamaz.

ALTER FUNCTION public.yetkin_rls_ownership_columns() SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.yetkin_apply_rls_owner_policies(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.yetkin_apply_rls_unscoped_deny(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.yetkin_seal_rls_policies_for_table(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.yetkin_auto_apply_rls_policies() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.yetkin_rls_ownership_columns() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.yetkin_auth_user_id() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_apply_rls_owner_policies(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_apply_rls_unscoped_deny(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_seal_rls_policies_for_table(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_auto_apply_rls_policies() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_rls_ownership_columns() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_auth_user_id() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_apply_rls_owner_policies(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_apply_rls_unscoped_deny(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_seal_rls_policies_for_table(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_auto_apply_rls_policies() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.yetkin_rls_ownership_columns() FROM authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.yetkin_auth_user_id() TO authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.yetkin_apply_rls_owner_policies(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.yetkin_apply_rls_unscoped_deny(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.yetkin_seal_rls_policies_for_table(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.yetkin_rls_ownership_columns() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.yetkin_auth_user_id() TO service_role';
  END IF;
END $$;
