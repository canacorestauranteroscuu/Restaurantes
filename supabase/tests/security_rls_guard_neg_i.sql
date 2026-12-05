-- Rule (i): TRIGGER grant to authenticated must fail the guard.
\set ON_ERROR_STOP on

DROP TABLE IF EXISTS public.zz_appsec_neg_i;
CREATE TABLE public.zz_appsec_neg_i (id integer PRIMARY KEY);
ALTER TABLE public.zz_appsec_neg_i ENABLE ROW LEVEL SECURITY;
CREATE POLICY zz_appsec_neg_i_sel ON public.zz_appsec_neg_i
  FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.zz_appsec_neg_i FROM PUBLIC, anon, authenticated;
GRANT TRIGGER ON public.zz_appsec_neg_i TO authenticated;

\ir security_rls_guard.sql

SELECT 'negative i failed: guard should reject TRIGGER grant' AS result;