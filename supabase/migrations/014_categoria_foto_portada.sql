-- =============================================================================
-- Fase 40 — Foto de portada propia para cada categoría
--
-- Antes la portada de una categoría salía siempre de la imagen estática del
-- directorio (`/categories/<slug>-v2.webp`), así que el producto que el
-- administrador elegía como «Producto Portada» nunca se veía.
--
-- Ahora la categoría puede tener su propia foto (`image_url`). El orden de
-- prioridad en la tienda es:
--   1. Foto subida por el administrador (`categories.image_url`)
--   2. Imagen del producto elegido como portada (`featured_product_id`)
--   3. Imagen estática del directorio (respaldo)
--
-- Idempotente: se puede ejecutar más de una vez.
-- =============================================================================

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS image_url text;
