-- Pruebas portal v2 (eventos, socio_contactos, cuentas). Fixtures sintéticos.
\set ON_ERROR_STOP on

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'socio.a@example.test'),
  ('00000000-0000-4000-8000-0000000000a2', 'socio.b@example.test'),
  ('00000000-0000-4000-8000-0000000000a3', 'socio.a2@example.test'),
  ('00000000-0000-4000-8000-0000000000b1', 'tesorero@example.test'),
  ('00000000-0000-4000-8000-0000000000b2', 'presidente@example.test');

INSERT INTO public.usuario_roles (user_id, rol) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'socio'),
  ('00000000-0000-4000-8000-0000000000a2', 'socio'),
  ('00000000-0000-4000-8000-0000000000a3', 'socio'),
  ('00000000-0000-4000-8000-0000000000b1', 'tesorero'),
  ('00000000-0000-4000-8000-0000000000b2', 'presidente');

INSERT INTO public.socios (id, nombre, es_socio_base, slug) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Fonda Sintetica A', false, 'fonda-sintetica-a'),
  ('10000000-0000-4000-8000-000000000002', 'Fonda Sintetica B', true, 'fonda-sintetica-b');

INSERT INTO public.cuentas_socio (socio_id, user_id) VALUES
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1'),
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a3'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000a2');

INSERT INTO public.socio_contactos (
  socio_id, posicion, nombre, email, telefono, auth_user_id, invited_at
) VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    1,
    'Dueño A',
    'socio.a@example.test',
    '+526141111111',
    '00000000-0000-4000-8000-0000000000a1',
    now()
  ),
  (
    '10000000-0000-4000-8000-000000000001',
    2,
    'Socia A2',
    'socio.a2@example.test',
    '+526142222222',
    '00000000-0000-4000-8000-0000000000a3',
    now()
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    1,
    'Dueño B',
    'socio.b@example.test',
    NULL,
    '00000000-0000-4000-8000-0000000000a2',
    now()
  );

INSERT INTO public.eventos (id, title, description, starts_at, location, created_by)
VALUES (
  '30000000-0000-4000-8000-000000000001',
  'Junta mensual',
  'Orden del día de ejemplo',
  '2027-02-15 18:00:00+00',
  'CANACO',
  '00000000-0000-4000-8000-0000000000b2'
);

SET ROLE anon;
DO $$
BEGIN
  PERFORM count(*) FROM public.eventos;
  RAISE EXCEPTION 'anon no debe leer eventos';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', false);
DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.eventos;
  IF n < 1 THEN
    RAISE EXCEPTION 'socio no ve eventos';
  END IF;
  BEGIN
    INSERT INTO public.eventos (title, description, starts_at, location, created_by)
    VALUES ('X', '', now(), '', '00000000-0000-4000-8000-0000000000a1');
    RAISE EXCEPTION 'socio no debe insertar eventos';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b1', false);
INSERT INTO public.eventos (id, title, description, starts_at, location, created_by)
VALUES (
  '30000000-0000-4000-8000-000000000002',
  'Capacitación',
  'Prueba tesorero',
  '2027-03-01 17:00:00+00',
  'Sede',
  '00000000-0000-4000-8000-0000000000b1'
);
DELETE FROM public.eventos WHERE id = '30000000-0000-4000-8000-000000000002';
RESET ROLE;

-- socio_contactos: solo la fila propia (no la del colega vía RLS directa).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', false);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.socio_contactos
    WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a1'
  ) THEN
    RAISE EXCEPTION 'no ve su contacto';
  END IF;
  PERFORM 1 FROM public.socio_contactos
  WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a3';
  IF FOUND THEN
    RAISE EXCEPTION 'socio A no debe ver fila del colega vía RLS';
  END IF;
END $$;
UPDATE public.socio_contactos
SET telefono = '+526149999999'
WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a1';
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a3', false);
DO $$
BEGIN
  PERFORM 1 FROM public.socio_contactos
  WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a1';
  IF FOUND THEN
    RAISE EXCEPTION 'A2 no debe ver fila de A1 vía RLS';
  END IF;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b2', false);
DO $$
DECLARE
  n int;
  filas int;
BEGIN
  SELECT count(*) INTO n FROM public.socio_contactos;
  IF n < 3 THEN
    RAISE EXCEPTION 'presidente ve % contactos', n;
  END IF;
  SELECT count(*) INTO filas
  FROM public.listar_restaurantes_con_usuarios();
  IF filas < 2 THEN
    RAISE EXCEPTION 'listar_restaurantes debio devolver fichas';
  END IF;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b1', false);
DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.socio_contactos;
  IF n < 3 THEN
    RAISE EXCEPTION 'tesorero ve % contactos', n;
  END IF;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', false);
DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n
  FROM public.cuentas_socio
  WHERE socio_id = '10000000-0000-4000-8000-000000000001';
  IF n <> 2 THEN
    RAISE EXCEPTION 'socio A ve % cuentas en su ficha, esperaba 2', n;
  END IF;
  SELECT count(*) INTO n
  FROM public.listar_usuarios_restaurante('10000000-0000-4000-8000-000000000001');
  IF n <> 2 THEN
    RAISE EXCEPTION 'RPC listar_usuarios debio devolver 2';
  END IF;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a2', false);
DO $$
BEGIN
  PERFORM public.listar_usuarios_restaurante('10000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'socio B no debe listar restaurante A';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%no autorizado%' THEN
      RAISE;
    END IF;
END $$;
RESET ROLE;

SELECT 'portal_v2 ok' AS result;