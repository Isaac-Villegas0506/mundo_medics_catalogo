-- =============================================================================
-- MIGRACIÓN 008 — Fase 1: Lógica, seguridad e integridad de datos
-- Proyecto: Mundo Medics Catálogo
-- Idempotente: segura de ejecutar más de una vez
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. Helpers y extensión requerida
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- 0b. Garantizar que public.admin_users y public.is_admin() existan
--     (definidas en 004_admin_roles.sql — se recrean aquí para que la 008
--     sea completamente autocontenida e idempotente).
-- ---------------------------------------------------------------------------

-- Tabla de administradores
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id   uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email     text,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Política: solo el propio admin puede ver su fila; is_admin() la consulta via SECURITY DEFINER
DROP POLICY IF EXISTS "Sin acceso publico a admin_users" ON public.admin_users;
CREATE POLICY "Sin acceso publico a admin_users"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Función is_admin()
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ---------------------------------------------------------------------------
-- 1. Agregar columna status a products (si no existe)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'status'
  ) THEN
    ALTER TABLE public.products ADD COLUMN status text NOT NULL DEFAULT 'Disponible';
  END IF;
END;
$$;

-- Restricción de valores válidos (idempotente)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'products' AND constraint_name = 'products_status_check'
  ) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_status_check
      CHECK (status IN ('Disponible', 'Agotado', 'Próximamente', 'Oculto'));
  END IF;
END;
$$;

-- Índice para filtrar rápidamente por status
CREATE INDEX IF NOT EXISTS idx_products_status ON public.products (status);

-- ---------------------------------------------------------------------------
-- 2. RLS productos: visibilidad pública excluye 'Oculto'
-- ---------------------------------------------------------------------------
-- Eliminar política anterior de lectura pública
DROP POLICY IF EXISTS "Lectura publica de productos" ON public.products;
DROP POLICY IF EXISTS "Permitir lectura publica de productos" ON public.products;

-- Nueva política: anon ve solo no-Ocultos; admin ve todos
CREATE POLICY "Lectura publica de productos"
  ON public.products FOR SELECT
  USING (
    coalesce(status, 'Disponible') <> 'Oculto'
    OR public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- 3. Endurecer RLS de métricas (migration 006) con is_admin()
-- ---------------------------------------------------------------------------
-- product_views
DROP POLICY IF EXISTS "Lectura de product_views solo autenticados" ON public.product_views;
DROP POLICY IF EXISTS "Insercion de product_views" ON public.product_views;
DROP POLICY IF EXISTS "Insercion publica de product_views" ON public.product_views;
DROP POLICY IF EXISTS "Solo admin puede leer product_views" ON public.product_views;
DROP POLICY IF EXISTS "Solo admin puede insertar product_views" ON public.product_views;

CREATE POLICY "Solo admin puede leer product_views"
  ON public.product_views FOR SELECT
  USING (public.is_admin());

-- Permitir que cualquier visitante inserte su propio page_view (tracking anónimo)
CREATE POLICY "Insercion publica de product_views"
  ON public.product_views FOR INSERT
  WITH CHECK (true);

-- page_views
DROP POLICY IF EXISTS "Lectura de page_views solo autenticados" ON public.page_views;
DROP POLICY IF EXISTS "Insercion de page_views" ON public.page_views;
DROP POLICY IF EXISTS "Insercion publica de page_views" ON public.page_views;
DROP POLICY IF EXISTS "Solo admin puede leer page_views" ON public.page_views;
DROP POLICY IF EXISTS "Solo admin puede insertar page_views" ON public.page_views;

CREATE POLICY "Solo admin puede leer page_views"
  ON public.page_views FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Insercion publica de page_views"
  ON public.page_views FOR INSERT
  WITH CHECK (true);

-- admin_activity
DROP POLICY IF EXISTS "Lectura de admin_activity solo autenticados" ON public.admin_activity;
DROP POLICY IF EXISTS "Insercion de admin_activity" ON public.admin_activity;
DROP POLICY IF EXISTS "Solo admin puede leer admin_activity" ON public.admin_activity;
DROP POLICY IF EXISTS "Solo admin puede insertar admin_activity" ON public.admin_activity;

CREATE POLICY "Solo admin puede leer admin_activity"
  ON public.admin_activity FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Solo admin puede insertar admin_activity"
  ON public.admin_activity FOR INSERT
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. Vistas de métricas con security_invoker = true
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS public.page_views_daily CASCADE;
CREATE VIEW public.page_views_daily
  WITH (security_invoker = true)
AS
  SELECT
    date_trunc('day', created_at AT TIME ZONE 'America/Lima')::date AS day,
    count(*) AS total_views
  FROM public.page_views
  GROUP BY 1
  ORDER BY 1 DESC;

DROP VIEW IF EXISTS public.product_views_ranking CASCADE;
CREATE VIEW public.product_views_ranking
  WITH (security_invoker = true)
AS
  SELECT
    pv.product_id,
    p.name  AS product_name,
    p.image_url,
    count(*) AS view_count
  FROM public.product_views pv
  LEFT JOIN public.products p ON p.id = pv.product_id
  GROUP BY pv.product_id, p.name, p.image_url
  ORDER BY view_count DESC;

-- ---------------------------------------------------------------------------
-- 5. Limpiar color_variants corrompidas (URLs en campo name)
-- ---------------------------------------------------------------------------
UPDATE public.products
SET color_variants = (
  SELECT jsonb_agg(
    CASE
      WHEN (elem->>'name') ~* '^https?://' THEN
        jsonb_set(elem, '{name}', to_jsonb(COALESCE(NULLIF(trim(color_name), ''), '')))
      ELSE
        elem
    END
  )
  FROM jsonb_array_elements(color_variants) AS elem
)
WHERE
  color_variants IS NOT NULL
  AND jsonb_typeof(color_variants) = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(color_variants) AS elem
    WHERE (elem->>'name') ~* '^https?://'
  );

-- ---------------------------------------------------------------------------
-- 6. RPC atómica: rename_category
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rename_category(
  p_id    uuid,
  p_new_name text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_name text;
BEGIN
  -- Solo admin puede llamar esta función
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Sin permiso de administración';
  END IF;

  SELECT name INTO v_old_name FROM public.categories WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Categoría no encontrada: %', p_id;
  END IF;

  -- Verificar que el nuevo nombre no duplique otra categoría
  IF EXISTS (
    SELECT 1 FROM public.categories
    WHERE lower(trim(name)) = lower(trim(p_new_name)) AND id <> p_id
  ) THEN
    RAISE EXCEPTION 'Ya existe una categoría con ese nombre: %', p_new_name;
  END IF;

  -- Actualizar nombre de la categoría
  UPDATE public.categories SET name = trim(p_new_name) WHERE id = p_id;

  -- Cascada: actualizar products.category si el nombre cambió
  IF v_old_name IS DISTINCT FROM trim(p_new_name) THEN
    UPDATE public.products SET category = trim(p_new_name) WHERE category = v_old_name;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. RPC atómica: save_featured_products
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_featured_products(
  p_product_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Solo admin puede llamar esta función
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Sin permiso de administración';
  END IF;

  IF array_length(p_product_ids, 1) > 10 THEN
    RAISE EXCEPTION 'Máximo 10 productos destacados permitidos';
  END IF;

  -- Desmarcar todos
  UPDATE public.products SET is_featured = false, order_index = NULL;

  -- Marcar los seleccionados en orden
  UPDATE public.products
  SET
    is_featured  = true,
    order_index  = arr.ord
  FROM (
    SELECT unnest(p_product_ids) AS pid, generate_subscripts(p_product_ids, 1) AS ord
  ) AS arr
  WHERE public.products.id = arr.pid;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Grants (el rol anon nunca ejecuta funciones SECURITY DEFINER por defecto)
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.rename_category(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rename_category(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.save_featured_products(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_featured_products(uuid[]) TO authenticated;
