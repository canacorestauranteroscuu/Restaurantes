-- Allowlists for supabase/tests/security_rls_guard.sql (schema public).
-- Add rows only when a table or function cannot meet the default rules.

\set ON_ERROR_STOP on

-- Tables: anon/authenticated may hold privileges only if RLS is on and policies exist,
-- unless listed here (empty by default).
CREATE TEMP TABLE _appsec_table_allowlist (
  table_name name PRIMARY KEY,
  reason text NOT NULL
);

-- Functions: PUBLIC or anon may EXECUTE only if listed here with a documented reason.
-- Portal RPCs use the authenticated role; keep this list empty unless anon truly needs access.
CREATE TEMP TABLE _appsec_function_allowlist (
  func_signature text PRIMARY KEY,
  reason text NOT NULL
);

-- Example (do not enable without reviewer approval):
-- INSERT INTO _appsec_function_allowlist (func_signature, reason)
-- VALUES ('public.my_anon_hook()', 'Landing page reads public catalog without login.');