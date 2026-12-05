-- Rule (d): view grant without allowlist must fail the guard.
\set ON_ERROR_STOP on

DROP VIEW IF EXISTS public.zz_appsec_neg_e;
CREATE VIEW public.zz_appsec_neg_e WITH (security_invoker = true) AS SELECT 1::int AS n;
REVOKE ALL ON public.zz_appsec_neg_e FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.zz_appsec_neg_e TO authenticated;

\ir security_rls_guard.sql

SELECT 'negative e failed: guard should reject unallowlisted view grant' AS result;