-- Roster de contactos por restaurante (Notion → portal), sustituye perfiles_portal.

CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE public.socio_contactos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  socio_id uuid NOT NULL REFERENCES public.socios (id) ON DELETE CASCADE,
  posicion smallint NOT NULL CHECK (posicion IN (1, 2)),
  nombre text NOT NULL DEFAULT '',
  email citext NOT NULL,
  telefono text,
  auth_user_id uuid UNIQUE REFERENCES auth.users (id) ON DELETE SET NULL,
  invited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (socio_id, posicion),
  CONSTRAINT socio_contactos_email_nonempty CHECK (length(trim(email::text)) > 0),
  CONSTRAINT socio_contactos_telefono_e164_chk CHECK (
    telefono IS NULL OR telefono ~ '^\+52[1-9][0-9]{9}$'
  )
);

CREATE INDEX socio_contactos_socio_id_idx ON public.socio_contactos (socio_id);
CREATE INDEX socio_contactos_auth_user_id_idx ON public.socio_contactos (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- Migrar cuentas existentes + perfiles_portal a filas de roster.
INSERT INTO public.socio_contactos (socio_id, posicion, nombre, email, telefono, auth_user_id, invited_at)
SELECT
  ranked.socio_id,
  ranked.posicion::smallint,
  coalesce(nullif(trim(pp.nombre), ''), split_part(u.email::text, '@', 1), ''),
  lower(trim(u.email::text))::citext,
  CASE
    WHEN pp.telefono ~ '^\+52[1-9][0-9]{9}$' THEN pp.telefono
    ELSE NULL
  END,
  ranked.user_id,
  cs.created_at
FROM (
  SELECT
    cs.socio_id,
    cs.user_id,
    cs.created_at,
    row_number() OVER (PARTITION BY cs.socio_id ORDER BY cs.created_at) AS posicion
  FROM public.cuentas_socio cs
) ranked
JOIN auth.users u ON u.id = ranked.user_id
LEFT JOIN public.perfiles_portal pp ON pp.user_id = ranked.user_id
JOIN public.cuentas_socio cs ON cs.socio_id = ranked.socio_id AND cs.user_id = ranked.user_id
WHERE ranked.posicion <= 2
ON CONFLICT (socio_id, posicion) DO NOTHING;

DROP POLICY IF EXISTS perfiles_select_own ON public.perfiles_portal;
DROP POLICY IF EXISTS perfiles_select_presidente ON public.perfiles_portal;
DROP POLICY IF EXISTS perfiles_select_tesorero ON public.perfiles_portal;
DROP POLICY IF EXISTS perfiles_select_colegas ON public.perfiles_portal;
DROP POLICY IF EXISTS perfiles_insert_own ON public.perfiles_portal;
DROP POLICY IF EXISTS perfiles_update_own ON public.perfiles_portal;

DROP TRIGGER IF EXISTS perfiles_portal_updated_at ON public.perfiles_portal;
DROP TABLE IF EXISTS public.perfiles_portal;

-- ---------------------------------------------------------------------------
-- RPC actualizados
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.contacto_estado(
  p_invited_at timestamptz,
  p_auth_user_id uuid,
  p_last_sign_in_at timestamptz
)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_invited_at IS NULL THEN 'sin_invitar'
    WHEN p_auth_user_id IS NOT NULL AND p_last_sign_in_at IS NOT NULL THEN 'activo'
    WHEN p_invited_at IS NOT NULL THEN 'invitado'
    ELSE 'sin_invitar'
  END;
$$;

REVOKE ALL ON FUNCTION public.contacto_estado(timestamptz, uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contacto_estado(timestamptz, uuid, timestamptz) TO authenticated;

DROP FUNCTION IF EXISTS public.listar_usuarios_restaurante(uuid);
DROP FUNCTION IF EXISTS public.listar_restaurantes_con_usuarios();

CREATE OR REPLACE FUNCTION public.listar_usuarios_restaurante(p_socio_id uuid)
RETURNS TABLE (
  contacto_id uuid,
  posicion smallint,
  user_id uuid,
  email text,
  nombre text,
  telefono text,
  estado text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT (
    (SELECT private.has_rol('presidente'))
    OR (SELECT private.has_rol('tesorero'))
    OR p_socio_id IN (SELECT private.socio_ids_propios())
  ) THEN
    RAISE EXCEPTION 'no autorizado';
  END IF;

  RETURN QUERY
  SELECT
    sc.id,
    sc.posicion,
    sc.auth_user_id,
    sc.email::text,
    sc.nombre,
    sc.telefono,
    public.contacto_estado(sc.invited_at, sc.auth_user_id, u.last_sign_in_at)
  FROM public.socio_contactos sc
  LEFT JOIN auth.users u ON u.id = sc.auth_user_id
  WHERE sc.socio_id = p_socio_id
  ORDER BY sc.posicion;
END;
$$;

CREATE OR REPLACE FUNCTION public.listar_restaurantes_con_usuarios()
RETURNS TABLE (
  socio_id uuid,
  nombre text,
  slug text,
  contactos json
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT (SELECT private.has_rol('presidente')) THEN
    RAISE EXCEPTION 'no autorizado';
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s.nombre,
    s.slug,
    coalesce(
      (
        SELECT json_agg(
          json_build_object(
            'contacto_id', sc.id,
            'posicion', sc.posicion,
            'nombre', sc.nombre,
            'email', sc.email,
            'telefono', sc.telefono,
            'auth_user_id', sc.auth_user_id,
            'invited_at', sc.invited_at,
            'estado', public.contacto_estado(sc.invited_at, sc.auth_user_id, u.last_sign_in_at)
          )
          ORDER BY sc.posicion
        )
        FROM public.socio_contactos sc
        LEFT JOIN auth.users u ON u.id = sc.auth_user_id
        WHERE sc.socio_id = s.id
      ),
      '[]'::json
    )
  FROM public.socios s
  ORDER BY s.nombre;
END;
$$;

-- ---------------------------------------------------------------------------
-- RLS socio_contactos
-- ---------------------------------------------------------------------------

ALTER TABLE public.socio_contactos ENABLE ROW LEVEL SECURITY;

CREATE POLICY socio_contactos_select_staff ON public.socio_contactos
FOR SELECT TO authenticated
USING (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
);

CREATE POLICY socio_contactos_select_own ON public.socio_contactos
FOR SELECT TO authenticated
USING (auth_user_id = (SELECT auth.uid()));

CREATE POLICY socio_contactos_insert_staff ON public.socio_contactos
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
);

CREATE POLICY socio_contactos_update_staff ON public.socio_contactos
FOR UPDATE TO authenticated
USING (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
)
WITH CHECK (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
);

CREATE POLICY socio_contactos_update_own ON public.socio_contactos
FOR UPDATE TO authenticated
USING (auth_user_id = (SELECT auth.uid()))
WITH CHECK (auth_user_id = (SELECT auth.uid()));

CREATE POLICY socio_contactos_delete_staff ON public.socio_contactos
FOR DELETE TO authenticated
USING (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
);

REVOKE ALL ON TABLE public.socio_contactos FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.socio_contactos TO authenticated;