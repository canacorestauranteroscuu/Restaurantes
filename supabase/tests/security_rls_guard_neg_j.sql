-- Rule (j): view with grant but without security_invoker must fail the guard.
\set ON_ERROR_STOP on

DROP VIEW IF EXISTS public.zz_appsec_neg_j;
CREATE VIEW public.zz_appsec_neg_j AS SELECT 1::int AS n;
REVOKE ALL ON public.zz_appsec_neg_j FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.zz_appsec_neg_j TO authenticated;

\ir security_rls_guard.sql

SELECT 'negative j failed: guard should reject view without security_invoker' AS result;