-- Rule (b): privilege without RLS policy must fail the guard.
\set ON_ERROR_STOP on

DROP TABLE IF EXISTS public.zz_appsec_guard_neg_b;

CREATE TABLE public.zz_appsec_guard_neg_b (
  id integer PRIMARY KEY
);

ALTER TABLE public.zz_appsec_guard_neg_b ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zz_appsec_guard_neg_b FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.zz_appsec_guard_neg_b TO authenticated;

\ir security_rls_guard.sql

SELECT 'negative b failed: guard should reject grant without policy' AS result;