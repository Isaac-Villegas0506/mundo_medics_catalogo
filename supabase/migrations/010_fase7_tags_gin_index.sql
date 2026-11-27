-- =============================================================================
-- MIGRACIÓN 010 — Fase 7: Índice GIN para filtro de género y etiquetas (tags)
-- Proyecto: Mundo Medics Catálogo
-- Idempotente: segura de ejecutar más de una vez
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_products_tags_gin
  ON public.products USING GIN (tags)
  WHERE coalesce(status, 'Disponible') <> 'Oculto';
