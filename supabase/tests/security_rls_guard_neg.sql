-- Proves security_rls_guard.sql fails when a public table has RLS disabled.
\set ON_ERROR_STOP on

DROP TABLE IF EXISTS public.zz_appsec_guard_negative;

CREATE TABLE public.zz_appsec_guard_negative (
  id integer PRIMARY KEY
);

REVOKE ALL ON public.zz_appsec_guard_negative FROM PUBLIC, anon, authenticated;

\ir security_rls_guard.sql

SELECT 'negative test failed: guard should have rejected zz_appsec_guard_negative' AS result;