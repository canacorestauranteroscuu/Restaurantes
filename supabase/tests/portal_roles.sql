-- Roles portal: solo presidente cambia tiers; puede_aprobar tesorero|presidente.
\set ON_ERROR_STOP on

INSERT INTO public.usuario_roles (user_id, rol) VALUES
  ('00000000-0000-4000-8000-0000000000a3', 'mesa_directiva')
ON CONFLICT (user_id, rol) DO NOTHING;

-- Socio sin mesa directiva no puede cambiar roles.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', false);
DO $$
BEGIN
  PERFORM public.cambiar_rol_portal_usuario(
    '00000000-0000-4000-8000-0000000000a2',
    'mesa_directiva'
  );
  RAISE EXCEPTION 'socio no debió cambiar roles';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%solo presidencia%' THEN
      RAISE;
    END IF;
END $$;
RESET ROLE;

-- Mesa directiva (a3) no puede cambiar roles.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a3', false);
DO $$
BEGIN
  PERFORM public.cambiar_rol_portal_usuario(
    '00000000-0000-4000-8000-0000000000a2',
    'mesa_directiva'
  );
  RAISE EXCEPTION 'mesa directiva no debió cambiar roles';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%solo presidencia%' THEN
      RAISE;
    END IF;
END $$;
RESET ROLE;

-- Tesorero no puede cambiar roles.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b1', false);
DO $$
BEGIN
  PERFORM public.cambiar_rol_portal_usuario(
    '00000000-0000-4000-8000-0000000000a2',
    'mesa_directiva'
  );
  RAISE EXCEPTION 'tesorero no debió cambiar roles';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%solo presidencia%' THEN
      RAISE;
    END IF;
END $$;
RESET ROLE;

-- Presidente promueve y degrada a a2 (vinculado en roster).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b2', false);
SELECT public.cambiar_rol_portal_usuario(
  '00000000-0000-4000-8000-0000000000a2',
  'mesa_directiva'
);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.usuario_roles
    WHERE user_id = '00000000-0000-4000-8000-0000000000a2' AND rol = 'mesa_directiva'
  ) THEN
    RAISE EXCEPTION 'presidente no pudo asignar mesa_directiva';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.portal_cambios_rol
    WHERE target_user_id = '00000000-0000-4000-8000-0000000000a2'
      AND new_tier = 'mesa_directiva'
  ) THEN
    RAISE EXCEPTION 'falta auditoría de promoción';
  END IF;
END $$;
SELECT public.cambiar_rol_portal_usuario(
  '00000000-0000-4000-8000-0000000000a2',
  'socio'
);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.usuario_roles
    WHERE user_id = '00000000-0000-4000-8000-0000000000a2' AND rol = 'mesa_directiva'
  ) THEN
    RAISE EXCEPTION 'presidente no pudo quitar mesa_directiva';
  END IF;
END $$;
RESET ROLE;

-- Mesa directiva (a3) no aprueba pagos.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a3', false);
DO $$
BEGIN
  IF (SELECT private.puede_aprobar()) THEN
    RAISE EXCEPTION 'mesa_directiva no debe poder aprobar';
  END IF;
END $$;
RESET ROLE;

-- Tesorero sí puede aprobar.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b1', false);
DO $$
BEGIN
  IF NOT (SELECT private.puede_aprobar()) THEN
    RAISE EXCEPTION 'tesorero debe poder aprobar';
  END IF;
END $$;
RESET ROLE;

-- Mesa directiva lista restaurantes.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a3', false);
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