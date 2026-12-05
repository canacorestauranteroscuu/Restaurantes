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

-- SECURITY DEFINER en public con EXECUTE para authenticated.
CREATE TEMP TABLE _appsec_definer_function_allowlist (
  func_signature text PRIMARY KEY,
  reason text NOT NULL
);

CREATE TEMP TABLE _appsec_view_allowlist (
  view_name name PRIMARY KEY,
  reason text NOT NULL
);

INSERT INTO _appsec_view_allowlist (view_name, reason) VALUES
  (
    'renovaciones_pendientes_24h',
    'security_invoker=true; authz: pendientes vía RLS en renovaciones/socios'
  );

INSERT INTO _appsec_definer_function_allowlist (func_signature, reason) VALUES
  ('public.aprobar_renovacion(uuid, date, numeric, text)', 'authz: private.puede_aprobar()'),
  ('public.rechazar_renovacion(uuid, text)', 'authz: private.puede_aprobar()'),
  ('public.calcular_monto_esperado(uuid, date, integer)', 'authz: socio o mesa vía cuentas_socio'),
  ('public.listar_usuarios_restaurante(p_socio_id uuid)', 'authz: socio del restaurante o mesa directiva'),
  ('public.listar_restaurantes_con_usuarios()', 'authz: private.es_mesa_directiva()'),
  ('public.contacto_estado(timestamptz, uuid, timestamptz)', 'estado derivado; sin datos sensibles'),
  ('public.cambiar_rol_portal_usuario(p_user_id uuid, p_tier text)', 'authz: private.has_rol(presidente) en función'),
  ('public.actualizar_mi_socio_contacto(p_nombre text, p_telefono text)', 'authz: auth_user_id = auth.uid() en función');

-- Example (do not enable without reviewer approval):
-- INSERT INTO _appsec_function_allowlist (func_signature, reason)
-- VALUES ('public.my_anon_hook()', 'Landing page reads public catalog without login.');