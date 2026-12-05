#!/usr/bin/env bash
# Aplica el esquema de fase 2a en Postgres local y corre las pruebas SQL.
# No se conecta a ningún proyecto de Supabase.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_NAME="${FASE2A_DB:-sercanaco_fase2a}"

# L5 + N2: el guardia ve minúsculas, IF EXISTS, nombres entre comillas,
# un GRANT partido, DROP POLICY, TRUNCATE, CREATE TRIGGER, search_path=storage
# seguido de un ALTER sin calificar, SQL dinámico y un hueco largo de espacios.
storage_ddl_res=(
  '(alter|grant|revoke|drop|comment)[[:space:]][\s\S]{0,200}?"?storage"?[[:space:]]*\.'
  '(alter|grant|revoke|drop|comment)[[:space:]]+(table[[:space:]]+)?(if[[:space:]]+exists[[:space:]]+)?"?storage"?[[:space:]]*\.'
  'truncate[[:space:]]+(table[[:space:]]+)?"?storage"?[[:space:]]*\.'
  'create[[:space:]]+trigger[\s\S]{0,800}?on[[:space:]]+"?storage"?[[:space:]]*\.'
  'set[[:space:]]+search_path[[:space:]]*=[[:space:]]*[\047"]?storage[\047"]?[[:space:]]*;[\s\S]{0,1500}?alter[[:space:]]+'
  '(execute|format)[[:space:]]*[\047"(][\s\S]{0,500}?storage'
)
storage_ddl_hit() {
  local sample="$1"
  local re
  for re in "${storage_ddl_res[@]}"; do
    if printf '%s' "$sample" | grep -Pzoi "$re" >/dev/null; then
      return 0
    fi
  done
  return 1
}
for re in "${storage_ddl_res[@]}"; do
  if grep -Pzoi "$re" "$ROOT/supabase/migrations/"*.sql; then
    echo "la migracion no puede alterar, otorgar ni tirar politicas en storage" >&2
    exit 1
  fi
done
long_ws="$(printf 'ALTER TABLE%250sstorage.objects ENABLE ROW LEVEL SECURITY;' '')"
storage_ddl_samples=(
  $'alter table storage.objects enable row level security;'
  $'ALTER TABLE IF EXISTS storage.objects ENABLE ROW LEVEL SECURITY;'
  $'ALTER TABLE "storage"."objects" ENABLE ROW LEVEL SECURITY;'
  $'GRANT\nSELECT ON storage.objects TO anon;'
  $'DROP POLICY comprobantes_socio_update ON storage.objects;'
  $'TRUNCATE storage.objects;'
  $'TRUNCATE TABLE "storage"."objects";'
  $'CREATE TRIGGER t BEFORE INSERT ON storage.objects FOR EACH ROW EXECUTE FUNCTION f();'
  $'CREATE TRIGGER t\nBEFORE UPDATE ON storage.objects\nFOR EACH ROW EXECUTE FUNCTION f();'
  $'SET search_path = storage;\nALTER TABLE objects ENABLE ROW LEVEL SECURITY;'
  $'SET search_path=storage; ALTER TABLE objects DISABLE ROW LEVEL SECURITY;'
  $'EXECUTE format('"'"'ALTER TABLE %I.objects ENABLE ROW LEVEL SECURITY'"'"', '"'"'storage'"'"');'
  $'EXECUTE '"'"'TRUNCATE TABLE storage.objects'"'"';'
  "$long_ws"
)
for sample in "${storage_ddl_samples[@]}"; do
  if ! storage_ddl_hit "$sample"; then
    echo "el guardia de storage no detecto: $sample" >&2
    exit 1
  fi
done
PSQL=(psql -v ON_ERROR_STOP=1)

if [[ -n "${DATABASE_URL:-}" ]]; then
  PSQL+=("$DATABASE_URL")
else
  PSQL+=(-d "$DB_NAME")
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  if ! psql -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
    createdb "$DB_NAME"
  fi
  psql -d "$DB_NAME" -v ON_ERROR_STOP=1 -c "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS private CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; DROP SCHEMA IF EXISTS storage CASCADE; CREATE SCHEMA public;"
fi

"${PSQL[@]}" -f "$ROOT/supabase/tests/bootstrap.sql"
"${PSQL[@]}" -f "$ROOT/supabase/migrations/20261119180000_fase2a_schema.sql"
for mig in "$ROOT"/supabase/migrations/202612*.sql; do
  [[ -f "$mig" ]] && "${PSQL[@]}" -f "$mig"
done
"${PSQL[@]}" -f "$ROOT/supabase/tests/fase2a.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/fase2a_neg.sql"
if [[ -f "$ROOT/supabase/tests/portal_v2.sql" ]]; then
  "${PSQL[@]}" -f "$ROOT/supabase/tests/portal_v2.sql"
fi
if [[ -f "$ROOT/supabase/tests/portal_roles.sql" ]]; then
  "${PSQL[@]}" -f "$ROOT/supabase/tests/portal_roles.sql"
fi
if [[ -f "$ROOT/supabase/tests/portal_contactos_neg.sql" ]]; then
  "${PSQL[@]}" -f "$ROOT/supabase/tests/portal_contactos_neg.sql"
fi

run_psql() {
  if [[ -n "${DATABASE_URL:-}" ]]; then
    psql -v ON_ERROR_STOP=1 "$DATABASE_URL" "$@"
  else
    psql -v ON_ERROR_STOP=1 -d "$DB_NAME" "$@"
  fi
}

if [[ -f "$ROOT/supabase/tests/security_rls_guard.sql" ]]; then
  echo "Running AppSec public schema guard…"
  (cd "$ROOT/supabase/tests" && "${PSQL[@]}" -f security_rls_guard.sql)
  set +e
  (cd "$ROOT/supabase/tests" && "${PSQL[@]}" -f security_rls_guard_neg.sql) >/tmp/appsec_neg.out 2>&1
  neg_status=$?
  set -e
  run_psql -c "DROP TABLE IF EXISTS public.zz_appsec_guard_negative;"
  if [[ "$neg_status" -eq 0 ]]; then
    echo "AppSec negative test failed: guard should reject a table without RLS" >&2
    cat /tmp/appsec_neg.out >&2
    exit 1
  fi
  if ! grep -q '\[RLS disabled\]' /tmp/appsec_neg.out; then
    echo "AppSec negative test failed: security_rls_guard_neg.sql expected [RLS disabled]" >&2
    cat /tmp/appsec_neg.out >&2
    exit 1
  fi
  declare -A appsec_neg_tag=(
    [security_rls_guard_neg_b.sql]='[privilege without RLS policy]'
    [security_rls_guard_neg_c.sql]='[anon/PUBLIC EXECUTE]'
    [security_rls_guard_neg_d.sql]='[TRUNCATE grant]'
    [security_rls_guard_neg_e.sql]='[view/matview grant]'
    [security_rls_guard_neg_f.sql]='[policy TO anon]'
    [security_rls_guard_neg_f_public.sql]='[policy TO public]'
    [security_rls_guard_neg_g.sql]='[SECURITY DEFINER authenticated]'
    [security_rls_guard_neg_h.sql]='[grant TO PUBLIC]'
    [security_rls_guard_neg_i.sql]='[MAINTAIN/REFERENCES/TRIGGER grant]'
    [security_rls_guard_neg_j.sql]='[view without security_invoker]'
  )
  for neg in \
    security_rls_guard_neg_b.sql \
    security_rls_guard_neg_c.sql \
    security_rls_guard_neg_d.sql \
    security_rls_guard_neg_e.sql \
    security_rls_guard_neg_f.sql \
    security_rls_guard_neg_f_public.sql \
    security_rls_guard_neg_g.sql \
    security_rls_guard_neg_h.sql \
    security_rls_guard_neg_i.sql \
    security_rls_guard_neg_j.sql; do
    if [[ -f "$ROOT/supabase/tests/$neg" ]]; then
      set +e
      (cd "$ROOT/supabase/tests" && "${PSQL[@]}" -f "$neg") >"/tmp/appsec_${neg}.out" 2>&1
      neg_status=$?
      set -e
      run_psql -c "
        DROP VIEW IF EXISTS public.zz_appsec_neg_e CASCADE;
        DROP VIEW IF EXISTS public.zz_appsec_neg_j CASCADE;
        DROP TABLE IF EXISTS public.zz_appsec_guard_neg_b;
        DROP TABLE IF EXISTS public.zz_appsec_neg_d;
        DROP TABLE IF EXISTS public.zz_appsec_neg_f;
        DROP TABLE IF EXISTS public.zz_appsec_neg_f_pub;
        DROP TABLE IF EXISTS public.zz_appsec_neg_h;
        DROP TABLE IF EXISTS public.zz_appsec_neg_i;
        DROP FUNCTION IF EXISTS public.zz_appsec_guard_fn();
        DROP FUNCTION IF EXISTS public.zz_appsec_neg_g();
      " >/dev/null
      if [[ "$neg_status" -eq 0 ]]; then
        echo "AppSec negative test failed: $neg should not pass" >&2
        cat "/tmp/appsec_${neg}.out" >&2
        exit 1
      fi
      want="${appsec_neg_tag[$neg]}"
      if ! grep -qF "$want" "/tmp/appsec_${neg}.out"; then
        echo "AppSec negative test failed: $neg expected tag $want" >&2
        cat "/tmp/appsec_${neg}.out" >&2
        exit 1
      fi
    fi
  done
fi

# L1: dos inserts concurrentes no pueden pasar de 2 cuentas.
run_psql -c "INSERT INTO auth.users (id, email) VALUES ('00000000-0000-4000-8000-0000000000c1','c1@example.test'),('00000000-0000-4000-8000-0000000000c2','c2@example.test'); INSERT INTO public.socios (id, nombre, slug) VALUES ('10000000-0000-4000-8000-0000000000cc','Fonda Carrera','fonda-carrera'); INSERT INTO public.cuentas_socio (socio_id, user_id) VALUES ('10000000-0000-4000-8000-0000000000cc','00000000-0000-4000-8000-0000000000c1');"
# Cualquiera de las dos sesiones puede perder el candado y salir con error.
# El invariante es el conteo final, no qué sesión gana.
set +e
run_psql -c "BEGIN; INSERT INTO public.cuentas_socio (socio_id, user_id) VALUES ('10000000-0000-4000-8000-0000000000cc','00000000-0000-4000-8000-0000000000c2'); SELECT pg_sleep(2); COMMIT;" &
race_pid=$!
sleep 1
run_psql -c "INSERT INTO auth.users (id, email) VALUES ('00000000-0000-4000-8000-0000000000c4','c4@example.test'); INSERT INTO public.cuentas_socio (socio_id, user_id) VALUES ('10000000-0000-4000-8000-0000000000cc','00000000-0000-4000-8000-0000000000c4');"
fg_status=$?
wait "$race_pid"
bg_status=$?
set -e
race_n="$(run_psql -tAc "SELECT count(*) FROM public.cuentas_socio WHERE socio_id='10000000-0000-4000-8000-0000000000cc'")"
if [[ "$race_n" != "2" ]]; then
  echo "L1: la carrera dejo $race_n cuentas (fondo $bg_status, frente $fg_status), se esperaban 2" >&2
  exit 1
fi