-- Mesa directiva: rol portal `mesa_directiva` junto a presidente/tesorero; mismos permisos admin.

ALTER TABLE public.usuario_roles DROP CONSTRAINT IF EXISTS usuario_roles_rol_check;
ALTER TABLE public.usuario_roles ADD CONSTRAINT usuario_roles_rol_check CHECK (
  rol IN ('socio', 'tesorero', 'presidente', 'admin_lectura', 'mesa_directiva')
);

CREATE OR REPLACE FUNCTION private.es_mesa_directiva()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuario_roles ur
    WHERE ur.user_id = (SELECT auth.uid())
      AND ur.rol IN ('presidente', 'tesorero', 'mesa_directiva')
  );
$$;

CREATE OR REPLACE FUNCTION private.es_lector_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuario_roles ur
    WHERE ur.user_id = (SELECT auth.uid())
      AND ur.rol IN ('tesorero', 'presidente', 'admin_lectura', 'mesa_directiva')
  );
$$;

CREATE OR REPLACE FUNCTION private.puede_aprobar()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.es_mesa_directiva();
$$;

REVOKE ALL ON FUNCTION private.es_mesa_directiva() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.es_mesa_directiva() TO authenticated;

CREATE OR REPLACE FUNCTION private.cambiar_rol_portal(p_user_id uuid, p_tier text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  n_presidentes int;
BEGIN
  IF NOT private.es_mesa_directiva() THEN
    RAISE EXCEPTION 'solo mesa directiva puede cambiar roles';
  END IF;

  IF p_user_id IS NULL OR p_tier IS NULL OR p_tier NOT IN ('socio', 'mesa_directiva') THEN
    RAISE EXCEPTION 'datos de rol inválidos';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'no puede cambiar su propio rol';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.usuario_roles ur
    WHERE ur.user_id = p_user_id AND ur.rol = 'presidente'
  ) THEN
    RAISE EXCEPTION 'el rol de presidencia solo se asigna por administración';
  END IF;

  IF p_tier = 'mesa_directiva' THEN
    INSERT INTO public.usuario_roles (user_id, rol)
    VALUES (p_user_id, 'mesa_directiva')
    ON CONFLICT (user_id, rol) DO NOTHING;

    INSERT INTO public.usuario_roles (user_id, rol)
    VALUES (p_user_id, 'socio')
    ON CONFLICT (user_id, rol) DO NOTHING;
  ELSE
    DELETE FROM public.usuario_roles
    WHERE user_id = p_user_id AND rol = 'mesa_directiva';

    INSERT INTO public.usuario_roles (user_id, rol)
    VALUES (p_user_id, 'socio')
    ON CONFLICT (user_id, rol) DO NOTHING;
  END IF;

  SELECT count(*) INTO n_presidentes
  FROM public.usuario_roles
  WHERE rol = 'presidente';

  IF n_presidentes < 1 THEN
    RAISE EXCEPTION 'debe existir al menos un presidente';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION private.cambiar_rol_portal(uuid, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.cambiar_rol_portal_usuario(p_user_id uuid, p_tier text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.cambiar_rol_portal(p_user_id, p_tier);
END;
$$;

REVOKE ALL ON FUNCTION public.cambiar_rol_portal_usuario(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cambiar_rol_portal_usuario(uuid, text) TO authenticated;

-- Eventos: escritura solo mesa directiva.
DROP POLICY IF EXISTS eventos_insert_staff ON public.eventos;
DROP POLICY IF EXISTS eventos_update_staff ON public.eventos;
DROP POLICY IF EXISTS eventos_delete_staff ON public.eventos;

CREATE POLICY eventos_insert_staff ON public.eventos
FOR INSERT TO authenticated
WITH CHECK ((SELECT private.es_mesa_directiva()));

CREATE POLICY eventos_update_staff ON public.eventos
FOR UPDATE TO authenticated
USING ((SELECT private.es_mesa_directiva()))
WITH CHECK ((SELECT private.es_mesa_directiva()));

CREATE POLICY eventos_delete_staff ON public.eventos
FOR DELETE TO authenticated
USING ((SELECT private.es_mesa_directiva()));

-- socio_contactos: staff = mesa directiva.
DROP POLICY IF EXISTS socio_contactos_select_staff ON public.socio_contactos;
DROP POLICY IF EXISTS socio_contactos_insert_staff ON public.socio_contactos;
DROP POLICY IF EXISTS socio_contactos_update_staff ON public.socio_contactos;
DROP POLICY IF EXISTS socio_contactos_delete_staff ON public.socio_contactos;

CREATE POLICY socio_contactos_select_staff ON public.socio_contactos
FOR SELECT TO authenticated
USING ((SELECT private.es_mesa_directiva()));

CREATE POLICY socio_contactos_insert_staff ON public.socio_contactos
FOR INSERT TO authenticated
WITH CHECK ((SELECT private.es_mesa_directiva()));

CREATE POLICY socio_contactos_update_staff ON public.socio_contactos
FOR UPDATE TO authenticated
USING ((SELECT private.es_mesa_directiva()))
WITH CHECK ((SELECT private.es_mesa_directiva()));

CREATE POLICY socio_contactos_delete_staff ON public.socio_contactos
FOR DELETE TO authenticated
USING ((SELECT private.es_mesa_directiva()));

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
  estado text,
  portal_roles json
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT (
    (SELECT private.es_mesa_directiva())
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
    public.contacto_estado(sc.invited_at, sc.auth_user_id, u.last_sign_in_at),
    coalesce(
      (
        SELECT json_agg(ur.rol ORDER BY ur.rol)
        FROM public.usuario_roles ur
        WHERE ur.user_id = sc.auth_user_id
      ),
      '[]'::json
    )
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
  IF NOT (SELECT private.es_mesa_directiva()) THEN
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
            'estado', public.contacto_estado(sc.invited_at, sc.auth_user_id, u.last_sign_in_at),
            'portal_roles', coalesce(
              (
                SELECT json_agg(ur.rol ORDER BY ur.rol)
                FROM public.usuario_roles ur
                WHERE ur.user_id = sc.auth_user_id
              ),
              '[]'::json
            )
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

REVOKE ALL ON FUNCTION public.listar_usuarios_restaurante(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.listar_restaurantes_con_usuarios() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cambiar_rol_portal_usuario(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_usuarios_restaurante(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_restaurantes_con_usuarios() TO authenticated;
GRANT EXECUTE ON FUNCTION public.cambiar_rol_portal_usuario(uuid, text) TO authenticated;