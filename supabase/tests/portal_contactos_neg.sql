-- El socio no puede mutar socio_contactos por columnas sensibles vía UPDATE directo.
\set ON_ERROR_STOP on

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', false);

DO $$
BEGIN
  UPDATE public.socio_contactos SET socio_id = '10000000-0000-4000-8000-000000000002'
  WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a1';
  RAISE EXCEPTION 'no debió actualizar socio_id';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;

DO $$
BEGIN
  UPDATE public.socio_contactos SET posicion = 2
  WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a1';
  RAISE EXCEPTION 'no debió actualizar posicion';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;

DO $$
BEGIN
  UPDATE public.socio_contactos SET email = 'hacker@evil.test'
  WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a1';
  RAISE EXCEPTION 'no debió actualizar email';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;

DO $$
BEGIN
  UPDATE public.socio_contactos SET invited_at = now()
  WHERE auth_user_id = '00000000-0000-4000-8000-0000000000a1';
  RAISE EXCEPTION 'no debió actualizar invited_at';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;

RESET ROLE;

SELECT 'portal_contactos_neg ok' AS result;