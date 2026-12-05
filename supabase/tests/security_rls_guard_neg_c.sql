-- Rule (c): anon EXECUTE on public functions must fail the guard.
\set ON_ERROR_STOP on

DROP FUNCTION IF EXISTS public.zz_appsec_guard_fn();
CREATE FUNCTION public.zz_appsec_guard_fn()
RETURNS integer
LANGUAGE sql
AS $$ SELECT 1 $$;

REVOKE ALL ON FUNCTION public.zz_appsec_guard_fn() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zz_appsec_guard_fn() TO anon;

\ir security_rls_guard.sql

SELECT 'negative c failed: guard should reject anon EXECUTE' AS result;