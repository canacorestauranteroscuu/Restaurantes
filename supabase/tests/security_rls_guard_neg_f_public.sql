-- Rule (f): RLS policy TO public must fail the guard.
\set ON_ERROR_STOP on

DROP TABLE IF EXISTS public.zz_appsec_neg_f_pub;
CREATE TABLE public.zz_appsec_neg_f_pub (id integer PRIMARY KEY);
ALTER TABLE public.zz_appsec_neg_f_pub ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zz_appsec_neg_f_pub FROM PUBLIC, anon, authenticated;
CREATE POLICY zz_appsec_neg_f_public ON public.zz_appsec_neg_f_pub
  FOR SELECT TO public USING (false);

\ir security_rls_guard.sql

SELECT 'negative f public failed: guard should reject policy TO public' AS result;