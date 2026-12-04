-- Tesorería lee perfiles (teléfonos WhatsApp) igual que Presidencia.

CREATE POLICY perfiles_select_tesorero ON public.perfiles_portal
FOR SELECT TO authenticated
USING ((SELECT private.has_rol('tesorero')));