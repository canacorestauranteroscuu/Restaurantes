-- Rule (f): RLS policy TO anon must fail the guard.
\set ON_ERROR_STOP on

DROP TABLE IF EXISTS public.zz_appsec_neg_f;
CREATE TABLE public.zz_appsec_neg_f (id integer PRIMARY KEY);
ALTER TABLE public.zz_appsec_neg_f ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zz_appsec_neg_f FROM PUBLIC, anon, authenticated;
CREATE POLICY zz_appsec_neg_f_anon ON public.zz_appsec_neg_f
  FOR SELECT TO anon USING (false);

\ir security_rls_guard.sql

SELECT 'negative f failed: guard should reject policy TO anon' AS result;