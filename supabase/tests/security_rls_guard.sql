-- AppSec guard: public schema RLS, table grants vs policies, anon/PUBLIC function EXECUTE.
\set ON_ERROR_STOP on

\ir security_allowlist.sql

DO $$
DECLARE
  lines text[] := ARRAY[]::text[];
  r record;
BEGIN
  -- (a) Base tables in public must have RLS enabled.
  FOR r IN
    SELECT c.relname AS name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND NOT c.relrowsecurity
    ORDER BY 1
  LOOP
    lines := array_append(lines, format('[RLS disabled] public.%I', r.name));
  END LOOP;

  -- (b) anon/authenticated table privileges require at least one RLS policy (or allowlist).
  FOR r IN
    WITH base AS (
      SELECT c.oid, c.relname
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind IN ('r', 'p')
    ),
    pol AS (
      SELECT tablename AS relname, count(*)::int AS n
      FROM pg_policies
      WHERE schemaname = 'public'
      GROUP BY tablename
    ),
    grants AS (
      SELECT
        b.relname,
        array_remove(
          ARRAY[
            CASE
              WHEN has_table_privilege('anon', b.oid, 'SELECT')
                OR has_table_privilege('anon', b.oid, 'INSERT')
                OR has_table_privilege('anon', b.oid, 'UPDATE')
                OR has_table_privilege('anon', b.oid, 'DELETE')
              THEN 'anon'
            END,
            CASE
              WHEN has_table_privilege('authenticated', b.oid, 'SELECT')
                OR has_table_privilege('authenticated', b.oid, 'INSERT')
                OR has_table_privilege('authenticated', b.oid, 'UPDATE')
                OR has_table_privilege('authenticated', b.oid, 'DELETE')
              THEN 'authenticated'
            END
          ],
          NULL
        ) AS grantees
      FROM base b
    )
    SELECT g.relname, coalesce(p.n, 0) AS policy_count, g.grantees
    FROM grants g
    LEFT JOIN pol p ON p.relname = g.relname
    LEFT JOIN _appsec_table_allowlist a ON a.table_name = g.relname
    WHERE coalesce(array_length(g.grantees, 1), 0) > 0
      AND coalesce(p.n, 0) = 0
      AND a.table_name IS NULL
    ORDER BY g.relname
  LOOP
    lines := array_append(
      lines,
      format(
        '[privilege without RLS policy] public.%I grants to {%s} policy_count=0',
        r.relname,
        array_to_string(r.grantees, ', ')
      )
    );
  END LOOP;

  -- (c) PUBLIC or anon EXECUTE on public functions must be allowlisted.
  FOR r IN
    SELECT
      p.oid,
      p.proname,
      pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND (
        has_function_privilege('public', p.oid, 'EXECUTE')
        OR has_function_privilege('anon', p.oid, 'EXECUTE')
      )
    ORDER BY p.proname, pg_get_function_identity_arguments(p.oid)
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM _appsec_function_allowlist a
      WHERE a.func_signature = format('public.%I(%s)', r.proname, r.args)
    ) THEN
      lines := array_append(
        lines,
        format(
          '[anon/PUBLIC EXECUTE] public.%I(%s)',
          r.proname,
          r.args
        )
      );
    END IF;
  END LOOP;

  IF array_length(lines, 1) IS NOT NULL THEN
    RAISE EXCEPTION E'AppSec public schema guard failed:\n%', array_to_string(lines, E'\n');
  END IF;
END $$;

SELECT 'security_rls_guard ok' AS result;