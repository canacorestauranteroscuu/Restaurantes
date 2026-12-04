-- Portal v2: slug en socios, eventos, perfiles, RPC de usuarios por restaurante.

-- ---------------------------------------------------------------------------
-- Slug en socios (alineado con logo_utils.slugify)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.slugify_socio_nombre(p_nombre text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  s text;
BEGIN
  s := lower(btrim(p_nombre));
  IF s = '' THEN
    RETURN 'restaurante';
  END IF;

  BEGIN
    s := extensions.unaccent(s);
  EXCEPTION
    WHEN undefined_function OR invalid_schema_name THEN
      s := translate(
        s,
        'áàäâãåăąāéèëêēėęěíìïîīįóòöôõőōúùüûūůűýÿñç',
        'aaaaaaaeeeeeeeeeiiiiiiooooooouuuuuuuyync'
      );
  END;

  s := regexp_replace(s, '[^a-z0-9]+', '-', 'g');
  s := trim(both '-' from s);
  IF s = '' THEN
    RETURN 'restaurante';
  END IF;
  RETURN s;
END;
$$;

REVOKE ALL ON FUNCTION private.slugify_socio_nombre(text) FROM PUBLIC;

ALTER TABLE public.socios ADD COLUMN IF NOT EXISTS slug text;

WITH base AS (
  SELECT
    s.id,
    private.slugify_socio_nombre(s.nombre) AS base_slug,
    row_number() OVER (
      PARTITION BY private.slugify_socio_nombre(s.nombre)
      ORDER BY s.created_at, s.id
    ) AS rn
  FROM public.socios s
)
UPDATE public.socios s
SET slug = CASE
  WHEN base.rn = 1 THEN base.base_slug
  ELSE base.base_slug || '-' || base.rn::text
END
FROM base
WHERE s.id = base.id
  AND s.slug IS NULL;

UPDATE public.socios
SET slug = 'restaurante-' || left(replace(id::text, '-', ''), 8)
WHERE slug IS NULL OR btrim(slug) = '';

ALTER TABLE public.socios
  ALTER COLUMN slug SET NOT NULL;

ALTER TABLE public.socios
  ADD CONSTRAINT socios_slug_key UNIQUE (slug);

-- ---------------------------------------------------------------------------
-- Eventos
-- ---------------------------------------------------------------------------

CREATE TABLE public.eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  location text NOT NULL DEFAULT '',
  minuta_url text,
  created_by uuid NOT NULL REFERENCES auth.users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX eventos_starts_at_idx ON public.eventos (starts_at);

CREATE OR REPLACE FUNCTION private.eventos_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER eventos_updated_at
BEFORE UPDATE ON public.eventos
FOR EACH ROW
EXECUTE FUNCTION private.eventos_touch_updated_at();

REVOKE ALL ON FUNCTION private.eventos_touch_updated_at() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.eventos_touch_updated_at() TO authenticated;

-- ---------------------------------------------------------------------------
-- Perfiles del portal
-- ---------------------------------------------------------------------------

CREATE TABLE public.perfiles_portal (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  nombre text NOT NULL DEFAULT '',
  telefono text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION private.perfiles_portal_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER perfiles_portal_updated_at
BEFORE UPDATE ON public.perfiles_portal
FOR EACH ROW
EXECUTE FUNCTION private.perfiles_portal_touch_updated_at();

REVOKE ALL ON FUNCTION private.perfiles_portal_touch_updated_at() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.perfiles_portal_touch_updated_at() TO authenticated;

-- ---------------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.listar_usuarios_restaurante(p_socio_id uuid)
RETURNS TABLE (
  user_id uuid,
  email text,
  nombre text,
  telefono text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT (
    (SELECT private.has_rol('presidente'))
    OR p_socio_id IN (SELECT private.socio_ids_propios())
  ) THEN
    RAISE EXCEPTION 'no autorizado';
  END IF;

  RETURN QUERY
  SELECT
    cs.user_id,
    u.email::text,
    pp.nombre,
    pp.telefono
  FROM public.cuentas_socio cs
  JOIN auth.users u ON u.id = cs.user_id
  LEFT JOIN public.perfiles_portal pp ON pp.user_id = cs.user_id
  WHERE cs.socio_id = p_socio_id
  ORDER BY cs.created_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.listar_restaurantes_con_usuarios()
RETURNS TABLE (
  socio_id uuid,
  nombre text,
  slug text,
  user_count bigint,
  users json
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
    count(cs.user_id)::bigint,
    coalesce(
      json_agg(
        json_build_object(
          'user_id', cs.user_id,
          'email', u.email,
          'nombre', pp.nombre,
          'telefono', pp.telefono
        )
        ORDER BY cs.created_at
      ) FILTER (WHERE cs.user_id IS NOT NULL),
      '[]'::json
    )
  FROM public.socios s
  LEFT JOIN public.cuentas_socio cs ON cs.socio_id = s.id
  LEFT JOIN auth.users u ON u.id = cs.user_id
  LEFT JOIN public.perfiles_portal pp ON pp.user_id = cs.user_id
  GROUP BY s.id, s.nombre, s.slug
  ORDER BY s.nombre;
END;
$$;

REVOKE ALL ON FUNCTION public.listar_usuarios_restaurante(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.listar_restaurantes_con_usuarios() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_usuarios_restaurante(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_restaurantes_con_usuarios() TO authenticated;

GRANT EXECUTE ON FUNCTION private.has_rol(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfiles_portal ENABLE ROW LEVEL SECURITY;

CREATE POLICY eventos_select_authenticated ON public.eventos
FOR SELECT TO authenticated
USING (true);

CREATE POLICY eventos_insert_staff ON public.eventos
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
);

CREATE POLICY eventos_update_staff ON public.eventos
FOR UPDATE TO authenticated
USING (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
)
WITH CHECK (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
);

CREATE POLICY eventos_delete_staff ON public.eventos
FOR DELETE TO authenticated
USING (
  (SELECT private.has_rol('presidente'))
  OR (SELECT private.has_rol('tesorero'))
);

CREATE POLICY perfiles_select_own ON public.perfiles_portal
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY perfiles_select_presidente ON public.perfiles_portal
FOR SELECT TO authenticated
USING ((SELECT private.has_rol('presidente')));

CREATE POLICY perfiles_select_colegas ON public.perfiles_portal
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.cuentas_socio yo
    JOIN public.cuentas_socio ellos ON ellos.socio_id = yo.socio_id
    WHERE yo.user_id = (SELECT auth.uid())
      AND ellos.user_id = perfiles_portal.user_id
  )
);

CREATE POLICY perfiles_insert_own ON public.perfiles_portal
FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY perfiles_update_own ON public.perfiles_portal
FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS cuentas_select ON public.cuentas_socio;

CREATE POLICY cuentas_select ON public.cuentas_socio
FOR SELECT TO authenticated
USING (
  socio_id IN (SELECT private.socio_ids_propios())
  OR (SELECT private.es_lector_admin())
);

REVOKE ALL ON TABLE public.eventos, public.perfiles_portal FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.eventos TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.eventos TO authenticated;

GRANT SELECT ON public.perfiles_portal TO authenticated;
GRANT INSERT, UPDATE ON public.perfiles_portal TO authenticated;