-- Rule (e): TRUNCATE grant to authenticated must fail the guard.
\set ON_ERROR_STOP on

DROP TABLE IF EXISTS public.zz_appsec_neg_d;
CREATE TABLE public.zz_appsec_neg_d (id integer PRIMARY KEY);
ALTER TABLE public.zz_appsec_neg_d ENABLE ROW LEVEL SECURITY;
CREATE POLICY zz_appsec_neg_d_sel ON public.zz_appsec_neg_d
  FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.zz_appsec_neg_d FROM PUBLIC, anon, authenticated;
GRANT SELECT, TRUNCATE ON public.zz_appsec_neg_d TO authenticated;

\ir security_rls_guard.sql

SELECT 'negative d failed: guard should reject TRUNCATE grant' AS result;