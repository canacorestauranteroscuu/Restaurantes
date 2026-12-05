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

  -- (d) Views / matviews: anon or authenticated SELECT without underlying RLS on base tables is risky;
  -- flag matviews/views in public with grants to anon/authenticated (require review).
  FOR r IN
    SELECT c.relname AS name, c.relkind,
      array_remove(
        ARRAY[
          CASE WHEN has_table_privilege('anon', c.oid, 'SELECT') THEN 'anon' END,
          CASE WHEN has_table_privilege('authenticated', c.oid, 'SELECT') THEN 'authenticated' END
        ],
        NULL
      ) AS grantees
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('v', 'm')
      AND (
        has_table_privilege('anon', c.oid, 'SELECT')
        OR has_table_privilege('authenticated', c.oid, 'SELECT')
      )
    ORDER BY 1
  LOOP
    IF coalesce(array_length(r.grantees, 1), 0) > 0
      AND NOT EXISTS (SELECT 1 FROM _appsec_view_allowlist v WHERE v.view_name = r.name)
    THEN
      lines := array_append(
        lines,
        format('[view/matview grant] public.%I (%s) grants to {%s}', r.name, r.relkind, array_to_string(r.grantees, ', '))
      );
    END IF;
  END LOOP;

  -- (e) TRUNCATE grants to anon/authenticated on public tables.
  FOR r IN
    SELECT c.relname AS name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND (
        has_table_privilege('anon', c.oid, 'TRUNCATE')
        OR has_table_privilege('authenticated', c.oid, 'TRUNCATE')
      )
    ORDER BY 1
  LOOP
    lines := array_append(lines, format('[TRUNCATE grant] public.%I', r.name));
  END LOOP;

  -- (f) RLS policies explicitly TO anon or PUBLIC on public tables.
  FOR r IN
    SELECT DISTINCT tablename AS name, policyname, roles
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        roles @> ARRAY['anon']::name[]
        OR roles @> ARRAY['public']::name[]
      )
    ORDER BY 1, 2
  LOOP
    IF r.roles @> ARRAY['anon']::name[] THEN
      lines := array_append(lines, format('[policy TO anon] public.%I policy %I', r.name, r.policyname));
    END IF;
    IF r.roles @> ARRAY['public']::name[] THEN
      lines := array_append(lines, format('[policy TO public] public.%I policy %I', r.name, r.policyname));
    END IF;
  END LOOP;

  -- (g) SECURITY DEFINER public functions executable by authenticated must be allowlisted.
  FOR r IN
    SELECT
      p.oid,
      p.proname,
      pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.prosecdef
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    ORDER BY p.proname, pg_get_function_identity_arguments(p.oid)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM _appsec_definer_function_allowlist a
      WHERE a.func_signature = format('public.%I(%s)', r.proname, r.args)
    ) THEN
      lines := array_append(
        lines,
        format('[SECURITY DEFINER authenticated] public.%I(%s)', r.proname, r.args)
      );
    END IF;
  END LOOP;

  -- (h) Table privileges granted to PUBLIC on public tables.
  FOR r IN
    SELECT c.relname AS name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND (
        has_table_privilege('public', c.oid, 'SELECT')
        OR has_table_privilege('public', c.oid, 'INSERT')
        OR has_table_privilege('public', c.oid, 'UPDATE')
        OR has_table_privilege('public', c.oid, 'DELETE')
      )
    ORDER BY 1
  LOOP
    lines := array_append(lines, format('[grant TO PUBLIC] public.%I', r.name));
  END LOOP;

  -- (i) MAINTAIN / REFERENCES / TRIGGER to anon or authenticated.
  FOR r IN
    SELECT c.relname AS name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND (
        has_table_privilege('anon', c.oid, 'MAINTAIN')
        OR has_table_privilege('authenticated', c.oid, 'MAINTAIN')
        OR has_table_privilege('anon', c.oid, 'REFERENCES')
        OR has_table_privilege('authenticated', c.oid, 'REFERENCES')
        OR has_table_privilege('anon', c.oid, 'TRIGGER')
        OR has_table_privilege('authenticated', c.oid, 'TRIGGER')
      )
    ORDER BY 1
  LOOP
    lines := array_append(lines, format('[MAINTAIN/REFERENCES/TRIGGER grant] public.%I', r.name));
  END LOOP;

  -- (j) Views/matviews with grants but without security_invoker=true.
  FOR r IN
    SELECT c.relname AS name, c.relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('v', 'm')
      AND (
        has_table_privilege('anon', c.oid, 'SELECT')
        OR has_table_privilege('authenticated', c.oid, 'SELECT')
      )
      AND (
        c.reloptions IS NULL
        OR NOT (c.reloptions @> ARRAY['security_invoker=true'])
      )
    ORDER BY 1
  LOOP
    lines := array_append(
      lines,
      format('[view without security_invoker] public.%I (%s)', r.name, r.relkind)
    );
  END LOOP;

  IF array_length(lines, 1) IS NOT NULL THEN
    RAISE EXCEPTION E'AppSec public schema guard failed:\n%', array_to_string(lines, E'\n');
  END IF;
END $$;

SELECT 'security_rls_guard ok' AS result;