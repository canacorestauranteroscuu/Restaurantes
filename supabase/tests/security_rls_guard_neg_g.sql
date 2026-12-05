-- Rule (g): SECURITY DEFINER executable by authenticated without allowlist must fail.
\set ON_ERROR_STOP on

DROP FUNCTION IF EXISTS public.zz_appsec_neg_g();
CREATE FUNCTION public.zz_appsec_neg_g()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$ SELECT 1 $$;

REVOKE ALL ON FUNCTION public.zz_appsec_neg_g() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zz_appsec_neg_g() TO authenticated;

\ir security_rls_guard.sql

SELECT 'negative g failed: guard should reject definer without allowlist' AS result;