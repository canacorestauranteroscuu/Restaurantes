-- Ensure no public-schema function is executable by anon or PUBLIC (authenticated JWT only).

DO $$
DECLARE
  sig regprocedure;
  known text[] := ARRAY[
    'public.aprobar_renovacion(uuid, date, numeric, text)',
    'public.rechazar_renovacion(uuid, text)',
    'public.calcular_monto_esperado(uuid, date, integer)',
    'public.listar_usuarios_restaurante(uuid)',
    'public.listar_restaurantes_con_usuarios()',
    'public.contacto_estado(timestamptz, uuid, timestamptz)',
    'public.cambiar_rol_portal_usuario(uuid, text)'
  ];
  entry text;
BEGIN
  FOR sig IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', sig);
  END LOOP;

  FOREACH entry IN ARRAY known LOOP
    IF to_regprocedure(entry) IS NOT NULL THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', entry);
    END IF;
  END LOOP;
END $$;