-- Fase 51 — Varios materiales por producto.
--
-- Un producto puede estar disponible en más de una tela (p. ej. Antifluido,
-- Drill y Tafeta). Se añade `materials text[]` y se migra el valor existente
-- de `material` (que se conserva como texto unido para no romper consultas
-- antiguas ni el buscador).
--
-- Idempotente: se puede ejecutar varias veces sin error.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS materials text[] NOT NULL DEFAULT '{}';

-- Migrar el material único existente a la lista (solo si aún está vacía).
UPDATE public.products
SET materials = ARRAY[trim(material)]
WHERE material IS NOT NULL
  AND trim(material) <> ''
  AND (materials IS NULL OR cardinality(materials) = 0);

-- Índice GIN para filtrar por material en el futuro.
CREATE INDEX IF NOT EXISTS products_materials_gin_idx
  ON public.products USING gin (materials);

COMMENT ON COLUMN public.products.materials IS
  'Lista de calidades de tela del producto (Antifluido, Drill, Tafeta…).';
