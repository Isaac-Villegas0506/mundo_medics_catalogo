-- Fase 34 — Endurecer seguridad de las métricas (creadas en 006).
--
-- Problemas corregidos:
--   1. Las políticas de 006 daban lectura/escritura a CUALQUIER usuario
--      autenticado, no solo a los administradores de `admin_users`.
--   2. `log_page_view` y `log_product_view` (abiertas a `anon`) no tenían
--      ningún límite: cualquiera podía llenar las tablas llamándolas en bucle.
--
-- Requisito: 004_admin_roles.sql aplicada (crea `public.is_admin()`).
-- Idempotente: se puede ejecutar varias veces sin error.

-- ── 1. Políticas RLS solo para administradores ─────────────────────────────
DROP POLICY IF EXISTS "Lectura de vistas de producto para autenticados" ON public.product_views;
DROP POLICY IF EXISTS "Lectura de vistas de producto solo administradores" ON public.product_views;
CREATE POLICY "Lectura de vistas de producto solo administradores"
  ON public.product_views FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Lectura de visitas para autenticados" ON public.page_views;
DROP POLICY IF EXISTS "Lectura de visitas solo administradores" ON public.page_views;
CREATE POLICY "Lectura de visitas solo administradores"
  ON public.page_views FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Lectura de actividad para autenticados" ON public.admin_activity;
DROP POLICY IF EXISTS "Lectura de actividad solo administradores" ON public.admin_activity;
CREATE POLICY "Lectura de actividad solo administradores"
  ON public.admin_activity FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Escritura de actividad para autenticados" ON public.admin_activity;
DROP POLICY IF EXISTS "Escritura de actividad solo administradores" ON public.admin_activity;
CREATE POLICY "Escritura de actividad solo administradores"
  ON public.admin_activity FOR INSERT TO authenticated WITH CHECK (public.is_admin());

-- ── 2. Funciones de registro con límite básico ─────────────────────────────
-- Se mantienen SECURITY DEFINER para que un visitante anónimo pueda registrar
-- su visita sin leer ni escribir las tablas directamente. Ahora además:
--   - Solo aceptan rutas que empiecen por '/' (y no rutas internas /admin).
--   - Cortan el registro si ya hay más de 300 eventos en el último minuto.
--     (Un tope global evita que un script llene la tabla; el tráfico normal de
--     la tienda está muy por debajo.)
CREATE OR REPLACE FUNCTION public.log_page_view(p_path text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_path text := left(coalesce(p_path, '/'), 200);
BEGIN
  IF left(v_path, 1) <> '/' OR left(v_path, 7) = '/admin/' OR v_path = '/admin' THEN
    RETURN;
  END IF;

  IF (SELECT count(*) FROM public.page_views WHERE viewed_at > now() - interval '1 minute') > 300 THEN
    RETURN;
  END IF;

  INSERT INTO public.page_views (path) VALUES (v_path);
END;
$$;

CREATE OR REPLACE FUNCTION public.log_product_view(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (SELECT count(*) FROM public.product_views WHERE viewed_at > now() - interval '1 minute') > 300 THEN
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id) THEN
    INSERT INTO public.product_views (product_id) VALUES (p_product_id);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.log_page_view(text) FROM public;
REVOKE ALL ON FUNCTION public.log_product_view(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.log_page_view(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_product_view(uuid) TO anon, authenticated;

-- ── 3. Verificación rápida ─────────────────────────────────────────────────
-- SELECT tablename, policyname, cmd FROM pg_policies
-- WHERE schemaname = 'public'
--   AND tablename IN ('product_views', 'page_views', 'admin_activity')
-- ORDER BY tablename, cmd;
