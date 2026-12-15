-- ═══════════════════════════════════════════════════════════════════════════
-- 012 — Público objetivo como clasificación (no etiqueta)
--
-- El catálogo filtra por `products.audience` (Hombre / Mujer / Unisex) y ya no
-- por etiquetas. Los productos que se registraron antes de la migración 011
-- tienen el género en `tags` y `audience` vacío: sin este paso dejarían de
-- aparecer al filtrar por público.
--
-- Qué hace:
--   1. Copia a `audience` la etiqueta de género que el producto ya tenía
--      (Varón → Hombre, Mujer → Mujer, Unisex → Unisex). Solo si `audience`
--      está vacío: nunca pisa un valor ya elegido en el panel.
--   2. Quita esas etiquetas de `tags`, porque ahora son una clasificación.
--
-- Es idempotente: se puede ejecutar más de una vez sin cambiar nada extra.
-- No borra productos ni toca ninguna otra columna.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Rellenar `audience` desde la etiqueta de género existente.
UPDATE public.products
SET audience = CASE
    WHEN tags @> ARRAY['Varón']::text[] THEN 'Hombre'
    WHEN tags @> ARRAY['Hombre']::text[] THEN 'Hombre'
    WHEN tags @> ARRAY['Mujer']::text[] THEN 'Mujer'
    WHEN tags @> ARRAY['Unisex']::text[] THEN 'Unisex'
    ELSE NULL
  END
WHERE (audience IS NULL OR audience = '')
  AND tags && ARRAY['Varón', 'Hombre', 'Mujer', 'Unisex']::text[];

-- 2. Quitar las etiquetas de género de `tags` (ya son clasificación).
UPDATE public.products
SET tags = ARRAY(
    SELECT t FROM unnest(tags) AS t
    WHERE t NOT IN ('Varón', 'Hombre', 'Mujer', 'Unisex')
  )
WHERE tags && ARRAY['Varón', 'Hombre', 'Mujer', 'Unisex']::text[];

-- 3. Verificación
DO $$
DECLARE
  v_sin_publico integer;
  v_con_publico integer;
BEGIN
  SELECT count(*) INTO v_sin_publico FROM public.products WHERE audience IS NULL OR audience = '';
  SELECT count(*) INTO v_con_publico FROM public.products WHERE audience IS NOT NULL AND audience <> '';

  RAISE NOTICE 'Productos con público objetivo: %', v_con_publico;
  RAISE NOTICE 'Productos sin público objetivo: %', v_sin_publico;
END $$;
