-- Security review + M3 (audit, presidente-only mesa_directiva, puede_aprobar tesorero|presidente).

-- ---------------------------------------------------------------------------
-- puede_aprobar: presidente o tesorero (no mesa_directiva)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.puede_aprobar()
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
      AND ur.rol IN ('tesorero', 'presidente')
  );
$$;

REVOKE ALL ON FUNCTION private.puede_aprobar() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.puede_aprobar() TO authenticated;

-- ---------------------------------------------------------------------------
-- Audit: cambios de rol portal (tier socio / mesa_directiva)
-- ---------------------------------------------------------------------------

CREATE TABLE public.portal_cambios_rol (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES auth.users (id),
  target_user_id uuid NOT NULL REFERENCES auth.users (id),
  old_tier text NOT NULL CHECK (old_tier IN ('socio', 'mesa_directiva')),
  new_tier text NOT NULL CHECK (new_tier IN ('socio', 'mesa_directiva')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX portal_cambios_rol_target_idx ON public.portal_cambios_rol (target_user_id);
CREATE INDEX portal_cambios_rol_created_idx ON public.portal_cambios_rol (created_at DESC);

ALTER TABLE public.portal_cambios_rol ENABLE ROW LEVEL SECURITY;

CREATE POLICY portal_cambios_rol_select_mesa ON public.portal_cambios_rol
FOR SELECT TO authenticated
USING ((SELECT private.es_mesa_directiva()));

REVOKE ALL ON TABLE public.portal_cambios_rol FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.portal_cambios_rol FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.portal_cambios_rol TO authenticated;

CREATE OR REPLACE FUNCTION private.portal_tier_de_usuario(p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.usuario_roles ur
      WHERE ur.user_id = p_user_id AND ur.rol = 'mesa_directiva'
    ) THEN 'mesa_directiva'
    ELSE 'socio'
  END;
$$;

REVOKE ALL ON FUNCTION private.portal_tier_de_usuario(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.quitar_mesa_directiva_si_desvinculado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.auth_user_id IS NOT NULL AND (NEW.auth_user_id IS NULL OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id) THEN
    DELETE FROM public.usuario_roles
    WHERE user_id = OLD.auth_user_id AND rol = 'mesa_directiva';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS socio_contactos_unlink_mesa_directiva ON public.socio_contactos;
CREATE TRIGGER socio_contactos_unlink_mesa_directiva
AFTER UPDATE OF auth_user_id ON public.socio_contactos
FOR EACH ROW
EXECUTE FUNCTION private.quitar_mesa_directiva_si_desvinculado();

REVOKE ALL ON FUNCTION private.quitar_mesa_directiva_si_desvinculado() FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.cambiar_rol_portal(p_user_id uuid, p_tier text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  n_presidentes int;
  v_old_tier text;
  v_actor uuid;
BEGIN
  v_actor := (SELECT auth.uid());

  IF NOT (SELECT private.has_rol('presidente')) THEN
    RAISE EXCEPTION 'solo presidencia puede cambiar roles del portal';
  END IF;

  IF p_user_id IS NULL OR p_tier IS NULL OR p_tier NOT IN ('socio', 'mesa_directiva') THEN
    RAISE EXCEPTION 'datos de rol inválidos';
  END IF;

  IF p_user_id = v_actor THEN
    RAISE EXCEPTION 'no puede cambiar su propio rol';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.socio_contactos sc
    WHERE sc.auth_user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'el usuario no está vinculado a un contacto de socio';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.usuario_roles ur
    WHERE ur.user_id = p_user_id AND ur.rol = 'presidente'
  ) THEN
    RAISE EXCEPTION 'el rol de presidencia solo se asigna por administración';
  END IF;

  v_old_tier := private.portal_tier_de_usuario(p_user_id);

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

  IF v_old_tier IS DISTINCT FROM p_tier THEN
    INSERT INTO public.portal_cambios_rol (actor_id, target_user_id, old_tier, new_tier)
    VALUES (v_actor, p_user_id, v_old_tier, p_tier);
  END IF;

  SELECT count(*) INTO n_presidentes
  FROM public.usuario_roles
  WHERE rol = 'presidente';

  IF n_presidentes < 1 THEN
    RAISE EXCEPTION 'debe existir al menos un presidente';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- socio_contactos: sin UPDATE directo del socio; RPC acotado
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS socio_contactos_update_own ON public.socio_contactos;

CREATE OR REPLACE FUNCTION public.actualizar_mi_socio_contacto(
  p_nombre text DEFAULT NULL,
  p_telefono text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'no autorizado';
  END IF;

  IF p_nombre IS NOT NULL AND length(trim(p_nombre)) = 0 THEN
    RAISE EXCEPTION 'nombre invalido';
  END IF;

  IF p_telefono IS NOT NULL AND p_telefono !~ '^\+52[1-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'telefono invalido';
  END IF;

  UPDATE public.socio_contactos sc
  SET
    nombre = CASE
      WHEN p_nombre IS NOT NULL AND trim(p_nombre) <> '' THEN trim(p_nombre)
      ELSE sc.nombre
    END,
    telefono = CASE
      WHEN p_telefono IS NOT NULL THEN p_telefono
      ELSE sc.telefono
    END
  WHERE sc.auth_user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'contacto no encontrado';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.actualizar_mi_socio_contacto(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.actualizar_mi_socio_contacto(text, text) TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.socio_contactos FROM authenticated;
GRANT SELECT ON TABLE public.socio_contactos TO authenticated;
REVOKE TRUNCATE ON TABLE public.socio_contactos FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reserva de slot cuenta_socio (bajo candado) antes de invitar
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.reservar_slot_cuenta_socio(p_socio_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  n int;
BEGIN
  IF p_socio_id IS NULL THEN
    RAISE EXCEPTION 'socio invalido';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_socio_id::text, 0));
  SELECT count(*) INTO n FROM public.cuentas_socio WHERE socio_id = p_socio_id;
  IF n >= 2 THEN
    RAISE EXCEPTION 'maximo 2 cuentas por socio';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION private.reservar_slot_cuenta_socio(uuid) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.reservar_slot_cuenta_socio(p_socio_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.reservar_slot_cuenta_socio(p_socio_id);
END;
$$;

REVOKE ALL ON FUNCTION public.reservar_slot_cuenta_socio(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_slot_cuenta_socio(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- eventos: minuta_url https, created_by forzado al actor
-- ---------------------------------------------------------------------------

ALTER TABLE public.eventos
  DROP CONSTRAINT IF EXISTS eventos_minuta_url_https_chk;

ALTER TABLE public.eventos
  ADD CONSTRAINT eventos_minuta_url_https_chk CHECK (
    minuta_url IS NULL OR minuta_url ~* '^https://'
  );

DROP POLICY IF EXISTS socio_contactos_insert_staff ON public.socio_contactos;
DROP POLICY IF EXISTS socio_contactos_update_staff ON public.socio_contactos;
DROP POLICY IF EXISTS socio_contactos_delete_staff ON public.socio_contactos;

ALTER TABLE public.eventos
  ALTER COLUMN created_by SET DEFAULT auth.uid();

CREATE OR REPLACE FUNCTION private.eventos_created_by_actor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL THEN
    NEW.created_by := (SELECT auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS eventos_force_created_by ON public.eventos;
CREATE TRIGGER eventos_force_created_by
BEFORE INSERT ON public.eventos
FOR EACH ROW
EXECUTE FUNCTION private.eventos_created_by_actor();

REVOKE ALL ON FUNCTION private.eventos_created_by_actor() FROM PUBLIC;

REVOKE ALL ON FUNCTION public.actualizar_mi_socio_contacto(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.actualizar_mi_socio_contacto(text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.reservar_slot_cuenta_socio(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_slot_cuenta_socio(uuid) TO service_role;