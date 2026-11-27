-- =============================================================================
-- MIGRACIÓN 009 — Fase 2: Índices compuestos y parciales para rendimiento
-- Proyecto: Mundo Medics Catálogo
-- Idempotente: segura de ejecutar más de una vez
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Índice parcial compuesto para el orden principal del catálogo público
--    Cubre: WHERE coalesce(status, 'Disponible') <> 'Oculto'
--           ORDER BY is_featured DESC, order_index ASC NULLS LAST, created_at DESC
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_products_catalog_sort
  ON public.products (is_featured DESC, order_index ASC NULLS LAST, created_at DESC)
  WHERE coalesce(status, 'Disponible') <> 'Oculto';

-- ---------------------------------------------------------------------------
-- 2. Índice parcial compuesto por categoría + orden del catálogo
--    Acelera el filtro ?category=... y los chips sin filesort adicional
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_products_category_catalog_sort
  ON public.products (category, is_featured DESC, order_index ASC NULLS LAST, created_at DESC)
  WHERE coalesce(status, 'Disponible') <> 'Oculto';

-- ---------------------------------------------------------------------------
-- 3. Índice en categories para ordenar chips y página /categories
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_categories_order_index
  ON public.categories (order_index ASC);
