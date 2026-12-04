-- Roles portal: mesa directiva, cambio de rol, RLS socio sin admin.
\set ON_ERROR_STOP on

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000000d1', 'md@example.test'),
  ('00000000-0000-4000-8000-0000000000d2', 'socio.solo@example.test'),
  ('00000000-0000-4000-8000-0000000000d3', 'otro.md@example.test')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.usuario_roles (user_id, rol) VALUES
  ('00000000-0000-4000-8000-0000000000d1', 'mesa_directiva'),
  ('00000000-0000-4000-8000-0000000000d1', 'socio'),
  ('00000000-0000-4000-8000-0000000000d2', 'socio'),
  ('00000000-0000-4000-8000-0000000000d3', 'mesa_directiva'),
  ('00000000-0000-4000-8000-0000000000d3', 'socio')
ON CONFLICT (user_id, rol) DO NOTHING;

-- Socio no puede cambiar roles (antes de promover a d2).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000d2', false);
DO $$
BEGIN
  PERFORM public.cambiar_rol_portal_usuario(
    '00000000-0000-4000-8000-0000000000d3',
    'socio'
  );
  RAISE EXCEPTION 'socio no debió cambiar roles';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%solo mesa directiva%' THEN
      RAISE;
    END IF;
END $$;
RESET ROLE;

-- Mesa directiva puede promover a otro usuario.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000d1', false);
SELECT public.cambiar_rol_portal_usuario(
  '00000000-0000-4000-8000-0000000000d2',
  'mesa_directiva'
);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000d1', false);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.usuario_roles
    WHERE user_id = '00000000-0000-4000-8000-0000000000d2' AND rol = 'mesa_directiva'
  ) THEN
    RAISE EXCEPTION 'mesa directiva no pudo asignar mesa_directiva';
  END IF;
END $$;
RESET ROLE;

-- No puede cambiar el propio rol.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000d1', false);
DO $$
BEGIN
  PERFORM public.cambiar_rol_portal_usuario(
    '00000000-0000-4000-8000-0000000000d1',
    'socio'
  );
  RAISE EXCEPTION 'no debió cambiar su propio rol';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%su propio rol%' THEN
      RAISE;
    END IF;
END $$;
RESET ROLE;

-- Presidente no se toca desde el portal.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000d1', false);
DO $$
BEGIN
  PERFORM public.cambiar_rol_portal_usuario(
    '00000000-0000-4000-8000-0000000000b2',
    'socio'
  );
  RAISE EXCEPTION 'no debió tocar presidente';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%presidencia%' THEN
      RAISE;
    END IF;
END $$;
RESET ROLE;

-- Socio A no inserta eventos (ya cubierto en portal_v2; reafirmar con usuario solo-socio).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000d2', false);
DO $$
BEGIN
  INSERT INTO public.eventos (title, description, starts_at, location, created_by)
  VALUES ('X', '', now(), '', '00000000-0000-4000-8000-0000000000d2');
  RAISE EXCEPTION 'socio solo no debe insertar eventos';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;
RESET ROLE;

-- Mesa directiva lista restaurantes (antes solo presidente).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000d1', false);
DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.listar_restaurantes_con_usuarios();
  IF n < 1 THEN
    RAISE EXCEPTION 'mesa directiva no listó restaurantes';
  END IF;
END $$;
RESET ROLE;

SELECT 'portal_roles ok' AS result;