-- AppSec guard: authenticated keeps only SELECT on these tables.
-- Strip REFERENCES/TRIGGER (and MAINTAIN on PG17+) inherited from default privileges.
REVOKE REFERENCES, TRIGGER ON TABLE public.socio_contactos FROM PUBLIC, anon, authenticated;
REVOKE REFERENCES, TRIGGER ON TABLE public.portal_cambios_rol FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF current_setting('server_version_num')::int >= 170000 THEN
    EXECUTE 'REVOKE MAINTAIN ON TABLE public.socio_contactos FROM PUBLIC, anon, authenticated';
    EXECUTE 'REVOKE MAINTAIN ON TABLE public.portal_cambios_rol FROM PUBLIC, anon, authenticated';
  END IF;
END
$$;
