-- Rule (h): table grant TO PUBLIC must fail the guard.
\set ON_ERROR_STOP on

DROP TABLE IF EXISTS public.zz_appsec_neg_h;
CREATE TABLE public.zz_appsec_neg_h (id integer PRIMARY KEY);
ALTER TABLE public.zz_appsec_neg_h ENABLE ROW LEVEL SECURITY;
CREATE POLICY zz_appsec_neg_h_sel ON public.zz_appsec_neg_h
  FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.zz_appsec_neg_h FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.zz_appsec_neg_h TO PUBLIC;

\ir security_rls_guard.sql

SELECT 'negative h failed: guard should reject grant TO PUBLIC' AS result;